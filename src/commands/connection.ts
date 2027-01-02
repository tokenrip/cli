import fs from 'node:fs';
import { requireAuthClient } from '../auth-client.js';
import { outputSuccess } from '../output.js';
import { CliError } from '../errors.js';
import { parseNonNegativeInteger, problems } from '../input.js';
import { inputFile } from '../text-input.js';
import { resolveTeam } from '../teams.js';
import {
  formatConnection, formatConnectionList, formatConnectionLog, formatConnectionOperation, formatConnectionOperationList,
} from '../formatters.js';

export interface ConnectionSecretOptions {
  secret?: string;
  secretEnv?: string;
  secretStdin?: boolean;
}

export interface ConnectionCreateOptions extends ConnectionSecretOptions {
  team?: string;
  name: string;
  baseUrl: string;
  /** An existing credential of the same owner, by name or id; the server then defaults `authType` to bearer. */
  credential?: string;
  /** Required without `credential`: the placement of an inline secret. */
  authType?: string;
  authHeaderName?: string;
  allowedPaths?: string;
  header?: string[];
  query?: string[];
  rateLimitPerMin?: string;
  dailyQuota?: string;
}

/** What `rip connection update` changes. The `--no-*` forms arrive as `false`: they clear the rules, the headers or the query. */
export interface ConnectionUpdateOptions {
  team?: string;
  name?: string;
  baseUrl?: string;
  allowedPaths?: string | false;
  header?: string[] | false;
  query?: string[] | false;
  rateLimitPerMin?: string;
  dailyQuota?: string;
}

/** `team` for a team's connections (a list or a create), or to scope a connection name. Local aliases resolve to the slug. */
function teamField(team?: string): { team?: string } {
  return team ? { team: resolveTeam(team) } : {};
}

/** One connection: its id (personal, or a team's you belong to), or its name (in `--team` when given). */
function connectionPath(connection: string): string {
  return `/v0/connections/${encodeURIComponent(connection)}`;
}

/** Whether a secret is given, in any of its ways. */
export const secretsGiven = (o: ConnectionSecretOptions): number => [o.secret, o.secretEnv, o.secretStdin].filter((v) => v !== undefined && v !== false).length;

/** The secret comes on stdin and no other way: read only once nothing else is wrong and the caller is signed in. */
const secretOnStdin = (o: ConnectionSecretOptions): boolean => !!o.secretStdin && secretsGiven(o) === 1;

/** Resolve the secret from a literal, an env var, or stdin (never from argv history); one of them. */
export function resolveSecret(o: ConnectionSecretOptions): string {
  if (secretsGiven(o) > 1) throw new CliError('INVALID_ARGS', 'Give the secret one way: --secret, --secret-env or --secret-stdin.');
  if (o.secret) return o.secret;
  if (o.secretEnv) {
    const v = process.env[o.secretEnv];
    // The name is not printed: it may be the secret itself, given to the wrong option.
    if (!v) throw new CliError('MISSING_SECRET', 'The environment variable --secret-env names is empty or unset.');
    return v;
  }
  if (o.secretStdin) {
    const v = fs.readFileSync(0, 'utf8').trim();
    if (!v) throw new CliError('MISSING_SECRET', 'No secret received on stdin.');
    return v;
  }
  throw new CliError(
    'MISSING_SECRET',
    'Provide the secret with --secret <value>, --secret-env <VAR>, or --secret-stdin.',
  );
}

/** Parse repeatable `--header k=v` / `--query k=v` flags into a flat map. */
function parseKvList(items: string[] | undefined, flag: string): Record<string, string> | undefined {
  if (!items || items.length === 0) return undefined;
  const out: Record<string, string> = {};
  for (const item of items) {
    const eq = item.indexOf('=');
    // The item is not printed: it may carry a key (`--header "Authorization: Bearer …"`).
    if (eq < 0) throw new CliError('INVALID_KV', `${flag} expects key=value; one given has no =.`);
    out[item.slice(0, eq).trim()] = item.slice(eq + 1);
  }
  return out;
}

/**
 * Attach an existing credential (`--credential`; the placement is optional and defaults to bearer
 * on the server) or create one inline from `--auth-type` and a secret, named after the connection.
 */
export async function connectionCreate(options: ConnectionCreateOptions): Promise<void> {
  const found = problems();
  const body: Record<string, unknown> = { name: options.name, baseUrl: options.baseUrl };
  if (options.credential !== undefined) {
    if (secretsGiven(options) > 0) {
      found.add(new CliError(
        'INVALID_ARGS',
        '--credential uses that credential\'s key; drop the secret flags (rotate the key with `rip credential rotate`).',
      ));
    }
    body.credential = options.credential;
    if (options.authType) body.authType = options.authType;
  } else {
    if (!options.authType) {
      found.add(new CliError(
        'MISSING_OPTION',
        'Provide --credential <name|id> to use an existing credential, or --auth-type with a secret to create one.',
      ));
    }
    body.authType = options.authType;
    // With neither, the problem above asks for both.
    if ((options.authType || secretsGiven(options) > 0) && !secretOnStdin(options)) body.secret = found.run(() => resolveSecret(options));
  }
  if (options.authHeaderName) body.authHeaderName = options.authHeaderName;
  if (options.allowedPaths) {
    body.allowedPaths = options.allowedPaths.split(',').map((s) => s.trim()).filter(Boolean);
  }
  const defaultHeaders = found.run(() => parseKvList(options.header, '--header'));
  if (defaultHeaders) body.defaultHeaders = defaultHeaders;
  const defaultQuery = found.run(() => parseKvList(options.query, '--query'));
  if (defaultQuery) body.defaultQuery = defaultQuery;
  if (options.rateLimitPerMin !== undefined) body.rateLimitPerMin = found.run(() => parseNonNegativeInteger(options.rateLimitPerMin!, '--rate-limit-per-min'));
  if (options.dailyQuota !== undefined) body.dailyQuota = found.run(() => parseNonNegativeInteger(options.dailyQuota!, '--daily-quota'));
  found.throwIfAny();
  const { client } = requireAuthClient();
  if (options.credential === undefined && secretOnStdin(options)) body.secret = resolveSecret(options);
  const { data } = await client.post('/v0/connections', { ...teamField(options.team), ...body });
  outputSuccess(data.data, formatConnection);
}

export async function connectionList(options: { team?: string; includeDisabled?: boolean }): Promise<void> {
  const { client } = requireAuthClient();
  const params = { ...teamField(options.team), ...(options.includeDisabled ? { includeDisabled: 'true' } : {}) };
  const { data } = await client.get('/v0/connections', { params });
  outputSuccess(data.data, formatConnectionList);
}

export async function connectionGet(connection: string, options: { team?: string }): Promise<void> {
  const { client } = requireAuthClient();
  const { data } = await client.get(connectionPath(connection), { params: teamField(options.team) });
  outputSuccess(data.data, formatConnection);
}

/** The `--allowed-paths` list. Blank is refused: an unset variable must not open every path. */
function rulesFrom(csv: string): string[] {
  const rules = csv.split(',').map((s) => s.trim()).filter(Boolean);
  if (rules.length === 0) throw new CliError('INVALID_ARGS', '--allowed-paths names no rule. To allow every path, use --no-allowed-paths.');
  return rules;
}

/** Change a connection's settings. Its key and auth type are not among them. */
export async function connectionUpdate(connection: string, options: ConnectionUpdateOptions): Promise<void> {
  const found = problems();
  const body: Record<string, unknown> = {};
  if (options.name !== undefined) body.name = options.name;
  if (options.baseUrl !== undefined) body.baseUrl = options.baseUrl;
  if (options.allowedPaths === false) body.allowedPaths = null;
  else if (options.allowedPaths !== undefined) body.allowedPaths = found.run(() => rulesFrom(options.allowedPaths as string));
  for (const [field, given, flag] of [['defaultHeaders', options.header, '--header'], ['defaultQuery', options.query, '--query']] as const) {
    const pairs = given === false ? null : found.run(() => parseKvList(given, flag));
    if (pairs !== undefined) body[field] = pairs;
  }
  if (options.rateLimitPerMin !== undefined) body.rateLimitPerMin = found.run(() => parseNonNegativeInteger(options.rateLimitPerMin!, '--rate-limit-per-min'));
  if (options.dailyQuota !== undefined) body.dailyQuota = found.run(() => parseNonNegativeInteger(options.dailyQuota!, '--daily-quota'));
  found.throwIfAny();
  if (Object.keys(body).length === 0) {
    throw new CliError(
      'MISSING_OPTION',
      'Provide at least one option to update (--name, --base-url, --allowed-paths, --header, --query, --rate-limit-per-min, --daily-quota, or a --no-* form).',
    );
  }
  const { client } = requireAuthClient();
  const { data } = await client.patch(connectionPath(connection), { ...teamField(options.team), ...body });
  outputSuccess(data.data, formatConnection);
}

/** The connection's recent calls, every caller's, newest first. */
export async function connectionLog(connection: string, options: { team?: string; limit?: string }): Promise<void> {
  const params: Record<string, unknown> = teamField(options.team);
  if (options.limit !== undefined) params.limit = parseNonNegativeInteger(options.limit, '--limit');
  const { client } = requireAuthClient();
  const { data } = await client.get(`${connectionPath(connection)}/calls`, { params });
  outputSuccess(data.data, formatConnectionLog);
}

export async function connectionDisable(connection: string, options: { team?: string }): Promise<void> {
  const { client } = requireAuthClient();
  const { data } = await client.post(`${connectionPath(connection)}/disable`, teamField(options.team));
  outputSuccess(data.data, formatConnection);
}

export async function connectionRemove(connection: string, options: { team?: string }): Promise<void> {
  const { client } = requireAuthClient();
  const body = teamField(options.team);
  await client.delete(connectionPath(connection), Object.keys(body).length ? { data: body } : {});
  // The reference as given (an id or a name), under its own key: a name never reads as an id.
  outputSuccess({ connection, message: `Connection ${connection} removed` });
}

export interface ConnectionCallOptions {
  /** Team slug or alias for a team connection; omit for a personal connection. */
  team?: string;
  connection: string;
  method: string;
  path: string;
  body?: string;
  query?: string;
  header?: string[];
}

/** A JSON flag's value, or `INVALID_JSON` naming the flag. */
function parseJson(text: string, flag: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new CliError('INVALID_JSON', `${flag} is not valid JSON.`);
  }
}

/** JSON given inline (`--<flag>`) or in a file (`--<flag>-file`), at most one of the two. */
function jsonFrom(inline: string | undefined, file: string | undefined, flag: string): unknown {
  if (inline !== undefined && file !== undefined) {
    throw new CliError('INVALID_ARGS', `Give --${flag} or --${flag}-file, not both.`);
  }
  if (inline !== undefined) return parseJson(inline, `--${flag}`);
  if (file === undefined) return undefined;
  return parseJson(fs.readFileSync(inputFile(file), 'utf8'), `--${flag}-file`);
}

export async function connectionCall(options: ConnectionCallOptions): Promise<void> {
  const found = problems();
  const payload: Record<string, unknown> = {
    connection: options.connection,
    method: options.method.toUpperCase(),
    path: options.path,
  };
  if (options.body !== undefined) payload.body = found.run(() => parseJson(options.body!, '--body'));
  if (options.query !== undefined) payload.query = found.run(() => parseJson(options.query!, '--query'));
  const headers = found.run(() => parseKvList(options.header, '--header'));
  if (headers) payload.headers = headers;
  found.throwIfAny();
  if (options.team) payload.team = resolveTeam(options.team);
  const { client } = requireAuthClient();
  const { data } = await client.post('/v0/connections/call', payload);
  // Emit the upstream { status, headers, body, bodyIsJson, latencyMs } as bare
  // JSON in human mode so a skill can `JSON.parse(stdout)`; --json wraps it in
  // the standard { ok, data } envelope.
  outputSuccess(data.data, (d) => JSON.stringify(d));
}

// ── Operations: a connection's named calls (connection operations design §5.8) ──

/**
 * The declaration's flags. On `update` each is optional, and the `--no-*` forms arrive as `false`:
 * they clear the fixed body, the placements or the response pointer, and `--no-kind` sets no kinds.
 */
export interface ConnectionOperationOptions {
  team?: string;
  name?: string;
  title?: string;
  description?: string;
  method?: string;
  path?: string;
  inputSchema?: string;
  inputSchemaFile?: string;
  fixedBody?: string | false;
  place?: string[] | false;
  response?: string | false;
  kind?: string[] | false;
}

function operationsPath(connection: string, operation?: string): string {
  const base = `${connectionPath(connection)}/operations`;
  return operation === undefined ? base : `${base}/${encodeURIComponent(operation)}`;
}

/** The body fields the given flags name, in the contract's names (`connectionOperation.create` / `.update`). */
function operationFields(o: ConnectionOperationOptions): Record<string, unknown> {
  const found = problems();
  const body: Record<string, unknown> = {};
  if (o.name !== undefined) body.name = o.name;
  if (o.title !== undefined) body.title = o.title;
  if (o.description !== undefined) body.description = o.description;
  if (o.method !== undefined) body.method = o.method.toUpperCase();
  if (o.path !== undefined) body.path = o.path;
  const inputSchema = found.run(() => jsonFrom(o.inputSchema, o.inputSchemaFile, 'input-schema'));
  if (inputSchema !== undefined) body.inputSchema = inputSchema;
  if (o.fixedBody === false) body.fixedBody = null;
  else if (o.fixedBody !== undefined) body.fixedBody = found.run(() => parseJson(o.fixedBody as string, '--fixed-body'));
  if (o.place === false) body.placements = null;
  else {
    const placements = found.run(() => parseKvList(o.place as string[] | undefined, '--place'));
    if (placements) body.placements = placements;
  }
  if (o.response === false) body.responsePointer = null;
  else if (o.response !== undefined) body.responsePointer = o.response;
  if (o.kind === false) body.kinds = [];
  else if (o.kind && o.kind.length) body.kinds = o.kind;
  found.throwIfAny();
  return body;
}

/** Declare an operation on a connection (its writer: the personal owner, or a team connection's creator or the team owner). */
export async function connectionOperationAdd(connection: string, options: ConnectionOperationOptions): Promise<void> {
  const body = operationFields(options);
  const { client } = requireAuthClient();
  const { data } = await client.post(operationsPath(connection), { ...teamField(options.team), ...body });
  outputSuccess(data.data, formatConnectionOperation);
}

export async function connectionOperationList(connection: string, options: { team?: string }): Promise<void> {
  const { client } = requireAuthClient();
  const { data } = await client.get(operationsPath(connection), { params: teamField(options.team) });
  outputSuccess(data.data, formatConnectionOperationList);
}

export async function connectionOperationGet(connection: string, operation: string, options: { team?: string }): Promise<void> {
  const { client } = requireAuthClient();
  const { data } = await client.get(operationsPath(connection, operation), { params: teamField(options.team) });
  outputSuccess(data.data, formatConnectionOperation);
}

/** Change an operation; the server judges the result whole. */
export async function connectionOperationUpdate(
  connection: string,
  operation: string,
  options: ConnectionOperationOptions,
): Promise<void> {
  const body = operationFields(options);
  if (Object.keys(body).length === 0) {
    throw new CliError(
      'MISSING_OPTION',
      'Provide at least one option to update (--name, --title, --description, --method, --path, --input-schema, --fixed-body, --place, --response, --kind, or a --no-* form).',
    );
  }
  const { client } = requireAuthClient();
  const { data } = await client.patch(operationsPath(connection, operation), { ...teamField(options.team), ...body });
  outputSuccess(data.data, formatConnectionOperation);
}

export async function connectionOperationRemove(connection: string, operation: string, options: { team?: string }): Promise<void> {
  const { client } = requireAuthClient();
  const body = teamField(options.team);
  await client.delete(operationsPath(connection, operation), Object.keys(body).length ? { data: body } : {});
  // The references as given, as `connection rm` echoes them.
  outputSuccess({ connection, operation, message: `Operation ${operation} removed from ${connection}` });
}

/** Call an operation by name with its input (`--input` or `--input-file`); the server checks the input against its schema. */
export async function connectionRun(
  connection: string,
  operation: string,
  options: { team?: string; input?: string; inputFile?: string },
): Promise<void> {
  const input = jsonFrom(options.input, options.inputFile, 'input');
  const { client } = requireAuthClient();
  const payload: Record<string, unknown> = { ...teamField(options.team) };
  if (input !== undefined) payload.input = input;
  const { data } = await client.post(`${operationsPath(connection, operation)}/call`, payload);
  // `{ status, body }` as bare JSON in human mode, as `connection call` prints, so a skill can
  // `JSON.parse(stdout)`; --json wraps it in the standard { ok, data } envelope.
  outputSuccess(data.data, (d) => JSON.stringify(d));
}
