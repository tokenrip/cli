import { requireAuthClient } from '../auth-client.js';
import { outputSuccess } from '../output.js';
import { CliError, type DomainErrorDetails } from '../errors.js';
import { parseDecimal, parseRevision, playbookFlag, problems, readEach, type Problems } from '../input.js';
import { parseDraftArtifacts, parseLinkFlags } from '../link-flags.js';
import { textFrom, textInto } from '../text-input.js';
import { formatDecision, formatFinishChanges, formatTask, formatTaskList, formatTaskStart, formatTaskStarted, formatTaskStep, formatTaskTimeline } from '../formatters.js';
import { handInOf, type HandInOptions } from './task-parts.js';
import { jsonEach } from './task-what-follows.js';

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
  /** `me`, a person (account id or alias), or an agent: `agent:me`, `agent:<name>` (your own), `agent:<agent id>` or `agent:<handle>`. */
  assignee?: string;
  /** Who decides its submission, named as the assignee is; it may be the assignee, never the submitter. */
  reviewer?: string;
  /** A task this one belongs under: its workspace is the new task's. */
  parentId?: string;
  /** `--unrelated`: file it alone, not as part of the task the agent is on (tasks that wait plan M5). */
  unrelated?: boolean;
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
  /** `--scheduled-for`: file it Scheduled for this time (an ISO moment, or a clock time read in the account's zone). */
  scheduledFor?: string;
  /** `--delay`: file it Scheduled for this long from now (`30m`, `12h`, `3d`, `2w`). */
  delay?: string;
  /** `--waits-for`, repeatable: tasks to be done first (tasks that wait plan M3); it is Waiting until they are. */
  waitsFor?: string[];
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
  /** `--scheduled-for` sets or moves its time; `false` (`--no-scheduled-for`) clears it: To do now. */
  scheduledFor?: string | false;
  /** `--delay`: set or move its time to this long from now, or on a Waiting task after the last of what it waits for finishes. */
  delay?: string;
  /** `--waits-for`, repeatable: the whole list of tasks to be done first; `false` (`--no-waits-for`) for none. */
  waitsFor?: string[] | false;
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

/** {@link home} of a new task, and `--unrelated`: filed alone, not as part of the task its agent is on (tasks that wait plan M5). */
function filing(options: { workspaceId?: string; parentId?: string; unrelated?: boolean }): Record<string, string | boolean> {
  return { ...home(options), ...(options.unrelated ? { unrelated: true } : {}) };
}

/** `--label` values, each repeated or a comma list, as one list (the server checks each and drops a repeat). */
export function labelFlags(values: string[] | undefined): string[] {
  return (values ?? []).flatMap((value) => value.split(',')).map((label) => label.trim()).filter(Boolean);
}

export function taskPath(id?: string, verb?: string): string {
  let p = '/v0/tasks';
  if (id) p += `/${encodeURIComponent(id)}`;
  if (verb) p += `/${verb}`;
  return p;
}

export async function taskList(options: TaskListOptions): Promise<void> {
  const found = problems();
  if (options.mine && options.unassigned) found.add(invalid('Use --mine or --unassigned, not both'));
  const q = new URLSearchParams(home(options));
  if (options.status) q.set('status', options.status);
  if (options.playbook !== undefined) found.run(() => q.set('playbook', playbookFlag(options.playbook!)));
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
  found.throwIfAny();
  const { client } = requireAuthClient();
  const qs = q.toString();
  const { data } = await client.get(`${taskPath()}${qs ? `?${qs}` : ''}`);
  outputSuccess(data.data, formatTaskList);
}

/**
 * `rip task show <id> [--round <n>]`: the task with its latest round and the approved round's final
 * text; `--round` (a whole number of at least 1) adds that round whole. `--finish-changes` reads a page of every change of its last
 * finish instead (lenient writes plan part 1 M12), or of `--finish`, from the position `--after` on.
 */
export async function taskShow(id: string, options: { round?: string; finishChanges?: boolean; after?: string; finish?: string } = {}): Promise<void> {
  const { round, finishChanges, after, finish } = options;
  const found = problems();
  if (round !== undefined && !/^[1-9][0-9]*$/.test(round)) found.add(invalid(`--round must be a whole number of at least 1: a round the task has.`));
  if (round !== undefined && finishChanges) found.add(invalid('--finish-changes answers the changes of a finish alone: send it without --round.'));
  if (after !== undefined && !/^[0-9]+$/.test(after)) found.add(invalid('--after must be a whole number: the position the page before ended at.'));
  for (const [flag, value] of [['--after', after], ['--finish', finish]]) if (value !== undefined && !finishChanges) found.add(invalid(`${flag} says which changes of a finish to read: send --finish-changes with it.`));
  found.throwIfAny();
  const query = new URLSearchParams(Object.entries({ round, ...(finishChanges ? { finishChanges: 'true', after, finish } : {}) }).filter((entry): entry is [string, string] => entry[1] !== undefined)).toString();
  const { client } = requireAuthClient();
  const { data } = await client.get(`${taskPath(id)}${query ? `?${query}` : ''}`);
  outputSuccess(data.data, finishChanges ? formatFinishChanges : formatTask);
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
  const found = problems();
  const body: Record<string, unknown> = { title, ...filing(options) };
  textInto(found, options.body, options.bodyFile, { inline: '--body', file: '--body-file' }, (text) => { if (text) body.body = text; });
  // `me`, account ids, aliases and every `agent:` form pass through; the server resolves them.
  if (options.assignee) body.assignee = options.assignee;
  if (options.reviewer) body.reviewer = options.reviewer;
  if (options.playbook !== undefined) body.playbook = found.run(() => playbookFlag(options.playbook!));
  const labels = labelFlags(options.label);
  if (labels.length) body.labels = labels;
  const links = found.run(() => parseLinkFlags(options.link));
  if (links?.length) body.links = links;
  // Task scheduling plan M8: each as given; the server reads the time and refuses both together.
  if (options.scheduledFor !== undefined) body.scheduledFor = options.scheduledFor;
  if (options.delay !== undefined) body.delay = options.delay;
  if (options.waitsFor?.length) body.waitsFor = options.waitsFor;
  if (options.fromEntry?.length) body.fromEntries = options.fromEntry;
  if (options.payload !== undefined) {
    try {
      body.payload = JSON.parse(options.payload);
    } catch {
      found.add(new CliError('INVALID_JSON', '--payload is not valid JSON.'));
    }
  }
  found.throwIfAny();
  const { client } = requireAuthClient();
  const { data } = await client.post(taskPath(), body);
  outputSuccess(data.data, formatTask);
}

export { parseRevision } from '../input.js';
export { parseLinkFlags } from '../link-flags.js';

/** The move `--position`, `--before` or `--after` names, at most one, as the server's `position`. */
function queuePosition(options: TaskUpdateOptions): string | { before: string } | { after: string } | undefined {
  const given = (['position', 'before', 'after'] as const).filter((flag) => options[flag] !== undefined);
  if (given.length > 1) throw invalid(`Give one of --position, --before and --after, not ${given.map((flag) => `--${flag}`).join(' and ')}: a task moves to one place.`);
  if (options.position !== undefined) {
    if (options.position !== 'top' && options.position !== 'bottom') throw invalid(`--position takes top or bottom; use --before or --after <id> to place it beside a task.`);
    return options.position;
  }
  if (options.before !== undefined) return { before: options.before };
  if (options.after !== undefined) return { after: options.after };
  return undefined;
}

export async function taskUpdate(id: string, options: TaskUpdateOptions): Promise<void> {
  const found = problems();
  const position = found.run(() => queuePosition(options));
  const body: Record<string, unknown> = {};
  if (options.expectedRevision !== undefined) body.expectedRevision = found.run(() => parseRevision(options.expectedRevision!));
  textInto(found, options.body, options.bodyFile, { inline: '--body', file: '--body-file' }, (text) => { body.body = text; });
  if (options.title !== undefined) body.title = options.title;
  if (options.assignee !== undefined) body.assignee = options.assignee;
  if (options.reviewer !== undefined) body.reviewer = options.reviewer;
  if (options.playbook !== undefined) body.playbook = options.playbook === false ? null : found.run(() => playbookFlag(options.playbook as string));
  const addLabels = labelFlags(options.addLabel);
  if (addLabels.length) body.addLabels = addLabels;
  const removeLabels = labelFlags(options.removeLabel);
  if (removeLabels.length) body.removeLabels = removeLabels;
  const addLinks = found.run(() => parseLinkFlags(options.link));
  if (addLinks?.length) body.addLinks = addLinks;
  const removeLinks = found.run(() => parseLinkFlags(options.removeLink, '--remove-link', false));
  if (removeLinks?.length) body.removeLinks = removeLinks;
  if (position !== undefined) body.position = position;
  // Task scheduling plan M8: a time needs no revision; `--no-scheduled-for` clears it (To do now).
  if (options.scheduledFor !== undefined) body.scheduledFor = options.scheduledFor === false ? null : options.scheduledFor;
  if (options.delay !== undefined) body.delay = options.delay;
  if (options.waitsFor !== undefined) body.waitsFor = options.waitsFor || [];
  found.throwIfAny();
  const { client } = requireAuthClient();
  const { data } = await client.patch(taskPath(id), body);
  outputSuccess(data.data, formatTask);
}

/**
 * `--attempt` (attempts and drafts plan M2): the reference the start of this task printed. Without it the request layer
 * sends `TOKENRIP_ATTEMPT` to the task that one names (`resolveAttempt`, client.ts).
 */
export interface TaskAttemptOption {
  attempt?: string;
}

/**
 * How long a submission, a question, a completion or a report of failure waits for its answer: one made by a launch of the
 * Tokenrip app is held while the app saves the launch's files, 30 seconds by default (`HAND_IN_SAVE_WAIT_MS`), which is as long
 * as every other command waits. The edge in front of the API gives up at 60 (nginx).
 */
const HAND_IN = { timeout: 60_000 };
const attemptOf = ({ attempt }: TaskAttemptOption): TaskAttemptOption => (attempt === undefined ? {} : { attempt });

/** `--attempt-number` (plan M3): a stop or a cancel ends the open attempt by its number, for an agent with no reference to it. */
export interface TaskAttemptNumberOption extends TaskAttemptOption {
  attemptNumber?: string;
}

/** Which attempt a stop or a cancel ends: its reference or its number, never both. */
function endedAttemptOf(found: ReturnType<typeof problems>, options: TaskAttemptNumberOption): { attempt?: string; attemptNumber?: number } {
  const attemptNumber = options.attemptNumber === undefined ? undefined : found.run(() => openAttemptNumber(options.attemptNumber!, '--attempt-number'));
  if (options.attempt !== undefined && options.attemptNumber !== undefined) {
    found.add(invalid('Give --attempt or --attempt-number, not both: the reference of your own attempt, or the number of the one that is open.'));
  }
  return { ...attemptOf(options), ...(attemptNumber !== undefined ? { attemptNumber } : {}) };
}

export interface TaskStartOptions extends TaskAttemptOption {
  leaseHours?: string;
  /** The number of the open attempt this start ends: another agent's of the account, or its own when the reference is lost. */
  replaces?: string;
}

/**
 * Start a free task by its id, or move your own attempt's lease forward with its reference. Your next task is {@link taskNext}.
 * A start that opens an attempt prints its reference, once; nothing stores it.
 */
export async function taskStart(id: string, options: TaskStartOptions): Promise<void> {
  const found = problems();
  const leaseHours = options.leaseHours === undefined ? undefined : found.run(() => parseDecimal(options.leaseHours!, '--lease-hours'));
  const replaces = options.replaces === undefined ? undefined : found.run(() => openAttemptNumber(options.replaces!, '--replaces'));
  found.throwIfAny();
  const { client } = requireAuthClient();
  const body = { ...(leaseHours !== undefined ? { leaseHours } : {}), ...attemptOf(options), ...(replaces !== undefined ? { replaces } : {}) };
  const { data } = await client.post(taskPath(id, 'start'), body);
  outputSuccess(data.data, formatTaskStart);
}

/** The number of the attempt open on the task, as `flag` names it. */
function openAttemptNumber(value: string, flag: string): number {
  const number = /^[1-9][0-9]*$/.test(value) ? Number(value) : NaN;
  if (!Number.isSafeInteger(number)) throw invalid(`${flag} must be a whole number of at least 1: the number of the attempt that is open, which rip task show and a refusal name (Held by: …, attempt <n>).`);
  return number;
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
    ...(options.leaseHours !== undefined ? { leaseHours: parseDecimal(options.leaseHours, '--lease-hours') } : {}),
  };
  const { data } = await client.post('/v0/tasks/start', body);
  outputSuccess(data.data, formatTaskStarted);
}

export interface TaskStopOptions extends TaskAttemptNumberOption {
  /** Who the task is for next, named as on `task add`, or `false` (`--no-assignee`) for anyone. */
  assignee?: string | false;
  /** A comment posted to the task's thread with the stop. */
  comment?: string;
  /** `--comment-file`: the comment from a file, verbatim (`-`: stdin). */
  commentFile?: string;
  /** `--keep-stopped`: no agent works on it until a person continues it. */
  keepStopped?: boolean;
  /** `--waits-for`, repeatable: put it down until these are done (tasks that wait plan M8). */
  waitsFor?: string[];
}

/**
 * Put a task you hold back in To do, or withdraw your own submission In review (its round closes
 * withdrawn). `--assignee` says who it is for next (`--no-assignee`: anyone) and `--comment` posts
 * to its thread in the same write; without them the task stays for whoever it was for. With
 * `--keep-stopped` it stays stopped until a person continues it, so it goes to nobody meanwhile. With
 * `--waits-for` it is Waiting until those tasks are done, then To do with their results.
 */
export async function taskStop(id: string, options: TaskStopOptions = {}): Promise<void> {
  const found = problems();
  const body: Record<string, unknown> = { ...endedAttemptOf(found, options) };
  if (options.keepStopped && options.assignee !== undefined) {
    found.add(invalid('Give --keep-stopped without --assignee and --no-assignee: a task that stays stopped goes to nobody until a person continues it.'));
  }
  if (options.keepStopped && options.waitsFor?.length) {
    found.add(invalid('Give --keep-stopped or --waits-for, not both: a task that stays stopped waits for a person, one that waits for tasks goes on by itself once they are done.'));
  }
  if (options.keepStopped) body.keepStopped = true;
  if (options.waitsFor?.length) body.waitsFor = options.waitsFor;
  if (options.assignee !== undefined) body.assignee = options.assignee === false ? null : options.assignee;
  textInto(found, options.comment, options.commentFile, { inline: '--comment', file: '--comment-file' }, (text) => { body.comment = text; });
  found.throwIfAny();
  const { client } = requireAuthClient();
  const { data } = await client.post(taskPath(id, 'stop'), body);
  outputSuccess(data.data, formatTask);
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

function resultInto(found: Problems, options: TaskResultOptions, body: Record<string, unknown>): void {
  if (options.result !== undefined && options.resultText !== undefined) {
    return found.add(new CliError('INVALID_ARGS', 'Give --result or --result-text, not both: --result-text is --result\'s older spelling.'));
  }
  textInto(found, options.result ?? options.resultText, options.resultFile, { inline: '--result', file: '--result-file' }, (text) => { body.result = text; });
}

/** `--did <id>=<text>`, repeatable: what a hand-in says was done about each follow-up open on the task (one task per launch plan M5). */
export interface TaskAnswersOption {
  did?: string[];
}

/** The answers, parted at the first `=`; the text goes as typed, an @ at its start included. Nothing typed is repeated: it may be a secret. */
function answersInto(found: Problems, options: TaskAnswersOption, body: Record<string, unknown>): void {
  if (!options.did?.length) return;
  body.followUps = found.run(() => readEach(options.did!, (item) => {
    const at = item.indexOf('=');
    const did = item.slice(at + 1);
    if (at < 1 || !did.trim()) throw invalid('--did takes <id>=<text>: the id of an open follow-up, as rip task show lists it, then what was done about it.');
    return { id: item.slice(0, at).trim(), did };
  }));
}

/**
 * Complete with what the work produced: links (`--link`) and what was done (`--result`, at most 64,000 characters). What
 * the draft holds is left as it is, unless the call names its revision or sends parts of it.
 */
export async function taskDone(id: string, options: { link?: string[]; covers?: string } & TaskResultOptions & TaskAttemptOption & HandInOptions & TaskAnswersOption): Promise<void> {
  const found = problems();
  const links = found.run(() => parseLinkFlags(options.link));
  const body: Record<string, unknown> = { ...(links?.length ? { links } : {}), ...attemptOf(options) };
  resultInto(found, options, body);
  handInOf(found, options, body);
  answersInto(found, options, body);
  if (options.covers !== undefined) body.covers = options.covers;
  found.throwIfAny();
  const { client } = requireAuthClient();
  const { data } = await client.post(taskPath(id, 'complete'), body, HAND_IN);
  outputSuccess(data.data, formatTask);
}

/** `--later-tasks` as the server takes it, in the words of an option; the server's own word is taken too. */
function laterTasksOf(said: string): 'go_on' | 'cancel' {
  const word = said.trim().toLowerCase().replace('-', '_');
  if (word === 'go_on' || word === 'cancel') return word;
  throw invalid(`--later-tasks is go-on or cancel, not "${said}"`);
}

/** Won't do: To do or Doing → Cancelled (reopenable). */
export async function taskCancel(id: string, options: { reason?: string; reasonFile?: string; expectedRevision?: string; laterTasks?: string } & TaskAttemptNumberOption): Promise<void> {
  const found = problems();
  const laterTasks = options.laterTasks === undefined ? undefined : found.run(() => laterTasksOf(options.laterTasks!));
  const expectedRevision = options.expectedRevision === undefined ? undefined : found.run(() => parseRevision(options.expectedRevision!));
  const body: Record<string, unknown> = { ...(expectedRevision !== undefined ? { expectedRevision } : {}), ...(laterTasks ? { laterTasks } : {}), ...endedAttemptOf(found, options) };
  textInto(found, options.reason, options.reasonFile, { inline: '--reason', file: '--reason-file' }, (text) => { if (text) body.reason = text; });
  found.throwIfAny();
  const { client } = requireAuthClient();
  const { data } = await client.post(taskPath(id, 'cancel'), body);
  outputSuccess(data.data, formatTask);
}

export interface TaskReopenOptions {
  /** Who it is for once reopened, named as on `task add`, or `false` (`--no-assignee`) for anyone. */
  assignee?: string | false;
  /** A comment posted to the task's thread with the reopen. */
  comment?: string;
  /** `--comment-file`: the comment from a file, verbatim (`-`: stdin). */
  commentFile?: string;
  /** The revision read: a task changed since is refused `CONFLICT`. */
  expectedRevision?: string;
  /** Keep the approval finished work stands on, with the comment as its words, at `expectedRevision` (tasks that wait plan M12). */
  keepApproval?: boolean;
  /** `--leave-alone`, repeated: finished tasks not to be asked to look at the change. */
  leaveAlone?: string[];
}

/**
 * Reopen a done or cancelled task. A failed task is a person's to retry (chains and triggers plan M16)
 * and a stopped one a person's to continue: an agent's reopen is refused `TASK_FAILED` or `TASK_STOPPED`. So is one a
 * person closed themselves (attempts and drafts plan M4): `TASK_CLOSED_BY_PERSON`.
 * `--assignee` names who it is for once reopened (`--no-assignee`: anyone); without it, whoever it was for. The answer says
 * whether the comment is a follow-up its agent has to answer (one task per launch plan M19), and what became of the tasks
 * that came after finished work: with any, the comment is required (`REOPEN_NEEDS_WORDS`).
 */
export async function taskReopen(id: string, options: TaskReopenOptions = {}): Promise<void> {
  const found = problems();
  const expectedRevision = options.expectedRevision === undefined ? undefined : found.run(() => parseRevision(options.expectedRevision!));
  const body: Record<string, unknown> = { ...(expectedRevision !== undefined ? { expectedRevision } : {}) };
  if (options.assignee !== undefined) body.assignee = options.assignee === false ? null : options.assignee;
  textInto(found, options.comment, options.commentFile, { inline: '--comment', file: '--comment-file' }, (text) => { body.comment = text; });
  if (options.keepApproval) body.keepApproval = true;
  if (options.leaveAlone?.length) body.leaveAlone = options.leaveAlone;
  found.throwIfAny();
  const { client } = requireAuthClient();
  const { data } = await client.post(taskPath(id, 'reopen'), body);
  outputSuccess(data.data, formatTaskStep);
}

/**
 * Fail a task you hold (chains and triggers plan M16): it cannot be done as asked. The report, required
 * (`--result` or `--result-file`): what went wrong and what was tried; it becomes the task's result.
 */
export async function taskFail(id: string, options: { result?: string; resultFile?: string } & TaskAttemptOption): Promise<void> {
  const result = textFrom(options.result, options.resultFile, { inline: '--result', file: '--result-file' });
  if (result === undefined) throw invalid('A failed task needs its report: --result <text> or --result-file <path> (what went wrong and what was tried).');
  const { client } = requireAuthClient();
  const { data } = await client.post(taskPath(id, 'fail'), { result, ...attemptOf(options) }, HAND_IN);
  outputSuccess(data.data, formatTask);
}

/**
 * A new task needs `--title`; on an existing task, any task fields sent (`--title`, `--workspace-id`,
 * `--parent-id`, `--body`, `--playbook`, `--label`) are passed through for the server to compare with
 * the task (complete refusals design § 5.4: agreeing inputs succeed, disagreeing ones are refused there).
 * `noun` names the new thing and `verb` what is done on an existing task (`submission`, `submit`);
 * `verb` is `noun` unless given.
 */
function newTaskFields(id: string | undefined, options: Record<string, unknown>, noun: string, verb = noun): void {
  if (id === undefined && !options.title) {
    throw invalid(`A new ${noun} needs --title; to ${verb} on an existing task, pass its id.`);
  }
}

export interface TaskSubmitOptions extends TaskAttemptOption, HandInOptions, TaskAnswersOption {
  /** A new submission: the workspace and the parent, each when given (the server derives the rest), and the title. */
  workspaceId?: string;
  parentId?: string;
  /** `--unrelated`: a new submission filed alone, not as part of the task the agent is on (tasks that wait plan M5). */
  unrelated?: boolean;
  title?: string;
  body?: string;
  /** `--body-file`: a new submission's context from a file, verbatim (`-`: stdin). */
  bodyFile?: string;
  /** The exact text the action uses: inline, or read from a file. */
  draft?: string;
  draftFile?: string;
  /** The approve button's verb ("Post"); "Approve" without it. */
  verb?: string;
  /** `--on-yes`: what you do on the task once it is approved, which leaves it open for you (tasks that wait plan M9). */
  onYes?: string;
  /** `--next-task`, repeatable: a task filed with the submission, which waits for it (tasks that wait plan M10). */
  nextTask?: string[];
  /** `--nothing-follows`: nothing comes after a yes. */
  nothingFollows?: true;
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
}

/**
 * `--edit-artifact <id>@<version>` (repeatable): a draft artifact at its current version
 * (a number or a version id), as the API's `edits.artifacts` entry. Omit it and the approval
 * approves each draft file as it is now.
 */
export function parseEditArtifacts(raw: string[] | undefined): { artifact: string; version: number | string }[] {
  return readEach(raw ?? [], (item) => {
    const entry = parseDraftArtifacts([item])[0]!;
    if (entry.version === undefined) throw invalid(`--edit-artifact needs the current version: <id>@<version>.`);
    return { artifact: entry.artifact, version: entry.version };
  });
}

/**
 * Submit an action before it leaves the workspace (feed, review and instructions design §5.7): a new
 * task In review, or a new round on a task that is free or yours (replacing your own open round, over the draft at
 * the revision named). What is handed in is `--draft` and `--draft-artifact`, or the task's draft: as it stands
 * (`--draft-revision` alone), or with the parts given saved first. The
 * reply is In review: stop there; it waits for its reviewer's decision (on-its-own approval is
 * retired, task definitions plan M6). Once approved, the approved round's final material is the task's
 * result: it is Done, or To do for its doer when they said what they do on a yes, or the approver wrote something with it.
 */
export async function taskSubmit(id: string | undefined, options: TaskSubmitOptions): Promise<void> {
  const found = problems();
  found.run(() => newTaskFields(id, options as Record<string, unknown>, 'submission', 'submit'));
  const body: Record<string, unknown> = { ...attemptOf(options) };
  Object.assign(body, filing(options));
  if (options.title !== undefined) body.title = options.title;
  textInto(found, options.draft, options.draftFile, { inline: '--draft', file: '--draft-file' }, (text) => { body.draft = text; });
  textInto(found, options.body, options.bodyFile, { inline: '--body', file: '--body-file' }, (text) => { body.body = text; });
  textInto(found, options.comment, options.commentFile, { inline: '--comment', file: '--comment-file' }, (text) => { body.comment = text; });
  const links = found.run(() => parseLinkFlags(options.link));
  const draftArtifacts = found.run(() => parseDraftArtifacts(options.draftArtifact));
  if (draftArtifacts?.length) body.draftArtifacts = draftArtifacts;
  if (options.verb !== undefined) body.approveVerb = options.verb;
  if (options.onYes !== undefined) body.onYes = options.onYes;
  const nextTasks = found.run(() => jsonEach('--next-task', options.nextTask));
  if (nextTasks) body.nextTasks = nextTasks;
  if (options.nothingFollows) body.nothingFollows = true;
  if (options.playbook !== undefined) body.playbook = found.run(() => playbookFlag(options.playbook!));
  if (options.reviewer !== undefined) body.reviewer = options.reviewer;
  if (links?.length) body.links = links;
  handInOf(found, options, body);
  answersInto(found, options, body);
  found.throwIfAny();
  const { client } = requireAuthClient();
  const { data } = await client.post(taskPath(id, 'submit'), body, HAND_IN);
  outputSuccess(data.data, formatTask);
}

export interface TaskAskOptions extends TaskAttemptOption, HandInOptions {
  /** A new question: the workspace and the parent, each when given (the server derives the rest), and the title. */
  workspaceId?: string;
  parentId?: string;
  /** `--unrelated`: a new question filed alone, not as part of the task the agent is on (tasks that wait plan M5). */
  unrelated?: boolean;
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
  const found = problems();
  if (options.question === undefined && options.questionFile === undefined) {
    found.add(invalid('A question needs its text: --question <text>, or --question-file <path> (- for stdin).'));
  }
  found.run(() => newTaskFields(id, options as Record<string, unknown>, 'question', 'ask'));
  const body: Record<string, unknown> = { ...attemptOf(options) };
  Object.assign(body, filing(options));
  if (options.title !== undefined) body.title = options.title;
  textInto(found, options.question, options.questionFile, { inline: '--question', file: '--question-file' }, (text) => { body.question = text; });
  if (options.option?.length) body.options = options.option;
  if (options.playbook !== undefined) body.playbook = found.run(() => playbookFlag(options.playbook!));
  if (options.reviewer !== undefined) body.reviewer = options.reviewer;
  handInOf(found, options, body);
  found.throwIfAny();
  const { client } = requireAuthClient();
  const { data } = await client.post(taskPath(id, 'ask'), body, HAND_IN);
  outputSuccess(data.data, formatTask);
}

export interface TaskReportOptions extends TaskResultOptions {
  /** A new report: the workspace and the parent, each when given (the server derives the rest), and the title. */
  workspaceId?: string;
  parentId?: string;
  /** `--unrelated`: a new report filed alone, not as part of the task the agent is on (tasks that wait plan M5). */
  unrelated?: boolean;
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
  const found = problems();
  found.run(() => newTaskFields(id, options as Record<string, unknown>, 'report'));
  const links = found.run(() => parseLinkFlags(options.link));
  const body: Record<string, unknown> = {};
  Object.assign(body, filing(options));
  if (options.title !== undefined) body.title = options.title;
  resultInto(found, options, body);
  textInto(found, options.body, options.bodyFile, { inline: '--body', file: '--body-file' }, (text) => { body.body = text; });
  if (options.playbook !== undefined) body.playbook = found.run(() => playbookFlag(options.playbook!));
  const labels = labelFlags(options.label);
  if (labels.length) body.labels = labels;
  if (links?.length) body.links = links;
  found.throwIfAny();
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
  /** The revision you read, checked when sent: a task that changed since is refused `CONFLICT`. */
  expectedRevision?: string;
  /** Approve only: the task's `latestRound.covers` as read, checked when sent: the approval is refused `CONFLICT` when the draft itself changed since. */
  covers?: string;
  /** Approve only: the revision of the draft as read, checked when sent. */
  draftRevision?: string;
  /** Posted with the decision; a send back needs one (what to change); an answer's words. */
  comment?: string;
  /** `--comment-file`: the comment from a file, verbatim (`-`: stdin). */
  commentFile?: string;
  /** Approve only: a file whose text is approved instead of the draft (sent as `edits.text`). */
  editedDraftFile?: string;
  /** `--edited-draft`, the old spelling: that text itself. */
  editedDraft?: string;
  /** Approve only: `<id>@<version>`, repeatable: a draft artifact at its current version (sent as `edits.artifacts`). Omit it to approve each draft file as it is now. */
  editArtifact?: string[];
  /** Approve only: `--after`, repeatable: what the yes changes of what follows it (tasks that wait plan M10). */
  after?: string[];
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
 * Decide a review addressed to you: approve (optionally with edits), which finishes the task when nothing is left to do on
 * the yes, send it back with a comment (also a task approved and not finished, which takes the yes back), or answer the question its round asks (by a choice's number, in words, or both), which gives the task
 * back To do. A no is `rip task cancel` (plan D22).
 */
export async function taskDecide(id: string, options: TaskDecideOptions): Promise<void> {
  const chosen = DECISIONS.filter(([flag]) => options[flag]);
  // The rules below judge the decision, so without one nothing else is said.
  if (chosen.length !== 1) throw invalid('Give exactly one of --approve, --send-back and --answer. To say no, cancel the task: rip task cancel <id> [--reason <text>].');
  const decision = chosen[0]![1];
  const found = problems();
  const refuse = (message: string): void => found.add(invalid(message));
  const worded = options.comment !== undefined || options.commentFile !== undefined;
  // --option repeats on `rip task ask`; here it names one choice, so another is refused, never dropped.
  const picks = options.option === undefined ? [] : [...new Set([options.option].flat())];
  if (picks.length > 1) refuse('--option names one choice here: give it once, the number of the choice that answers the question.');
  const option = picks[0];
  if (decision !== 'answer' && option !== undefined) refuse('--option goes with --answer: the number of the choice that answers the question.');
  if (decision === 'answer' && option === undefined && !worded) {
    refuse('An answer needs --option <n> (one of the question\'s choices, by its number), --comment (the answer in words), or both.');
  }
  if (option !== undefined && !(OPTION_NUMBER.test(option) && Number.isSafeInteger(Number(option)))) {
    refuse('--option must be a whole number of at least 1: a choice\'s number, as rip task show <id> lists them.');
  }
  if (decision !== 'approve' && options.covers !== undefined) refuse('--covers goes with --approve: it says what you saw a yes would cover.');
  if (decision !== 'approve' && options.draftRevision !== undefined) refuse('--draft-revision goes with --approve: it says which draft the yes is given to.');
  if (decision !== 'approve' && (options.editedDraftFile ?? options.editedDraft) !== undefined) refuse('An edited draft goes with --approve: it is the text then approved.');
  if (decision !== 'approve' && options.editArtifact?.length) refuse('--edit-artifact goes with --approve: it names the version of a draft artifact then approved.');
  if (decision === 'send_back' && !worded) refuse('A send back needs --comment (or --comment-file): what to change before the next round.');
  if (decision !== 'approve' && options.after?.length) refuse('--after goes with --approve: what the yes changes of what follows it.');
  const after = found.run(() => jsonEach('--after', options.after));
  const expectedRevision = options.expectedRevision === undefined ? undefined : found.run(() => parseRevision(options.expectedRevision!));
  const draftRevision = options.draftRevision === undefined ? undefined : found.run(() => parseRevision(options.draftRevision!, "the draft's revision, rip task show <id>", '--draft-revision'));
  const editedArtifacts = found.run(() => parseEditArtifacts(options.editArtifact)) ?? [];
  const body: Record<string, unknown> = { ...(expectedRevision !== undefined ? { expectedRevision } : {}), decision };
  const edits: Record<string, unknown> = { ...(editedArtifacts.length ? { artifacts: editedArtifacts } : {}) };
  textInto(found, options.comment, options.commentFile, { inline: '--comment', file: '--comment-file' }, (text) => { body.comment = text; });
  textInto(found, options.editedDraft, options.editedDraftFile, { inline: '--edited-draft', file: '--edited-draft-file' }, (text) => { edits.text = text; });
  found.throwIfAny();
  if (option !== undefined) body.option = Number(option);
  if (options.covers !== undefined) body.covers = options.covers;
  if (draftRevision !== undefined) body.draftRevision = draftRevision;
  if (after) body.after = after;
  if (options.correction !== undefined) body.correction = options.correction;
  if (Object.keys(edits).length) body.edits = edits;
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
