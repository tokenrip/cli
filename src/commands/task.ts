import fs from 'node:fs';
import path from 'node:path';
import { requireAuthClient } from '../auth-client.js';
import { outputSuccess } from '../output.js';
import { CliError } from '../errors.js';
import { parseRevision } from '../input.js';
import { formatDecision, formatTask, formatTaskList, formatTaskStarted, formatTaskTimeline } from '../formatters.js';

export interface TaskListOptions {
  /** The workspace, or `parentId` alone (its children, in its workspace). */
  workspaceId?: string;
  status?: string;
  /** Only tasks of this type (a free tag). */
  type?: string;
  /** Only tasks with all of these labels: `--label`, repeated or a comma list. */
  label?: string[];
  mine?: boolean;
  /** Only tasks for no one (`assignee=none`); never beside `mine`. */
  unassigned?: boolean;
  /** Only what waits on the caller (`waiting=me`): the one waiting rule, in its own order. */
  waiting?: boolean;
  since?: string;
  /** `--records` (true) / `--no-records` (false): only records of work, or none of them; absent: both. */
  records?: boolean;
  limit?: string;
  cursor?: string;
  /** `created` or `finished` (done and cancelled only); omitted, the server picks queue order for open statuses. */
  order?: string;
  /** `me`: reviews In review addressed to you. */
  reviewer?: string;
  /** Only this task's children. */
  parentId?: string;
}

export interface TaskAddOptions {
  /** The workspace, or `parentId` alone (the parent's workspace). */
  workspaceId?: string;
  /** `me`, a person (account id or alias), or an agent: `agent:me`, `agent:<name>` (your own), `agent:<key id>` or `agent:<handle>`. */
  assignee?: string;
  /** Who decides its submission, named as the assignee is; it may be the assignee, never the submitter. */
  reviewer?: string;
  /** A task this one belongs under: its workspace is the new task's. */
  parentId?: string;
  /** What kind of work it is: a free tag agents filter on. */
  type?: string;
  /** Labels: the person's own words for grouping work (`--label`, repeatable). */
  label?: string[];
  body?: string;
  due?: string;
  payload?: string;
  /** Files and pages the work uses: `artifact:<id>[@version]` or `url:<address>`, repeatable. */
  link?: string[];
  /** What starts when it is done: `--then-start` values, or `false` (`--no-then-start`) for nothing. */
  thenStart?: string[] | false;
}

export interface TaskUpdateOptions {
  /** The revision read: needed with any field; a move alone (`position`, `before`, `after`) needs none. */
  expectedRevision?: string;
  title?: string;
  body?: string;
  assignee?: string;
  reviewer?: string;
  /** A type to set, or `false` (`--no-type`) to clear it. */
  type?: string | false;
  /** Labels to add and to remove (`--add-label`, `--remove-label`, each repeatable). */
  addLabel?: string[];
  removeLabel?: string[];
  /** Files and pages to add to what the work uses, as `--link` on add. */
  link?: string[];
  /** Files and pages to remove from what the work uses, by target: `artifact:<id>` or `url:<address>`. */
  removeLink?: string[];
  /** Move it to the front (`top`) or back (`bottom`) of the queue. */
  position?: string;
  /** Move it just before this task in the queue. */
  before?: string;
  /** Move it just after this task in the queue. */
  after?: string;
  /** What starts when it is done: `--then-start` values, or `false` (`--no-then-start`) for nothing. */
  thenStart?: string[] | false;
  /** `--default-then-start`: back to the default (an approval hands back to the submitting agent). */
  defaultThenStart?: boolean;
}

function invalid(message: string): CliError {
  return new CliError('INVALID_ARGUMENT', message);
}

/** A task's home: `--workspace-id`, or `--parent-id` alone (the parent's workspace), never both. */
function home(options: { workspaceId?: string; parentId?: string }, needed: string): Record<string, string> {
  if (options.workspaceId !== undefined && options.parentId !== undefined) {
    throw invalid('Give --workspace-id or --parent-id, not both: a parent names its workspace.');
  }
  if (options.parentId !== undefined) return { parentId: options.parentId };
  if (options.workspaceId !== undefined) return { workspaceId: options.workspaceId };
  throw invalid(`${needed} needs --workspace-id, or --parent-id for a task under another one.`);
}

/** `--label` values, each repeated or a comma list, as one list (the server checks each and drops a repeat). */
export function labelFlags(values: string[] | undefined): string[] {
  return (values ?? []).flatMap((value) => value.split(',')).map((label) => label.trim()).filter(Boolean);
}

/** A follow-on as the API takes it (chains and triggers plan M4): a type, a doer, or both, with an optional title. */
export type FollowOnBody = { type?: string; assignee?: string; title?: string };

const FOLLOW_ON_KEYS = new Set(['type', 'assignee', 'title']);

/**
 * `--then-start` (repeatable), `--no-then-start` and, on update, `--default-then-start` as the API's
 * `thenStart` (chains and triggers plan M9): a list of follow-ons (each value a doer, `me`, an alias or
 * `agent:<name>`; `type:<type>`; or a JSON object with `type`, `assignee` and `title`), `[]` for
 * nothing follows (`false`, from `--no-then-start`), or `null` for the default. Undefined sends none, so
 * the list stays as it is. The server checks each entry (a live type, a doer who can hold the role).
 */
export function thenStartBody(values: string[] | false | undefined, defaultThenStart?: boolean): FollowOnBody[] | null | undefined {
  if (defaultThenStart) {
    if (values !== undefined) throw invalid('Give --default-then-start alone: it clears the list to the default, so it goes with no --then-start or --no-then-start.');
    return null;
  }
  if (values === undefined) return undefined;
  if (values === false) return [];
  return values.map((value) => {
    if (/^\s*[[{]/.test(value)) {
      let parsed: unknown;
      try { parsed = JSON.parse(value); } catch { throw invalid(`--then-start ${JSON.stringify(value)} is not valid JSON: a follow-on object is {"type": "...", "assignee": "...", "title": "..."}.`); }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw invalid('--then-start takes one follow-on (a JSON object, a doer or type:<type>); repeat it for more, not a JSON array.');
      const extra = Object.keys(parsed).filter((key) => !FOLLOW_ON_KEYS.has(key));
      if (extra.length) throw invalid(`--then-start names a follow-on by type, assignee and title only, not ${extra.join(', ')}.`);
      return parsed as FollowOnBody;
    }
    if (value.startsWith('type:')) {
      const type = value.slice('type:'.length);
      if (!type) throw invalid('--then-start type:<type> needs the type: a type with a task definition here (rip definition list).');
      return { type };
    }
    if (!value.trim()) throw invalid('--then-start needs a doer (me, @alias, agent:<name>), type:<type> or a JSON follow-on.');
    return { assignee: value };
  });
}

function taskPath(id?: string, verb?: string): string {
  let p = '/v0/tasks';
  if (id) p += `/${encodeURIComponent(id)}`;
  if (verb) p += `/${verb}`;
  return p;
}

export async function taskList(options: TaskListOptions): Promise<void> {
  if (options.mine && options.unassigned) throw invalid('Use --mine or --unassigned, not both');
  const { client } = requireAuthClient();
  const q = new URLSearchParams(home(options, 'A task list'));
  if (options.status) q.set('status', options.status);
  if (options.type) q.set('type', options.type);
  const labels = labelFlags(options.label);
  if (labels.length) q.set('labels', labels.join(','));
  if (options.mine) q.set('assignee', 'me');
  if (options.unassigned) q.set('assignee', 'none');
  if (options.waiting) q.set('waiting', 'me');
  if (options.since) q.set('since', options.since);
  if (options.records !== undefined) q.set('recorded', String(options.records));
  if (options.limit) q.set('limit', options.limit);
  if (options.cursor) q.set('cursor', options.cursor);
  if (options.order) q.set('order', options.order);
  if (options.reviewer) q.set('reviewer', options.reviewer);
  const qs = q.toString();
  const { data } = await client.get(`${taskPath()}${qs ? `?${qs}` : ''}`);
  outputSuccess(data.data, formatTaskList);
}

/**
 * `rip task show <id> [--round <n>]`: the task with its latest round and the approved round's final
 * text; `--round` (a whole number of at least 1) adds that round whole.
 */
export async function taskShow(id: string, options: { round?: string } = {}): Promise<void> {
  let query = '';
  if (options.round !== undefined) {
    if (!/^[1-9][0-9]*$/.test(options.round)) throw invalid(`--round must be a whole number of at least 1: a round the task has, got "${options.round}".`);
    query = `?${new URLSearchParams({ round: options.round })}`;
  }
  const { client } = requireAuthClient();
  const { data } = await client.get(`${taskPath(id)}${query}`);
  outputSuccess(data.data, formatTask);
}

/** The most pages `rip task timeline` follows; a timeline that long is cut off with an error, never silently. */
export const TIMELINE_PAGES_MAX = 1000;

/**
 * `rip task timeline <id>`: the task's whole timeline, newest first, read page by page (30 entries
 * each) until `nextCursor` is null. A cursor the server repeats stops the loop.
 */
export async function taskTimeline(id: string): Promise<void> {
  const { client } = requireAuthClient();
  const entries: unknown[] = [];
  const seen = new Set<string>();
  let title: string | undefined;
  let cursor: string | null = null;
  for (let page = 0; ; page += 1) {
    if (page >= TIMELINE_PAGES_MAX) throw new CliError('TIMELINE_TOO_LONG', `Stopped after ${TIMELINE_PAGES_MAX} pages of the timeline.`);
    const query = cursor ? `?${new URLSearchParams({ timelineCursor: cursor })}` : '';
    const { data } = await client.get(`${taskPath(id)}${query}`);
    const detail = data.data as { title?: string; timeline?: { entries?: unknown[]; nextCursor?: string | null } };
    title ??= detail.title;
    entries.push(...(detail.timeline?.entries ?? []));
    cursor = detail.timeline?.nextCursor ?? null;
    if (!cursor) break;
    if (seen.has(cursor)) throw new CliError('TIMELINE_CURSOR_REPEATED', 'The server returned the same timeline cursor twice; stopped.');
    seen.add(cursor);
  }
  outputSuccess({ taskId: id, entries }, (value) => formatTaskTimeline({ ...value, title }));
}

export async function taskAdd(title: string, options: TaskAddOptions): Promise<void> {
  const body: Record<string, unknown> = { title, ...home(options, 'A new task') };
  const { client } = requireAuthClient();
  // `me`, account ids, aliases and every `agent:` form pass through; the server resolves them.
  if (options.assignee) body.assignee = options.assignee;
  if (options.reviewer) body.reviewer = options.reviewer;
  if (options.type) body.type = options.type;
  const labels = labelFlags(options.label);
  if (labels.length) body.labels = labels;
  if (options.body) body.body = options.body;
  if (options.due) body.due = options.due;
  const links = parseLinkFlags(options.link);
  if (links.length) body.links = links;
  const thenStart = thenStartBody(options.thenStart);
  if (thenStart !== undefined) body.thenStart = thenStart;
  if (options.payload !== undefined) {
    try {
      body.payload = JSON.parse(options.payload);
    } catch {
      throw new CliError('INVALID_JSON', '--payload is not valid JSON.');
    }
  }
  const { data } = await client.post(taskPath(), body);
  outputSuccess(data.data, formatTask);
}

export { parseRevision } from '../input.js';

/** The move `--position`, `--before` or `--after` names, at most one, as the server's `position`. */
function queuePosition(options: TaskUpdateOptions): string | { before: string } | { after: string } | undefined {
  const given = (['position', 'before', 'after'] as const).filter((flag) => options[flag] !== undefined);
  if (given.length > 1) throw invalid(`Give one of --position, --before and --after, not ${given.map((flag) => `--${flag}`).join(' and ')}: a task moves to one place.`);
  if (options.position !== undefined) {
    if (options.position !== 'top' && options.position !== 'bottom') throw invalid(`--position takes top or bottom, got "${options.position}"; use --before or --after <id> to place it beside a task.`);
    return options.position;
  }
  if (options.before !== undefined) return { before: options.before };
  if (options.after !== undefined) return { after: options.after };
  return undefined;
}

export async function taskUpdate(id: string, options: TaskUpdateOptions): Promise<void> {
  const position = queuePosition(options);
  const thenStart = thenStartBody(options.thenStart, options.defaultThenStart);
  const body: Record<string, unknown> = {};
  if (options.expectedRevision !== undefined) body.expectedRevision = parseRevision(options.expectedRevision);
  const { client } = requireAuthClient();
  if (options.title !== undefined) body.title = options.title;
  if (options.body !== undefined) body.body = options.body;
  if (options.assignee !== undefined) body.assignee = options.assignee;
  if (options.reviewer !== undefined) body.reviewer = options.reviewer;
  if (options.type !== undefined) body.type = options.type === false ? null : options.type;
  const addLabels = labelFlags(options.addLabel);
  if (addLabels.length) body.addLabels = addLabels;
  const removeLabels = labelFlags(options.removeLabel);
  if (removeLabels.length) body.removeLabels = removeLabels;
  const addLinks = parseLinkFlags(options.link);
  if (addLinks.length) body.addLinks = addLinks;
  const removeLinks = parseLinkFlags(options.removeLink, '--remove-link', false);
  if (removeLinks.length) body.removeLinks = removeLinks;
  if (position !== undefined) body.position = position;
  if (thenStart !== undefined) body.thenStart = thenStart;
  const { data } = await client.patch(taskPath(id), body);
  outputSuccess(data.data, formatTask);
}

export interface TaskStartOptions {
  leaseHours?: string;
}

/** Start a free task by its id, or renew your own hold (an agent's lease; never shorter). Your next task is {@link taskNext}. */
export async function taskStart(id: string, options: TaskStartOptions): Promise<void> {
  const { client } = requireAuthClient();
  const lease = options.leaseHours !== undefined ? { leaseHours: Number(options.leaseHours) } : {};
  const { data } = await client.post(taskPath(id, 'start'), lease);
  outputSuccess(data.data, formatTask);
}

export interface TaskNextOptions {
  /** The workspace (id or slug). */
  workspaceId: string;
  leaseHours?: string;
}

/**
 * Next (task definitions plan M4): the first task that waits on this agent in the workspace, a
 * review to decide, then a task to do. A task is started under the lease; a review comes
 * back as it stands, not started. It arrives with its type's definition and instructions. When nothing
 * was free to take just now (none waits, or the one that does was locked by another write) it prints
 * "No task" with the tasks this agent holds there, and exits 0.
 */
export async function taskNext(options: TaskNextOptions): Promise<void> {
  const { client } = requireAuthClient();
  const body = { workspaceId: options.workspaceId, ...(options.leaseHours !== undefined ? { leaseHours: Number(options.leaseHours) } : {}) };
  const { data } = await client.post('/v0/tasks/start', body);
  outputSuccess(data.data, formatTaskStarted);
}

export interface TaskStopOptions {
  /** Who the task is for next, named as on `task add`, or `false` (`--no-assignee`) for anyone. */
  assignee?: string | false;
  /** A comment posted to the task's thread with the stop. */
  comment?: string;
}

/**
 * Put a task you hold back in To do, or withdraw your own submission In review (its round closes
 * withdrawn). `--assignee` says who it is for next (`--no-assignee`: anyone) and `--comment` posts
 * to its thread in the same write; without them the task stays for whoever it was for.
 */
export async function taskStop(id: string, options: TaskStopOptions = {}): Promise<void> {
  const { client } = requireAuthClient();
  const body: Record<string, unknown> = {};
  if (options.assignee !== undefined) body.assignee = options.assignee === false ? null : options.assignee;
  if (options.comment !== undefined) body.comment = options.comment;
  const { data } = await client.post(taskPath(id, 'stop'), body);
  outputSuccess(data.data, formatTask);
}

/** A link as the API takes it (task rounds plan D19): an artifact (optionally at a version) or a URL. */
export type TaskLinkBody = { artifact: string; version?: number | string } | { url: string };

/** A version id: `artifact:<id>@<version id>` names a version by its own id. */
const VERSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * `--link artifact:<id>[@<version>]` or `--link url:<https://…>` (repeatable), as the API's
 * `{ artifact, version? }` or `{ url }`. A version is a number or a version id. With
 * `withVersion: false` (`--remove-link`) a version is refused: a link is removed by its target.
 */
export function parseLinkFlags(raw: string[] | undefined, flag = '--link', withVersion = true): TaskLinkBody[] {
  return (raw ?? []).map((item) => {
    const colon = item.indexOf(':');
    if (colon < 1) throw new CliError('INVALID_LINKS', `${flag} expects artifact:<id> or url:<address>, got "${item}".`);
    const type = item.slice(0, colon);
    const value = item.slice(colon + 1);
    if (type === 'url') return { url: value };
    if (type !== 'artifact') throw new CliError('INVALID_LINKS', `${flag} type must be artifact or url, got "${type}".`);
    // A page URL holds no "@"; a version follows the last one.
    const at = value.lastIndexOf('@');
    if (at <= 0) return { artifact: value };
    if (!withVersion) throw new CliError('INVALID_LINKS', `${flag} names a link by its target only, without a version: "${item}".`);
    const raw = value.slice(at + 1);
    const artifact = value.slice(0, at);
    if (VERSION_ID.test(raw)) return { artifact, version: raw };
    const version = /^[1-9][0-9]*$/.test(raw) ? Number(raw) : NaN;
    if (!Number.isSafeInteger(version)) throw new CliError('INVALID_LINKS', `Bad version in "${item}": a number of at least 1, or a version id.`);
    return { artifact, version };
  });
}

/** Complete with what the work produced: links (`--link`) and what was done (`--result-text`, at most 64,000 characters). */
export async function taskDone(id: string, options: { link?: string[]; resultText?: string }): Promise<void> {
  const links = parseLinkFlags(options.link);
  const { client } = requireAuthClient();
  const body = { ...(links.length ? { links } : {}), ...(options.resultText !== undefined ? { result: options.resultText } : {}) };
  const { data } = await client.post(taskPath(id, 'complete'), body);
  outputSuccess(data.data, formatTask);
}

/** Won't do: To do or Doing → Cancelled (reopenable). */
export async function taskCancel(id: string, options: { reason?: string; expectedRevision?: string }): Promise<void> {
  const expectedRevision = options.expectedRevision === undefined ? undefined : parseRevision(options.expectedRevision);
  const { client } = requireAuthClient();
  const { data } = await client.post(taskPath(id, 'cancel'), {
    ...(options.reason ? { reason: options.reason } : {}),
    ...(expectedRevision !== undefined ? { expectedRevision } : {}),
  });
  outputSuccess(data.data, formatTask);
}

/**
 * Reopen a done or cancelled task. A failed task is a person's to retry (chains and triggers plan M16):
 * an agent's reopen of it is refused `TASK_FAILED`.
 * `--assignee` names who it is for once reopened (`--no-assignee`: anyone); without it, whoever it was for.
 */
export async function taskReopen(id: string, options: { assignee?: string | false } = {}): Promise<void> {
  const { client } = requireAuthClient();
  const body: Record<string, unknown> = {};
  if (options.assignee !== undefined) body.assignee = options.assignee === false ? null : options.assignee;
  const { data } = await client.post(taskPath(id, 'reopen'), body);
  outputSuccess(data.data, formatTask);
}

/**
 * Fail a task you hold (chains and triggers plan M16): it cannot be done as asked. `--result` is the
 * report, required: what went wrong and what was tried; it becomes the task's result.
 */
export async function taskFail(id: string, options: { result: string }): Promise<void> {
  const { client } = requireAuthClient();
  const { data } = await client.post(taskPath(id, 'fail'), { result: options.result });
  outputSuccess(data.data, formatTask);
}

/** Text given inline or read from a file, at most one of the two; a file is read verbatim, as the exact text. */
function textFrom(inline: string | undefined, file: string | undefined, flag: string): string | undefined {
  if (inline !== undefined && file !== undefined) throw invalid(`Give --${flag} or --${flag}-file, not both.`);
  if (file === undefined) return inline;
  const absPath = path.resolve(file);
  if (!fs.existsSync(absPath)) throw new CliError('FILE_NOT_FOUND', `File not found: ${absPath}`);
  return fs.readFileSync(absPath, 'utf-8');
}

/** The fields only a new task takes; on an existing task each is refused before any request. */
function newTaskFields(id: string | undefined, options: Record<string, unknown>, fields: Record<string, string>, verb: string): void {
  if (id === undefined) {
    if (!options.title) throw invalid(`A new ${verb} needs --title, and --workspace-id or --parent-id; to ${verb} on an existing task, pass its id.`);
    home(options, `A new ${verb}`);
    return;
  }
  const given = Object.entries(fields).filter(([key]) => options[key] !== undefined).map(([, flag]) => flag);
  if (given.length) throw invalid(`${given.join(', ')} ${given.length === 1 ? 'is' : 'are'} for a new task only; an existing task keeps its own.`);
}

export interface TaskSubmitOptions {
  /** A new submission: the workspace (or the parent, alone) and the title. */
  workspaceId?: string;
  parentId?: string;
  title?: string;
  body?: string;
  /** The exact text the action uses: inline, or read from a file. */
  draft?: string;
  draftFile?: string;
  /** The approve button's verb ("Post"); "Approve" without it. */
  verb?: string;
  /** A comment posted with the submission, in the same write. */
  comment?: string;
  /** What kind of work it is; on an existing task, set only when it has none. */
  type?: string;
  /** Whom the review is addressed to; your own person when neither you nor the task names one. */
  reviewer?: string;
  /** `artifact:<id>[@version]` or `url:<https://…>`, repeatable. */
  link?: string[];
  /** `<id>[@version]`, repeatable: the files the draft is made of, in order (at most 10). */
  draftArtifact?: string[];
  /** What starts when it is done: `--then-start` values, or `false` (`--no-then-start`) for nothing. */
  thenStart?: string[] | false;
}

/**
 * `--draft-artifact <id>[@version]` (repeatable): an artifact as `--link artifact:…` names it,
 * at a version number or id (else its current one), as the API's `draftArtifacts` entry.
 */
export function parseDraftArtifacts(raw: string[] | undefined): { artifact: string; version?: number | string }[] {
  return parseLinkFlags((raw ?? []).map((item) => `artifact:${item}`), '--draft-artifact') as { artifact: string; version?: number | string }[];
}

/**
 * `--edit-artifact <id>@<version>` (repeatable): a draft artifact at its current version
 * (a number or a version id), as the API's `edits.artifacts` entry. Omit it and the approval
 * approves each draft file as it is now.
 */
export function parseEditArtifacts(raw: string[] | undefined): { artifact: string; version: number | string }[] {
  return parseDraftArtifacts(raw).map((entry, index) => {
    if (entry.version === undefined) throw invalid(`--edit-artifact needs the current version: <id>@<version>, got "${raw![index]}".`);
    return { artifact: entry.artifact, version: entry.version };
  });
}

/**
 * Submit an action before it leaves the workspace (feed, review and instructions design §5.7): a new
 * task In review, or a new round on a task that is free or yours (replacing your own open round). The
 * reply is In review: stop there; it waits for its reviewer's decision (on-its-own approval is
 * retired, task definitions plan M6). Once approved, the task is Done: the approved round's final
 * material is its result.
 */
export async function taskSubmit(id: string | undefined, options: TaskSubmitOptions): Promise<void> {
  newTaskFields(id, options as Record<string, unknown>, { title: '--title', workspaceId: '--workspace-id', parentId: '--parent-id', body: '--body' }, 'submission');
  const draft = textFrom(options.draft, options.draftFile, 'draft');
  const links = parseLinkFlags(options.link);
  const draftArtifacts = parseDraftArtifacts(options.draftArtifact);
  const thenStart = thenStartBody(options.thenStart);
  const body: Record<string, unknown> = {};
  if (id === undefined) {
    Object.assign(body, home(options, 'A new submission'));
    body.title = options.title;
    if (options.body !== undefined) body.body = options.body;
  }
  if (draft !== undefined) body.draft = draft;
  if (draftArtifacts.length) body.draftArtifacts = draftArtifacts;
  if (options.verb !== undefined) body.approveVerb = options.verb;
  if (options.comment !== undefined) body.comment = options.comment;
  if (options.type !== undefined) body.type = options.type;
  if (options.reviewer !== undefined) body.reviewer = options.reviewer;
  if (links.length) body.links = links;
  if (thenStart !== undefined) body.thenStart = thenStart;
  const { client } = requireAuthClient();
  const { data } = await client.post(taskPath(id, 'submit'), body);
  outputSuccess(data.data, formatTask);
}

export interface TaskReportOptions {
  /** A new report: the workspace (or the parent, alone) and the title. */
  workspaceId?: string;
  parentId?: string;
  title?: string;
  body?: string;
  /** A new report: what kind of work it was. */
  type?: string;
  /** A new report: its labels (`--label`, repeatable). */
  label?: string[];
  /** What was done, at most 64,000 characters; a later result replaces the text. */
  resultText?: string;
  link?: string[];
}

/** Report work already done that needed no approval: a new task born Done, or a later result on a Done task. */
export async function taskReport(id: string | undefined, options: TaskReportOptions): Promise<void> {
  newTaskFields(id, options as Record<string, unknown>, { title: '--title', workspaceId: '--workspace-id', parentId: '--parent-id', body: '--body', type: '--type', label: '--label' }, 'report');
  const links = parseLinkFlags(options.link);
  const body: Record<string, unknown> = {};
  if (id === undefined) {
    Object.assign(body, home(options, 'A new report'));
    body.title = options.title;
    if (options.body !== undefined) body.body = options.body;
    if (options.type !== undefined) body.type = options.type;
    const labels = labelFlags(options.label);
    if (labels.length) body.labels = labels;
  }
  if (options.resultText !== undefined) body.result = options.resultText;
  if (links.length) body.links = links;
  const { client } = requireAuthClient();
  const { data } = await client.post(taskPath(id, 'report'), body);
  outputSuccess(data.data, formatTask);
}

export interface TaskDecideOptions {
  /** Exactly one of the two choices (a no is `rip task cancel`, plan D22). */
  approve?: boolean;
  sendBack?: boolean;
  /** The revision you read: a draft replaced since is refused `CONFLICT`. */
  expectedRevision: string;
  /** Posted with the decision; a send back needs one (what to change). */
  comment?: string;
  /** Approve only: a file whose text is approved instead of the draft (sent as `edits.text`). */
  editedDraftFile?: string;
  /** Approve only: `<id>@<version>`, repeatable: a draft artifact at its current version (sent as `edits.artifacts`). Omit it to approve each draft file as it is now. */
  editArtifact?: string[];
  /** Approve only: what starts when it is done, replacing the task's list in the same write (`false`: nothing). */
  thenStart?: string[] | false;
  /** Either choice: one correction recorded on the type's definition in the same write, this round its source (corrections and outcomes plan M12). */
  correction?: string;
}

const DECISIONS = [['approve', 'approve'], ['sendBack', 'send_back']] as const;

/**
 * Decide a review addressed to you: approve (optionally with edits), which finishes the task, or send it back with a
 * comment. A no is `rip task cancel` (plan D22). Every flag rule is checked before the edits file is read.
 */
export async function taskDecide(id: string, options: TaskDecideOptions): Promise<void> {
  const chosen = DECISIONS.filter(([flag]) => options[flag]);
  if (chosen.length !== 1) throw invalid('Give exactly one of --approve and --send-back. To say no, cancel the task: rip task cancel <id> [--reason <text>].');
  const decision = chosen[0]![1];
  if (decision !== 'approve' && options.editedDraftFile !== undefined) throw invalid('An edited draft goes with --approve: it is the text then approved.');
  if (decision !== 'approve' && options.editArtifact?.length) throw invalid('--edit-artifact goes with --approve: it names the version of a draft artifact then approved.');
  if (decision === 'send_back' && options.comment === undefined) throw invalid('A send back needs --comment: what to change before the next round.');
  if (decision !== 'approve' && options.thenStart !== undefined) throw invalid('--then-start and --no-then-start go with --approve: what the approval starts.');
  const thenStart = thenStartBody(options.thenStart);
  const expectedRevision = parseRevision(options.expectedRevision);
  const editedArtifacts = parseEditArtifacts(options.editArtifact);
  const edited = textFrom(undefined, options.editedDraftFile, 'edited-draft');
  const body: Record<string, unknown> = { expectedRevision, decision };
  if (options.comment !== undefined) body.comment = options.comment;
  if (thenStart !== undefined) body.thenStart = thenStart;
  if (options.correction !== undefined) body.correction = options.correction;
  if (edited !== undefined || editedArtifacts.length) {
    body.edits = { ...(edited !== undefined ? { text: edited } : {}), ...(editedArtifacts.length ? { artifacts: editedArtifacts } : {}) };
  }
  const { client } = requireAuthClient();
  const { data } = await client.post(taskPath(id, 'decide'), body);
  outputSuccess(data.data, formatDecision);
}
