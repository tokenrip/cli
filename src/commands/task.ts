import { requireAuthClient } from '../auth-client.js';
import { outputSuccess } from '../output.js';
import { CliError, type DomainErrorDetails } from '../errors.js';
import { parseRevision, playbookFlag } from '../input.js';
import { textFrom } from '../text-input.js';
import { formatDecision, formatTask, formatTaskList, formatTaskStarted, formatTaskTimeline } from '../formatters.js';

export interface TaskListOptions {
  /** The workspace; without it (and without `parentId`), the server's: the only one the caller reads. */
  workspaceId?: string;
  status?: string;
  /** Only tasks that follow this playbook: its id, its name or its shorthand (playbooks plan P4). */
  playbook?: string;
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
  /** The workspace; without it (and without `parentId`), the server's: the only one the caller adds tasks in. */
  workspaceId?: string;
  /** `me`, a person (account id or alias), or an agent: `agent:me`, `agent:<name>` (your own), `agent:<key id>` or `agent:<handle>`. */
  assignee?: string;
  /** Who decides its submission, named as the assignee is; it may be the assignee, never the submitter. */
  reviewer?: string;
  /** A task this one belongs under: its workspace is the new task's. */
  parentId?: string;
  /** The playbook it follows: its id, its name or its shorthand (playbooks plan P4); its defaults fill the doer and reviewer left out. */
  playbook?: string;
  /** Labels: the person's own words for grouping work (`--label`, repeatable). */
  label?: string[];
  body?: string;
  /** `--body-file`: the body from a file, verbatim (`-`: stdin). */
  bodyFile?: string;
  payload?: string;
  /** Files and pages the work uses: `artifact:<id>[@version]` or `url:<address>`, repeatable. */
  link?: string[];
  /** What starts when it is done: `--then-start` values, or `false` (`--no-then-start`) for nothing. */
  thenStart?: string[] | false;
  /** `--scheduled-for`: file it Scheduled for this time (an ISO moment, or a clock time read in the account's zone). */
  scheduledFor?: string;
  /** `--delay`: file it Scheduled for this long from now (`30m`, `12h`, `3d`, `2w`). */
  delay?: string;
  /** `--from-entry`, repeatable: list entries of the task's workspace the task is made from, sent as `fromEntries` (lists plan M10); each is removed, pointing at the task. */
  fromEntry?: string[];
}

export interface TaskUpdateOptions {
  /** The revision read: needed with any field; a move alone (`position`, `before`, `after`) needs none. */
  expectedRevision?: string;
  title?: string;
  body?: string;
  /** `--body-file`: the new body from a file, verbatim (`-`: stdin). */
  bodyFile?: string;
  assignee?: string;
  reviewer?: string;
  /** A playbook to follow (its id, its name or its shorthand), or `false` (`--no-playbook`) to follow none. */
  playbook?: string | false;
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
  /** `--scheduled-for` sets or moves its time; `false` (`--no-scheduled-for`) clears it: To do now. */
  scheduledFor?: string | false;
  /** `--delay`: set or move its time to this long from now. */
  delay?: string;
}

function invalid(message: string): CliError {
  return new CliError('INVALID_ARGUMENT', message);
}

/**
 * A task's home as sent: `--workspace-id` and `--parent-id`, each when given (call friction sweep plan
 * M7). The server derives the rest: a parent names its workspace, a workspace beside it must be that
 * one, and with neither it takes the only workspace the caller can use, else answers
 * `WORKSPACE_REQUIRED` listing them.
 */
function home(options: { workspaceId?: string; parentId?: string }): Record<string, string> {
  return {
    ...(options.workspaceId !== undefined ? { workspaceId: options.workspaceId } : {}),
    ...(options.parentId !== undefined ? { parentId: options.parentId } : {}),
  };
}

/** `--label` values, each repeated or a comma list, as one list (the server checks each and drops a repeat). */
export function labelFlags(values: string[] | undefined): string[] {
  return (values ?? []).flatMap((value) => value.split(',')).map((label) => label.trim()).filter(Boolean);
}

/**
 * A follow-on as the API takes it (chains and triggers plan M4; a playbook in place of a type, playbooks
 * plan P4): a playbook (its id, its name or its shorthand), a doer, or both, with an optional title and delay (task
 * scheduling plan M8: the started task waits that long, Scheduled).
 */
export type FollowOnBody = { playbook?: string; assignee?: string; title?: string; delay?: string };

const FOLLOW_ON_KEYS = new Set(['playbook', 'assignee', 'title', 'delay']);

/** The retired spellings of a follow-on's playbook (playbooks plan P4), refused before any request: never sent as a playbook. */
const THEN_START_TYPE_RETIRED = '--then-start type:<type> is now --then-start playbook:<name|id>: a type is now a playbook\'s name (rip playbook list).';
const THEN_START_JSON_TYPE_RETIRED = '--then-start takes "playbook" where it took "type": {"playbook":"<name|id>","assignee":"…","title":"…","delay":"3d"} (rip playbook list).';

/**
 * `--then-start` (repeatable), `--no-then-start` and, on update, `--default-then-start` as the API's
 * `thenStart` (chains and triggers plan M9): a list of follow-ons (each value a doer, `me`, an alias or
 * `agent:<name>`; `playbook:<name|id>`; or a JSON object with `playbook`, `assignee`, `title` and `delay`), `[]` for
 * nothing follows (`false`, from `--no-then-start`), or `null` for the default. Undefined sends none, so
 * the list stays as it is. The server checks each entry (a live playbook, a doer who can hold the role). The
 * retired `type:<type>` and a JSON `type` are refused here, naming the playbook spelling.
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
      try { parsed = JSON.parse(value); } catch { throw invalid(`--then-start ${JSON.stringify(value)} is not valid JSON: a follow-on object is {"playbook": "...", "assignee": "...", "title": "...", "delay": "3d"}.`); }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw invalid('--then-start takes one follow-on (a JSON object, a doer or playbook:<name|id>); repeat it for more, not a JSON array.');
      if (Object.hasOwn(parsed, 'type')) throw invalid(THEN_START_JSON_TYPE_RETIRED);
      const extra = Object.keys(parsed).filter((key) => !FOLLOW_ON_KEYS.has(key));
      if (extra.length) throw invalid(`--then-start names a follow-on by playbook, assignee, title and delay only, not ${extra.join(', ')}.`);
      return parsed as FollowOnBody;
    }
    if (value.startsWith('type:')) throw invalid(THEN_START_TYPE_RETIRED);
    if (value.startsWith('playbook:')) {
      const playbook = value.slice('playbook:'.length);
      if (!playbook.trim()) throw invalid('--then-start playbook:<name|id> needs the playbook: its id, its name or its shorthand (rip playbook list).');
      return { playbook };
    }
    if (!value.trim()) throw invalid('--then-start needs a doer (me, @alias, agent:<name>), playbook:<name|id> or a JSON follow-on.');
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
  const q = new URLSearchParams(home(options));
  if (options.status) q.set('status', options.status);
  if (options.playbook !== undefined) q.set('playbook', playbookFlag(options.playbook));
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
  const body: Record<string, unknown> = { title, ...home(options) };
  const text = textFrom(options.body, options.bodyFile, { inline: '--body', file: '--body-file' });
  const { client } = requireAuthClient();
  // `me`, account ids, aliases and every `agent:` form pass through; the server resolves them.
  if (options.assignee) body.assignee = options.assignee;
  if (options.reviewer) body.reviewer = options.reviewer;
  if (options.playbook !== undefined) body.playbook = playbookFlag(options.playbook);
  const labels = labelFlags(options.label);
  if (labels.length) body.labels = labels;
  if (text) body.body = text;
  const links = parseLinkFlags(options.link);
  if (links.length) body.links = links;
  const thenStart = thenStartBody(options.thenStart);
  if (thenStart !== undefined) body.thenStart = thenStart;
  // Task scheduling plan M8: each as given; the server reads the time and refuses both together.
  if (options.scheduledFor !== undefined) body.scheduledFor = options.scheduledFor;
  if (options.delay !== undefined) body.delay = options.delay;
  if (options.fromEntry?.length) body.fromEntries = options.fromEntry;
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
  const text = textFrom(options.body, options.bodyFile, { inline: '--body', file: '--body-file' });
  const { client } = requireAuthClient();
  if (options.title !== undefined) body.title = options.title;
  if (text !== undefined) body.body = text;
  if (options.assignee !== undefined) body.assignee = options.assignee;
  if (options.reviewer !== undefined) body.reviewer = options.reviewer;
  if (options.playbook !== undefined) body.playbook = options.playbook === false ? null : playbookFlag(options.playbook);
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
  // Task scheduling plan M8: a time needs no revision; `--no-scheduled-for` clears it (To do now).
  if (options.scheduledFor !== undefined) body.scheduledFor = options.scheduledFor === false ? null : options.scheduledFor;
  if (options.delay !== undefined) body.delay = options.delay;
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
  /** The workspace (id or slug); without it, the server's: the only one the caller can work in. */
  workspaceId?: string;
  leaseHours?: string;
}

/**
 * Next (task definitions plan M4): the first task that waits on this agent in the workspace, a
 * review to decide, then a task to do. A task is started under the lease; a review comes
 * back as it stands, not started. It arrives with its playbook and instructions. When nothing
 * was free to take just now (none waits, or the one that does was locked by another write) it prints
 * "No task" with the tasks this agent holds there, and exits 0.
 */
export async function taskNext(options: TaskNextOptions): Promise<void> {
  const { client } = requireAuthClient();
  const body = {
    ...(options.workspaceId !== undefined ? { workspaceId: options.workspaceId } : {}),
    ...(options.leaseHours !== undefined ? { leaseHours: Number(options.leaseHours) } : {}),
  };
  const { data } = await client.post('/v0/tasks/start', body);
  outputSuccess(data.data, formatTaskStarted);
}

export interface TaskStopOptions {
  /** Who the task is for next, named as on `task add`, or `false` (`--no-assignee`) for anyone. */
  assignee?: string | false;
  /** A comment posted to the task's thread with the stop. */
  comment?: string;
  /** `--comment-file`: the comment from a file, verbatim (`-`: stdin). */
  commentFile?: string;
}

/**
 * Put a task you hold back in To do, or withdraw your own submission In review (its round closes
 * withdrawn). `--assignee` says who it is for next (`--no-assignee`: anyone) and `--comment` posts
 * to its thread in the same write; without them the task stays for whoever it was for.
 */
export async function taskStop(id: string, options: TaskStopOptions = {}): Promise<void> {
  const comment = textFrom(options.comment, options.commentFile, { inline: '--comment', file: '--comment-file' });
  const { client } = requireAuthClient();
  const body: Record<string, unknown> = {};
  if (options.assignee !== undefined) body.assignee = options.assignee === false ? null : options.assignee;
  if (comment !== undefined) body.comment = comment;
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

/**
 * A task's result: `--result`, or `--result-file` (a path, `-` for stdin). `--result-text` is
 * `--result`'s older spelling, accepted and out of help (call friction sweep plan P7); the spellings
 * together are one text sent twice, refused.
 */
export interface TaskResultOptions {
  result?: string;
  resultFile?: string;
  resultText?: string;
}

function resultOf(options: TaskResultOptions): string | undefined {
  if (options.result !== undefined && options.resultText !== undefined) {
    throw new CliError('INVALID_ARGS', 'Give --result or --result-text, not both: --result-text is --result\'s older spelling.');
  }
  return textFrom(options.result ?? options.resultText, options.resultFile, { inline: '--result', file: '--result-file' });
}

/** Complete with what the work produced: links (`--link`) and what was done (`--result`, at most 64,000 characters). */
export async function taskDone(id: string, options: { link?: string[] } & TaskResultOptions): Promise<void> {
  const links = parseLinkFlags(options.link);
  const result = resultOf(options);
  const { client } = requireAuthClient();
  const body = { ...(links.length ? { links } : {}), ...(result !== undefined ? { result } : {}) };
  const { data } = await client.post(taskPath(id, 'complete'), body);
  outputSuccess(data.data, formatTask);
}

/** Won't do: To do or Doing → Cancelled (reopenable). */
export async function taskCancel(id: string, options: { reason?: string; reasonFile?: string; expectedRevision?: string }): Promise<void> {
  const expectedRevision = options.expectedRevision === undefined ? undefined : parseRevision(options.expectedRevision);
  const reason = textFrom(options.reason, options.reasonFile, { inline: '--reason', file: '--reason-file' });
  const { client } = requireAuthClient();
  const { data } = await client.post(taskPath(id, 'cancel'), {
    ...(reason ? { reason } : {}),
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
 * Fail a task you hold (chains and triggers plan M16): it cannot be done as asked. The report, required
 * (`--result` or `--result-file`): what went wrong and what was tried; it becomes the task's result.
 */
export async function taskFail(id: string, options: { result?: string; resultFile?: string }): Promise<void> {
  const result = resultOf(options);
  if (result === undefined) throw invalid('A failed task needs its report: --result <text> or --result-file <path> (what went wrong and what was tried).');
  const { client } = requireAuthClient();
  const { data } = await client.post(taskPath(id, 'fail'), { result });
  outputSuccess(data.data, formatTask);
}

/**
 * The fields only a new task takes; on an existing task each is refused before any request. `noun`
 * names the new thing and `verb` what is done on an existing task (`question`, `ask`); `verb` is `noun` unless given.
 */
function newTaskFields(id: string | undefined, options: Record<string, unknown>, fields: Record<string, string>, noun: string, verb = noun): void {
  if (id === undefined) {
    if (!options.title) throw invalid(`A new ${noun} needs --title; to ${verb} on an existing task, pass its id.`);
    return;
  }
  const given = Object.entries(fields).filter(([key]) => options[key] !== undefined).map(([, flag]) => flag);
  if (given.length) throw invalid(`${given.join(', ')} ${given.length === 1 ? 'is' : 'are'} for a new task only; an existing task keeps its own.`);
}

export interface TaskSubmitOptions {
  /** A new submission: the workspace and the parent, each when given (the server derives the rest), and the title. */
  workspaceId?: string;
  parentId?: string;
  title?: string;
  body?: string;
  /** `--body-file`: a new submission's context from a file, verbatim (`-`: stdin). */
  bodyFile?: string;
  /** The exact text the action uses: inline, or read from a file. */
  draft?: string;
  draftFile?: string;
  /** The approve button's verb ("Post"); "Approve" without it. */
  verb?: string;
  /** A comment posted with the submission, in the same write. */
  comment?: string;
  /** `--comment-file`: the comment from a file, verbatim (`-`: stdin). */
  commentFile?: string;
  /** The playbook it follows (its id, its name or its shorthand); on an existing task, set only when it has none. */
  playbook?: string;
  /** Whom the review is addressed to; the account's operator when neither you nor the task names one. */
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
  newTaskFields(id, options as Record<string, unknown>, { title: '--title', workspaceId: '--workspace-id', parentId: '--parent-id', body: '--body', bodyFile: '--body-file' }, 'submission');
  const draft = textFrom(options.draft, options.draftFile, { inline: '--draft', file: '--draft-file' });
  const context = textFrom(options.body, options.bodyFile, { inline: '--body', file: '--body-file' });
  const comment = textFrom(options.comment, options.commentFile, { inline: '--comment', file: '--comment-file' });
  const links = parseLinkFlags(options.link);
  const draftArtifacts = parseDraftArtifacts(options.draftArtifact);
  const thenStart = thenStartBody(options.thenStart);
  const body: Record<string, unknown> = {};
  if (id === undefined) {
    Object.assign(body, home(options));
    body.title = options.title;
    if (context !== undefined) body.body = context;
  }
  if (draft !== undefined) body.draft = draft;
  if (draftArtifacts.length) body.draftArtifacts = draftArtifacts;
  if (options.verb !== undefined) body.approveVerb = options.verb;
  if (comment !== undefined) body.comment = comment;
  if (options.playbook !== undefined) body.playbook = playbookFlag(options.playbook);
  if (options.reviewer !== undefined) body.reviewer = options.reviewer;
  if (links.length) body.links = links;
  if (thenStart !== undefined) body.thenStart = thenStart;
  const { client } = requireAuthClient();
  const { data } = await client.post(taskPath(id, 'submit'), body);
  outputSuccess(data.data, formatTask);
}

export interface TaskAskOptions {
  /** A new question: the workspace and the parent, each when given (the server derives the rest), and the title. */
  workspaceId?: string;
  parentId?: string;
  title?: string;
  /** The question, inline or read from a file (`-`: stdin); exactly one of the two. */
  question?: string;
  questionFile?: string;
  /** `--option <label>`, repeatable: the choices, in the order given, each one label (a comma stays in it). */
  option?: string[];
  /** The playbook it follows (its id, its name or its shorthand); on an existing task, set only when it has none. */
  playbook?: string;
  /** Who answers; the account's operator when neither you nor the task names one, never you. */
  reviewer?: string;
}

/**
 * Ask a question only the task's reviewer can answer (agent requests to a person plan M6): a new task
 * In review, or a new round on a task that is free or yours. The task waits In review for the answer,
 * which gives it back To do with the answer on its latest round. The server checks the choices (how
 * many, how long, none twice); the question's text and the new task's title are checked here first.
 */
export async function taskAsk(id: string | undefined, options: TaskAskOptions): Promise<void> {
  if (options.question === undefined && options.questionFile === undefined) {
    throw invalid('A question needs its text: --question <text>, or --question-file <path> (- for stdin).');
  }
  newTaskFields(id, options as Record<string, unknown>, { title: '--title', workspaceId: '--workspace-id', parentId: '--parent-id' }, 'question', 'ask');
  const question = textFrom(options.question, options.questionFile, { inline: '--question', file: '--question-file' });
  const body: Record<string, unknown> = {};
  if (id === undefined) {
    Object.assign(body, home(options));
    body.title = options.title;
  }
  body.question = question;
  if (options.option?.length) body.options = options.option;
  if (options.playbook !== undefined) body.playbook = playbookFlag(options.playbook);
  if (options.reviewer !== undefined) body.reviewer = options.reviewer;
  const { client } = requireAuthClient();
  const { data } = await client.post(taskPath(id, 'ask'), body);
  outputSuccess(data.data, formatTask);
}

export interface TaskReportOptions extends TaskResultOptions {
  /** A new report: the workspace and the parent, each when given (the server derives the rest), and the title. */
  workspaceId?: string;
  parentId?: string;
  title?: string;
  body?: string;
  /** `--body-file`: a new report's details from a file, verbatim (`-`: stdin). */
  bodyFile?: string;
  /** A new report: the playbook it followed (its id, its name or its shorthand). */
  playbook?: string;
  /** A new report: its labels (`--label`, repeatable). */
  label?: string[];
  link?: string[];
}

/** Report work already done that needed no approval: a new task born Done, or a later result on a Done task. */
export async function taskReport(id: string | undefined, options: TaskReportOptions): Promise<void> {
  newTaskFields(id, options as Record<string, unknown>, { title: '--title', workspaceId: '--workspace-id', parentId: '--parent-id', body: '--body', bodyFile: '--body-file', playbook: '--playbook', label: '--label' }, 'report');
  const links = parseLinkFlags(options.link);
  const result = resultOf(options);
  const details = textFrom(options.body, options.bodyFile, { inline: '--body', file: '--body-file' });
  const body: Record<string, unknown> = {};
  if (id === undefined) {
    Object.assign(body, home(options));
    body.title = options.title;
    if (details !== undefined) body.body = details;
    if (options.playbook !== undefined) body.playbook = playbookFlag(options.playbook);
    const labels = labelFlags(options.label);
    if (labels.length) body.labels = labels;
  }
  if (result !== undefined) body.result = result;
  if (links.length) body.links = links;
  const { client } = requireAuthClient();
  const { data } = await client.post(taskPath(id, 'report'), body);
  outputSuccess(data.data, formatTask);
}

export interface TaskDecideOptions {
  /** Exactly one of the three decisions (a no is `rip task cancel`, plan D22): a draft's two, or a question's answer. */
  approve?: boolean;
  sendBack?: boolean;
  answer?: boolean;
  /** With `--answer`: the choice that answers the question, by its number (1-based), as `rip task show` lists them. */
  option?: string | string[];
  /** The revision you read: a draft replaced since is refused `CONFLICT`. */
  expectedRevision: string;
  /** Posted with the decision; a send back needs one (what to change); an answer's words. */
  comment?: string;
  /** `--comment-file`: the comment from a file, verbatim (`-`: stdin). */
  commentFile?: string;
  /** Approve only: a file whose text is approved instead of the draft (sent as `edits.text`). */
  editedDraftFile?: string;
  /** Approve only: `<id>@<version>`, repeatable: a draft artifact at its current version (sent as `edits.artifacts`). Omit it to approve each draft file as it is now. */
  editArtifact?: string[];
  /** Approve only: what starts when it is done, replacing the task's list in the same write (`false`: nothing). */
  thenStart?: string[] | false;
  /** Any decision: one correction recorded on the task's playbook in the same write, this round its source (corrections and outcomes plan M12). */
  correction?: string;
}

const DECISIONS = [['approve', 'approve'], ['sendBack', 'send_back'], ['answer', 'answer']] as const;

/** A choice's number on `--option`: a whole number of at least 1, in plain digits. */
const OPTION_NUMBER = /^[1-9][0-9]*$/;

/**
 * What a decision the open round does not take is told (agent requests to a person plan M6), in the
 * CLI's flags: what the round takes, and `rip task show`, which prints its question and numbered
 * choices, or its draft. The server's message names its contract's fields.
 */
function roundRefusalHint(id: string, details: DomainErrorDetails): string | undefined {
  const show = `rip task show ${id}`;
  switch (details.reason) {
    case 'round_asks_answer':
      return `This round asks a question: decide it with --answer and --option <n> (one of its choices, by its number), --comment "…" (the answer in words), or both. ${show} prints the question and its numbered choices.`;
    case 'round_asks_approval':
      return `This round asks for approval of a draft: decide it with --approve, or --send-back with --comment "…" saying what to change; --answer replies to a question. ${show} prints the draft.`;
    case 'no_options':
      return `This question offers no choices: answer it in words with --answer --comment "…", and leave --option out. ${show} prints the question.`;
    case 'option_not_listed': {
      const range = details.options?.length ? `, from 1 to ${details.options.length}` : '';
      return `--option is the number of one of the question's choices${range}. ${show} prints the question and its numbered choices.`;
    }
    default: return undefined;
  }
}

/**
 * Decide a review addressed to you: approve (optionally with edits), which finishes the task, send it back with a
 * comment, or answer the question its round asks (by a choice's number, in words, or both), which gives the task
 * back To do. A no is `rip task cancel` (plan D22). Every flag rule is checked before the edits file is read.
 */
export async function taskDecide(id: string, options: TaskDecideOptions): Promise<void> {
  const chosen = DECISIONS.filter(([flag]) => options[flag]);
  if (chosen.length !== 1) throw invalid('Give exactly one of --approve, --send-back and --answer. To say no, cancel the task: rip task cancel <id> [--reason <text>].');
  const decision = chosen[0]![1];
  const worded = options.comment !== undefined || options.commentFile !== undefined;
  // --option repeats on `rip task ask`; here it names one choice, so a second is refused, never dropped.
  const picks = options.option === undefined ? [] : [options.option].flat();
  if (picks.length > 1) throw invalid('--option names one choice here: give it once, the number of the choice that answers the question.');
  const option = picks[0];
  if (decision !== 'answer' && option !== undefined) throw invalid('--option goes with --answer: the number of the choice that answers the question.');
  if (decision === 'answer' && option === undefined && !worded) {
    throw invalid('An answer needs --option <n> (one of the question\'s choices, by its number), --comment (the answer in words), or both.');
  }
  if (option !== undefined && !(OPTION_NUMBER.test(option) && Number.isSafeInteger(Number(option)))) {
    throw invalid('--option must be a whole number of at least 1: a choice\'s number, as rip task show <id> lists them.');
  }
  if (decision !== 'approve' && options.editedDraftFile !== undefined) throw invalid('An edited draft goes with --approve: it is the text then approved.');
  if (decision !== 'approve' && options.editArtifact?.length) throw invalid('--edit-artifact goes with --approve: it names the version of a draft artifact then approved.');
  if (decision === 'send_back' && !worded) throw invalid('A send back needs --comment (or --comment-file): what to change before the next round.');
  if (decision !== 'approve' && options.thenStart !== undefined) throw invalid('--then-start and --no-then-start go with --approve: what the approval starts.');
  const thenStart = thenStartBody(options.thenStart);
  const expectedRevision = parseRevision(options.expectedRevision);
  const editedArtifacts = parseEditArtifacts(options.editArtifact);
  // The comment's two forms are refused (textFrom) before either file is read.
  const comment = textFrom(options.comment, options.commentFile, { inline: '--comment', file: '--comment-file' });
  const edited = textFrom(undefined, options.editedDraftFile, { inline: '--edited-draft-file', file: '--edited-draft-file' });
  const body: Record<string, unknown> = { expectedRevision, decision };
  if (option !== undefined) body.option = Number(option);
  if (comment !== undefined) body.comment = comment;
  if (thenStart !== undefined) body.thenStart = thenStart;
  if (options.correction !== undefined) body.correction = options.correction;
  if (edited !== undefined || editedArtifacts.length) {
    body.edits = { ...(edited !== undefined ? { text: edited } : {}), ...(editedArtifacts.length ? { artifacts: editedArtifacts } : {}) };
  }
  const { client } = requireAuthClient();
  try {
    const { data } = await client.post(taskPath(id, 'decide'), body);
    outputSuccess(data.data, formatDecision);
  } catch (err) {
    // A decision the round does not take: the hint says, in flags, what it takes and where its choices are.
    if (err instanceof CliError && err.code === 'INVALID_FIELD' && err.details && !Array.isArray(err.details)) {
      const hint = roundRefusalHint(id, err.details as DomainErrorDetails);
      if (hint) err.hint = hint;
    }
    throw err;
  }
}
