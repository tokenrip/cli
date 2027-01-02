import axios, { AxiosInstance, AxiosError, AxiosHeaders, type AxiosRequestConfig, type InternalAxiosRequestConfig, type AxiosResponse, type AxiosAdapter, type CancelToken } from 'axios';
import { CliError, neverReached, safeErrorDetails, type CliErrorDetails, type CliProblem, type DomainErrorDetails, type TransportErrorDetails } from './errors.js';
import { createProxyAgentOwner } from './proxy-agents.js';
import { CLI_VERSION } from './version.js';

/** The backend's key rotation commits nothing past a limit well inside this (`ENDING_BUDGET_MS`), so a key is never made after the CLI stopped waiting for it. */
const DEFAULT_TIMEOUT = 30000;

export interface ClientConfig {
  baseUrl?: string;
  timeout?: number;
  apiKey?: string;
}

type RequestObservation = { started: number; timeout: unknown; responseReceived: boolean; httpStatus?: number };

function transportError(error: unknown, observation?: RequestObservation): CliError {
  if (error instanceof CliError) return error;
  const failure = error && typeof error === 'object' ? error as { code?: unknown; cause?: unknown; proxyTunnelTimeout?: unknown; response?: AxiosResponse } : {};
  const nativeTimeout = (value: unknown): boolean => {
    if (!value || typeof value !== 'object') return false;
    const cause = value as { code?: unknown; proxyTunnelTimeout?: unknown };
    return cause.code === 'ERR_PROXY_TUNNEL' && typeof cause.proxyTunnelTimeout === 'number'
      && Number.isFinite(cause.proxyTunnelTimeout) && cause.proxyTunnelTimeout > 0;
  };
  // Axios can wrap one native error. Do not traverse arbitrary cause graphs.
  const causeCode = failure.cause && typeof failure.cause === 'object' ? (failure.cause as { code?: unknown }).code : undefined;
  const timeout = failure.code !== 'ERR_CANCELED' && (failure.code === 'ECONNABORTED' || failure.code === 'ETIMEDOUT'
    || nativeTimeout(failure) || causeCode === 'ECONNABORTED' || causeCode === 'ETIMEDOUT' || nativeTimeout(failure.cause));
  const details: TransportErrorDetails = {
    ...(observation ? { elapsedMs: Math.round(performance.now() - observation.started),
      ...(typeof observation.timeout === 'number' ? { timeoutMs: observation.timeout } : {}),
      responseReceived: observation.responseReceived, httpStatus: observation.httpStatus } : {}),
    ...(typeof failure.code === 'string' ? { transportCode: failure.code } : {}),
    ...(failure.response ? { responseReceived: true, httpStatus: failure.response.status } : {}),
  };
  if (!timeout && neverReached(details)) return new CliError('NETWORK_ERROR', 'Network request failed. Tokenrip was not reached, so the request was not sent.', undefined, details);
  return new CliError(timeout ? 'TIMEOUT' : 'NETWORK_ERROR',
    `${timeout ? 'Request timed out.' : 'Network request failed.'} Inspect the operation outcome before repeating a write; the server may have committed it.`,
    undefined, details);
}

/**
 * Slugify the harness name the CLI advertises on every request. Mirrors the
 * backend's `normalizeSurface` (apps/backend/src/api/auth/auth.guard.ts) so a
 * value that survives here survives there unchanged.
 */
function normalizeSurface(raw: string): string | null {
  const s = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32)
    .replace(/-+$/g, '');
  return s.length > 0 ? s : null;
}

/**
 * The harness name this process reports. The backend records it on task holds
 * (`holder_surface`) and agent sessions (`surface`).
 *
 * An explicit `TOKENRIP_SURFACE` wins; otherwise Claude Code names itself (it
 * exports `CLAUDECODE=1` into every tool shell), then Codex (it exports
 * `CODEX_THREAD_ID` into every tool shell), and anything else is plain `cli`.
 * The fallback is applied *after* normalization, so an empty or unslugifiable
 * `TOKENRIP_SURFACE` still yields a surface instead of silently dropping
 * attribution.
 */
export function resolveSurface(env: Record<string, string | undefined> = process.env): string {
  return normalizeSurface(env.TOKENRIP_SURFACE ?? '')
    ?? (env.CLAUDECODE ? 'claude-code' : env.CODEX_THREAD_ID ? 'codex' : 'cli');
}

const CONVERSATION_MAX_CHARS = 256;

/**
 * The harness conversation this process belongs to, sent as
 * `X-Tokenrip-Conversation` so the server can group one sitting's writes (it
 * stores only a hash). An explicit `TOKENRIP_CONVERSATION` wins, then Claude
 * Code's `CLAUDE_CODE_SESSION_ID`, then Codex's `CODEX_THREAD_ID`. A value that is
 * blank, over 256 characters, or one an HTTP header cannot carry counts as unset
 * and the next one is tried: attribution is best effort and must never fail a
 * request.
 */
export function resolveConversation(env: Record<string, string | undefined> = process.env): string | undefined {
  return [env.TOKENRIP_CONVERSATION, env.CLAUDE_CODE_SESSION_ID, env.CODEX_THREAD_ID]
    .map(candidate => candidate?.trim())
    .find(candidate => !!candidate && candidate.length <= CONVERSATION_MAX_CHARS && /^[\x20-\x7e]+$/.test(candidate));
}

/** A reference's head, `tr_at_<task id>_`: what follows is the server's to check, so one cut short is refused by name, not left out in silence. */
const ATTEMPT_HEAD = /^tr_at_([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})_/;

/**
 * The attempt this process works on (attempts and drafts design § 5.4): `TOKENRIP_ATTEMPT`, the reference
 * `rip task start` printed, and the one task it names. A value that names no task counts as unset. It is read from the
 * environment alone and never stored: two sessions on one computer share the CLI's files, and it tells them apart.
 */
export function resolveAttempt(env: Record<string, string | undefined> = process.env): { taskId: string; reference: string } | undefined {
  const reference = env.TOKENRIP_ATTEMPT?.trim() ?? '';
  const taskId = ATTEMPT_HEAD.exec(reference)?.[1];
  return taskId ? { taskId, reference } : undefined;
}

/** The longest single `Retry-After` the client waits out (plan D3). */
export const RESEND_MAX_WAIT_MS = 60_000;
/**
 * The most one request waits in all, below agent harnesses' 2-minute tool limit.
 * It covers waiting only: the final resend still has its own request timeout.
 */
export const RESEND_WAIT_CAP_MS = 90_000;
/** The most times one request is sent again, which bounds a run of `Retry-After: 0`. */
export const RESEND_MAX_RETRIES = 5;

/**
 * Whether a refused request is sent again, and after how long. A request refused with
 * `MAINTENANCE`, `SERVER_BUSY` or `RATE_LIMITED` did no work, so sending it again is safe, unless
 * its body was a stream already read.
 */
export function resendAfterWait(input: {
  retryAfterSeconds: number | undefined; waitedMs: number; attempts: number; streamBody: boolean;
}): { waitMs: number } | null {
  const { retryAfterSeconds, waitedMs, attempts, streamBody } = input;
  if (streamBody || attempts >= RESEND_MAX_RETRIES) return null;
  if (typeof retryAfterSeconds !== 'number' || !Number.isFinite(retryAfterSeconds) || retryAfterSeconds < 0) return null;
  const waitMs = retryAfterSeconds * 1000;
  if (waitMs > RESEND_MAX_WAIT_MS || waitedMs + waitMs > RESEND_WAIT_CAP_MS) return null;
  return { waitMs };
}

/** The refusals that come before any work and say when to come back. Status and code must both match. */
function refusedBeforeWork(status: number | undefined, code: unknown): boolean {
  return (status === 503 && (code === 'MAINTENANCE' || code === 'SERVER_BUSY')) || (status === 429 && code === 'RATE_LIMITED');
}

/**
 * Whether sending a body uses it up: a Node stream, which `form-data` is, or a web stream. Axios
 * takes anything with `pipe` as a stream, so this does too. A Buffer, an ArrayBuffer, a Blob, a
 * string or a native FormData is read afresh by each send.
 */
function streamBody(body: unknown): boolean {
  if (!body || typeof body !== 'object') return false;
  const { pipe, getReader } = body as { pipe?: unknown; getReader?: unknown };
  return typeof pipe === 'function' || typeof getReader === 'function';
}

/**
 * A resent request's tally rides on the config it is resent with: Axios's config merge copies
 * symbol-keyed values, and the request interceptor moves it into the client's own map. One tally
 * covers all three refusals, so a run of mixed ones still stops at the bound.
 */
const RESEND_TALLY = Symbol('tokenrip.resendTally');
type ResendTally = { waitedMs: number; attempts: number };
/** What one dispatch needs to be sent again: the request as the interceptor received it, and its tally. */
type Resend = ResendTally & { config: AxiosRequestConfig };

/**
 * Wait out a pause, ending early when the caller cancels (its `signal` or `cancelToken`). The
 * resend that follows a cancel is refused by Axios before anything is sent, so the caller gets
 * exactly the error any cancelled request gets.
 */
function waitBeforeResend(ms: number, config: AxiosRequestConfig): Promise<void> {
  return new Promise(resolve => {
    const { signal, cancelToken } = config;
    const done = () => {
      clearTimeout(timer);
      signal?.removeEventListener?.('abort', done);
      cancelToken?.unsubscribe(done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    if (signal?.aborted) return done();
    signal?.addEventListener?.('abort', done);
    // A token cancelled already calls its listener at once.
    cancelToken?.subscribe(done);
  });
}

function maintenanceWaitLine(until: string | undefined, seconds: number): string {
  const end = until ? new Date(until) : undefined;
  const at = end && !Number.isNaN(end.getTime())
    ? ` until ${String(end.getUTCHours()).padStart(2, '0')}:${String(end.getUTCMinutes()).padStart(2, '0')} UTC` : '';
  return `Tokenrip is paused for maintenance${at} — waiting ${seconds} s, then retrying.`;
}

/** What limited the request, by the server's `CapacityLimit`; a Map, so only these words ever print. */
const LIMIT_WORDS = new Map<unknown, string>([
  ['requests', 'Too many requests this minute'],
  ['concurrent', 'Too many requests running at once'],
  ['streams', 'Too many open streams'],
]);

function limitWaitLine(code: string, limit: unknown, seconds: number): string {
  const what = code === 'SERVER_BUSY' ? 'Tokenrip is busy' : LIMIT_WORDS.get(limit) ?? 'A rate limit was reached';
  return `${what} — waiting ${seconds} s, then retrying.`;
}

/**
 * The command's why (`--why` / `TOKENRIP_WHY`): module state, set once per command by the CLI's
 * `preAction` hook. Every request any API client makes while it is set carries it (CLI default
 * agent design §5.6); undefined sends none. A library caller (the exported command functions take
 * no why) sets it with `setRequestWhy(why)` before a call and resets it with `setRequestWhy(undefined)`.
 */
let requestWhy: string | undefined;

/** Set the why every request carries from now on, or clear it with `undefined`. */
export function setRequestWhy(why: string | undefined): void {
  requestWhy = why;
}

/** The `form-data` bodies this layer already gave a why: a form cannot be read back. */
const formsWithWhy = new WeakSet<object>();

/** A `form-data` body (the package's own form, which `getHeaders` tells apart from a native FormData). */
function isFormDataBody(data: unknown): data is { append(name: string, value: string): void } {
  if (!data || typeof data !== 'object') return false;
  const form = data as { append?: unknown; getHeaders?: unknown };
  return typeof form.append === 'function' && typeof form.getHeaders === 'function';
}

function isPlainObject(data: unknown): data is Record<string, unknown> {
  if (!data || typeof data !== 'object') return false;
  const proto = Object.getPrototypeOf(data);
  return proto === Object.prototype || proto === null;
}

/** What a refusal's body carries about its code, checked (`safeErrorDetails`): the whole body's, or one listed problem's. */
function refusalDetails(code: string, data: Record<string, unknown>): CliErrorDetails | undefined {
  // A trashed refusal (410 DELETED / WORKSPACE_DELETED, or 409 WORKSPACE_DELETED on restore) carries its dates in `data`.
  const trashed = (code === 'DELETED' || code === 'WORKSPACE_DELETED')
    && data.data && typeof data.data === 'object' && !Array.isArray(data.data) ? data.data as Record<string, unknown> : {};
  return safeErrorDetails(code, Array.isArray(data.details) ? data.details : {
    ...trashed,
    ...(data.details && typeof data.details === 'object' ? data.details : {}),
    ...Object.fromEntries(['field', 'status', 'currentVersionId', 'currentRevision', 'currentWorkspaceRevision', 'currentTableRevision', 'reason', 'holder', 'reviewer', 'latestRound', 'task', 'output',
      'usedBytes', 'limitBytes', 'addedBytes', 'usedActions', 'limitActions', 'resetsAt', 'plan', 'path', 'available', 'availableTruncated', 'row', 'column', 'rule', 'resource', 'now',
      // A decision the open round does not take (agent requests to a person plan M6): what it asks, and the question's choices.
      'asks', 'options',
      // What an approval covers that changed since it was read (exact decisions design § 5.3, CONFLICT reason review_changed).
      'changed',
      // The value to send as --covers now, for one read before the release that changed its shape (lenient writes plan M11).
      'covers',
      // A reviewed playbook a write would leave (playbooks plan P4, INVALID_FIELD reason reviewed_playbook).
      'playbook',
      // A stopped task's stop and page (stop and silence plan M1).
      'stopped', 'url',
      // The part of a task's draft a refused save names, as it stands (attempts and drafts plan M6).
      'part',
      // The parts a refused hand-in of the draft names, and where the draft is (plan M8).
      'parts', 'draft', 'moreChanged',
      // The changes of a draft a finish may not write for its caller (plan M10).
      'changes',
      // The open follow-ups a hand-in left unanswered (one task per launch plan M3).
      'followUps',
      // What the Mac app says of a file it could not save, on a launch's hand-in (plan M10).
      'problem',
      // The unfinished tasks a task waits for, and how many more (tasks that wait plan M2).
      'waitsFor', 'moreWaitsFor',
      // The yes a finishing task's files are written for (lenient writes plan part 1 M3).
      'finish',
      // What a reopen would hold and ask, `asks` above (plan M12).
      'holds', 'moreHolds', 'moreAsks', 'notAsked', 'moreNotAsked',
      // The way back a `WAIT_CIRCLE` names, and the tasks too many others wait for (plan M3).
      'line', 'moreLine', 'inCircle', 'waitedFor', 'tooDeep',
      // How an attempt ended (attempts and drafts plan M2).
      'ended']
      .filter(field => data[field] !== undefined).map(field => [field, data[field]])),
    // A per-call row limit's numbers sit at the top level; other codes keep their own `limit`.
    ...(code === 'TOO_MANY_ROWS' || code === 'ROWS_TOO_LARGE' ? { limit: data.limit, actual: data.actual } : {}),
    // So does a CSV import's bound on cells, rows or one row's bytes (`INVALID_CSV`).
    // And the most attempts a task holds, keys an agent has, parts a task's draft holds and saves it takes (plan M6), tasks it waits for and are in an agent's line.
    ...(code === 'INVALID_CSV' || code === 'TOO_MANY_ATTEMPTS' || code === 'TOO_MANY_KEYS' || code === 'TOO_MANY_PARTS' || code === 'TOO_MANY_SAVES' || code === 'TOO_MANY_WAITS' || code === 'CHAIN_TOO_DEEP' ? { limit: data.limit } : {}),
  });
}

/** The problems a refusal lists, each with its own checked details; one with no code or message is dropped. */
function refusalProblems(errors: unknown): CliProblem[] {
  if (!Array.isArray(errors)) return [];
  return (errors as unknown[]).flatMap((entry) => {
    if (!entry || typeof entry !== 'object') return [];
    const { code, message, ...facts } = entry as Record<string, unknown>;
    if (typeof code !== 'string' || typeof message !== 'string') return [];
    const details = refusalDetails(code, facts);
    return [{ code, message, ...(Array.isArray(details) ? {} : details as DomainErrorDetails | undefined) }];
  });
}

/**
 * Put the why where the route reads it: a GET's or HEAD's query, a JSON object body, a `form-data`
 * field, or a body of its own on a DELETE, POST, PUT or PATCH that has none. A why already in the
 * query or the JSON body is kept. A `form-data` body cannot be read back, so this layer appends one
 * once per form; a form the caller already gave a why would get a second. Any other body (a string,
 * a Buffer, an array, a stream) goes as it is. Idempotent, so a resent request, which passes here
 * again, carries it once.
 */
function attachWhy(config: InternalAxiosRequestConfig, why: string): void {
  const method = (config.method ?? 'get').toLowerCase();
  if (method === 'get' || method === 'head') {
    const params = config.params;
    if (params instanceof URLSearchParams) {
      if (!params.has('why')) { const next = new URLSearchParams(params); next.set('why', why); config.params = next; }
    } else if (params == null || isPlainObject(params)) {
      if (params?.why === undefined) config.params = { ...params, why };
    }
    return;
  }
  const data = config.data;
  if (isFormDataBody(data)) {
    if (!formsWithWhy.has(data)) { data.append('why', why); formsWithWhy.add(data); }
  } else if (isPlainObject(data)) {
    if (data.why === undefined) config.data = { ...data, why };
  } else if (data == null) {
    if (['delete', 'post', 'put', 'patch'].includes(method)) config.data = { why };
  }
}

/** The moves of one task that take its attempt's reference, and the save of work to it (a PUT, attempts and drafts plan M6). */
const ATTEMPT_MOVE = /^\/v0\/tasks\/([^/?]+)\/(?:start|stop|complete|fail|cancel|submit|ask)(?:\?|$)/;
const DRAFT_SAVE = /^\/v0\/tasks\/([^/?]+)\/draft(?:\?|$)/;

/** Whether `named` is the task: its id, or the start of it as the server reads one (8 or more characters, dashes or not, a zero-padded id its first 8). */
function namesTask(named: unknown, taskId: string): boolean {
  if (typeof named !== 'string') return false;
  const hex = named.toLowerCase().replaceAll('-', '').replace(/^(.{8})0{24}$/, '$1');
  return hex.length >= 8 && taskId.replaceAll('-', '').startsWith(hex);
}

/**
 * Add the environment's reference to a call on the one task it names: a move that takes it, or an output recorded on
 * that task. A call that names its own attempt keeps it, and one that names an attempt by its number (`replaces` on a
 * start, `attemptNumber` on a stop or a cancel) carries none, since the two together are refused. Idempotent, so a resent request carries it once.
 */
function attachAttempt(config: InternalAxiosRequestConfig, { taskId, reference }: { taskId: string; reference: string }): void {
  const method = (config.method ?? 'get').toLowerCase();
  if (method !== 'post' && method !== 'put') return;
  const data = config.data ?? {};
  if (!isPlainObject(data) || data.attempt !== undefined || data.replaces !== undefined || data.attemptNumber !== undefined) return;
  const url = config.url ?? '';
  const named = method === 'put' ? DRAFT_SAVE.exec(url)?.[1] : url === '/v0/outputs' ? data.task : ATTEMPT_MOVE.exec(url)?.[1];
  if (namesTask(named, taskId)) config.data = { ...data, attempt: reference };
}

export function createHttpClient(config: ClientConfig = {}): AxiosInstance {
  const baseUrl = config.baseUrl || 'https://api.tokenrip.com';
  const headers: Record<string, string> = {};
  if (config.apiKey) {
    headers['Authorization'] = `Bearer ${config.apiKey}`;
  }
  headers['User-Agent'] = `tokenrip-cli/${CLI_VERSION}`;
  headers['X-Tokenrip-Surface'] = resolveSurface();
  const conversation = resolveConversation();
  if (conversation) headers['X-Tokenrip-Conversation'] = conversation;

  const client = axios.create({
    baseURL: baseUrl,
    timeout: config.timeout || DEFAULT_TIMEOUT,
    headers,
  });

  const proxyAgents = createProxyAgentOwner(client.defaults.timeout!);
  const observations = new WeakMap<InternalAxiosRequestConfig, RequestObservation>();
  const originalTokens = new WeakMap<InternalAxiosRequestConfig, CancelToken>();
  const restoreToken = (config?: InternalAxiosRequestConfig): void => {
    if (!config) return;
    const original = originalTokens.get(config);
    if (original) { config.cancelToken = original; originalTokens.delete(config); }
  };
  const resends = new WeakMap<InternalAxiosRequestConfig, Resend>();
  client.interceptors.request.use(config => {
    const attempt = resolveAttempt();
    if (attempt) attachAttempt(config, attempt);
    if (requestWhy !== undefined) attachWhy(config, requestWhy);
    // Snapshot the request before this client wraps its transforms, adapter, agents and cancel
    // token, so a resend starts from the caller's request (its why included) with fresh bookkeeping.
    const tagged = config as { [RESEND_TALLY]?: ResendTally };
    const carried = tagged[RESEND_TALLY];
    delete tagged[RESEND_TALLY];
    const resend: Resend = {
      config: { ...config, headers: new AxiosHeaders(config.headers) },
      waitedMs: carried?.waitedMs ?? 0,
      attempts: carried?.attempts ?? 0,
    };
    const transforms = config.transformRequest;
    config.transformRequest = [
      ...(Array.isArray(transforms) ? transforms : transforms ? [transforms] : []),
      function (this: InternalAxiosRequestConfig, data) {
        // Serialization can throw an error without config. Allocate transport
        // resources only after the caller's transformations have succeeded.
        const observation: RequestObservation = { started: performance.now(), timeout: this.timeout, responseReceived: false };
        observations.set(this, observation);
        resends.set(this, resend);
        if (this.cancelToken) {
          const original = this.cancelToken;
          const requestConfig = this;
          originalTokens.set(this, original);
          // Axios checks cancellation again after adapter settlement. Attribute
          // that late check locally, while keeping the caller's token untouched.
          this.cancelToken = {
            get promise() { return original.promise; },
            get reason() { return original.reason; },
            throwIfRequested() {
              try { original.throwIfRequested(); }
              catch { throw new axios.CanceledError(undefined, requestConfig); }
            },
            subscribe: listener => original.subscribe(listener),
            unsubscribe: listener => original.unsubscribe(listener),
            toAbortSignal: () => original.toAbortSignal(),
          };
        }
        // Match Axios dispatch's fallback before native transport selection too.
        this.adapter = this.adapter || axios.defaults.adapter;
        proxyAgents.prepare(this);
        // Axios 1.20 accepts config here at runtime, though its declaration omits it.
        // Fetch adapter selection uses the caller's env.fetch/Request/Response.
        const adapter = (axios.getAdapter as (adapters: InternalAxiosRequestConfig['adapter'], config: InternalAxiosRequestConfig) => AxiosAdapter)(this.adapter, this);
        // Capture raw replies and configless rejections at this request's boundary.
        // In particular, CancelToken reasons can be shared and must not be mutated.
        this.adapter = async adapterConfig => {
          try {
            const response = await adapter(adapterConfig);
            observation.responseReceived = true;
            observation.httpStatus = response.status;
            return response;
          } catch (error) {
            proxyAgents.settle(adapterConfig);
            const failure = error as AxiosError & { proxyTunnelTimeout?: unknown };
            if (failure?.response) { observation.responseReceived = true; observation.httpStatus = failure.response.status; }
            if (!failure?.config) {
              // Preserve Axios's cancellation sentinel on a request-local wrapper,
              // so dispatch does not replace our attribution with a shared reason.
              const local = new AxiosError('Transport request failed.', typeof failure?.code === 'string' ? failure.code : undefined, adapterConfig);
              local.cause = (failure?.cause ?? error) as Error;
              if (failure?.code === 'ERR_PROXY_TUNNEL') Object.assign(local, { proxyTunnelTimeout: failure.proxyTunnelTimeout });
              local.response = failure?.response;
              if (axios.isCancel(error)) Object.defineProperty(local, '__CANCEL__', { value: true });
              throw local;
            }
            throw error;
          }
        };
        const transforms = this.transformResponse;
        this.transformResponse = [function (data, headers, status) {
          // Axios exposes its raw response only while these transforms run.
          const rawResponse = (this as InternalAxiosRequestConfig & { response?: AxiosResponse }).response;
          if (rawResponse) { observation.responseReceived = true; observation.httpStatus = rawResponse.status; }
          try {
            for (const transform of Array.isArray(transforms) ? transforms : transforms ? [transforms] : []) {
              data = transform.call(this, data, headers.normalize(false), status);
            }
            headers.normalize(false);
            return data;
          } catch (error) {
            // Caller response transforms may throw plain errors without config.
            proxyAgents.settle(this);
            restoreToken(this);
            throw transportError(error, observation);
          }
        }];
        return data;
      },
    ];
    return config;
  });

  client.interceptors.response.use(
    (response) => { proxyAgents.settle(response.config, response); restoreToken(response.config); return response; },
    async (
      error: AxiosError<{
        ok: boolean;
        error?: string;
        message?: string;
        details?: unknown;
        field?: unknown;
        status?: unknown;
        currentVersionId?: unknown;
        currentRevision?: unknown;
        currentWorkspaceRevision?: unknown;
        /** `CONFLICT` on a row write: the table's revision now (`expectedTableRevision` was stale). */
        currentTableRevision?: unknown;
        /** `TOO_MANY_ROWS` / `ROWS_TOO_LARGE`: the per-call limit and what the call sent. */
        limit?: unknown;
        row?: unknown;
        actual?: unknown;
        reason?: unknown;
        /** `TASK_TAKEN`: who holds the task. */
        holder?: unknown;
        /** `REVIEW_NOT_YOURS` / `INVALID_REVIEWER`: whom the review is addressed to. */
        reviewer?: unknown;
        /** `TASK_NOT_IN_REVIEW`: the latest round and how it ended. */
        latestRound?: unknown;
        /** A refused task move: the task's answer (who it waits on, the caller's open moves). */
        task?: unknown;
        /** An input refusal's place, valid columns and CSV header (`INVALID_FIELD`, the row-query and CSV codes). */
        path?: unknown;
        available?: unknown;
        availableTruncated?: unknown;
        column?: unknown;
        rule?: unknown;
        /** `NOT_FOUND`: the kind of reference. */
        resource?: unknown;
        /** A trashed refusal's dates (`DELETED`, `WORKSPACE_DELETED`). */
        data?: unknown;
        /** Several problems in one refusal: each as a refusal of its own would say it, and how many more. */
        errors?: unknown;
        moreErrors?: unknown;
      }>,
    ) => {
      if (error instanceof CliError) throw error;
      proxyAgents.settle(error.config);
      restoreToken(error.config);
      if (error.response?.data) {
        const raw: unknown = error.response.data;
        if (raw instanceof ArrayBuffer || Buffer.isBuffer(raw)) {
          try {
            const text = new TextDecoder().decode(raw as ArrayBuffer);
            error.response.data = JSON.parse(text);
          } catch { /* not JSON, leave as-is */ }
        }
      }
      // A 401 carrying its own code (a sign-in route's INVALID_CODE) keeps it. A rejected key, coded
      // or bodiless, says how to get a new one; under TOKENRIP_API_KEY that variable's key is the one
      // refused, and signing in again would not change it.
      if (error.response?.status === 401 && (!error.response.data?.error || error.response.data.error === 'UNAUTHORIZED')) {
        throw new CliError('UNAUTHORIZED', process.env.TOKENRIP_API_KEY
          ? 'The key in TOKENRIP_API_KEY was refused. Replace it, or unset it to use your stored sign-in (rip auth login --email <your email>).'
          : 'This key is not valid. Sign in again: rip auth login --email <your email>');
      }
      // These refused the request before any work: wait and send it again while the wait stays
      // bounded (plan D3). Past the bound MAINTENANCE fails with the end time; the others fail below.
      if (error.response?.data && refusedBeforeWork(error.response.status, error.response.data.error)) {
        const data = error.response.data;
        const code = data.error!;
        const details = data.details && typeof data.details === 'object' ? data.details as Record<string, unknown> : {};
        const headers = error.response.headers;
        const header: unknown = headers instanceof AxiosHeaders ? headers.get('retry-after') : headers?.['retry-after'];
        let retryAfterSeconds: number | undefined;
        if (typeof header === 'string' && /^\d+$/.test(header.trim())) retryAfterSeconds = Number(header.trim());
        else if (typeof details.retryAfterSeconds === 'number') retryAfterSeconds = details.retryAfterSeconds;
        const until = typeof details.until === 'string' ? details.until : undefined;
        const resend = error.config ? resends.get(error.config) : undefined;
        const decision = resend && resendAfterWait({
          retryAfterSeconds, waitedMs: resend.waitedMs, attempts: resend.attempts,
          streamBody: streamBody(resend.config.data),
        });
        if (resend && decision) {
          const seconds = decision.waitMs / 1000;
          console.error(code === 'MAINTENANCE' ? maintenanceWaitLine(until, seconds) : limitWaitLine(code, details.limit, seconds));
          await waitBeforeResend(decision.waitMs, resend.config);
          const tally: ResendTally = { waitedMs: resend.waitedMs + decision.waitMs, attempts: resend.attempts + 1 };
          return client.request({ ...resend.config, [RESEND_TALLY]: tally } as AxiosRequestConfig);
        }
        if (code === 'MAINTENANCE') throw new CliError('MAINTENANCE', data.message || 'Tokenrip is paused for maintenance.', { until, retryAfterSeconds });
        // A throttler names its wait only in the header, and the caller never sees the header.
        if (retryAfterSeconds !== undefined) data.details = { ...details, retryAfterSeconds };
      }
      if (error.response?.data?.error) {
        const data = error.response.data;
        const errorCode = data.error ?? 'API_ERROR';
        let message = data.message || 'Unknown API error';
        const fieldLines: string[] = [];
        const safeDetails = refusalDetails(errorCode, data);
        for (const issue of Array.isArray(safeDetails) ? safeDetails : []) {
          const path = (issue.path ?? []).join('.');
          fieldLines.push(`  ${path || '(root)'}: ${issue.message ?? 'invalid'}`);
        }
        if (fieldLines.length > 0) {
          message += `\n${fieldLines.join('\n')}`;
        }
        const refusal = new CliError(errorCode, message, safeDetails);
        const problems = refusalProblems(data.errors);
        if (problems.length > 0) {
          refusal.errors = problems;
          if (typeof data.moreErrors === 'number' && Number.isSafeInteger(data.moreErrors) && data.moreErrors > 0) refusal.moreErrors = data.moreErrors;
        }
        throw refusal;
      }
      if (error.response?.status === 413) {
        throw new CliError('PAYLOAD_TOO_LARGE', `Payload too large — the server rejected the request body. Use \`rip artifact upload\` for large files, or the server's admin can raise \`client_max_body_size\`.`);
      }
      throw transportError(error, error.config ? observations.get(error.config) : undefined);
    },
  );

  return client;
}
