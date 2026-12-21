import { isFileName } from './file-name.js';

export interface ValidationDetail {
  path?: Array<string | number>;
  message?: string;
}
export interface DomainErrorDetails {
  /** The input a refusal names, on any code (a field-shaped name only). */
  field?: string;
  currentVersionId?: string;
  currentRevision?: number;
  currentWorkspaceRevision?: number;
  /** `CONFLICT` on a row write: the table's revision now. */
  currentTableRevision?: number;
  /**
   * `INVALID_SKILL`: which skill rule refused (closed set, mirrors the server).
   * `CONFLICT`: `not_current` when a named draft version is not the file's current one.
   * `WAKE_MAIL_UNAVAILABLE`: why Tokenrip cannot send wake mail (`mail-frozen`, `no-mailer`, `cannot-send-as`, `no-wake-address`).
   */
  reason?: string;
  /** `INVALID_FIELD` on `scheduledFor` with `reason: 'past'`: the server's clock, which the time was not after. */
  now?: string | { id: string; name: string };
  /**
   * `INVALID_FIELD` for a decision the open round does not take (agent requests to a person plan M6): what the
   * round asks of its reviewer, `approval` (approve or send back a draft) or `answer` (a question).
   */
  asks?: TaskRoundKind;
  /** The same refusal naming `option`: the question's choices in order, each with its 1-based position ([] when it offers none). */
  options?: TaskRoundOptionDetails[];
  /** `CONFLICT` `not_current`: the draft file's id. */
  artifact?: string;
  /** `CONFLICT` `not_current`: that file's current version. A malformed one is dropped whole. */
  current?: { id: string; number: number };
  /** `DELETED` / `WORKSPACE_DELETED`: the item in the trash (or, via a folder, what put it there). */
  type?: string;
  id?: string;
  deletedAt?: string;
  purgeAt?: string;
  via?: { type: string; id: string };
  /** Only for callers who may restore it: `rip trash restore <id>`. */
  restorable?: true;
  deletedBy?: { id: string; alias: string | null } | null;
  /** Also only for a restorer, of a workspace file or folder: `--expected-workspace-revision` for `rip trash restore`. */
  workspaceId?: string;
  workspaceRevision?: number;
  /** `TASK_TAKEN`: who holds the task, as the server projects it (never a key id). */
  holder?: TaskHolderDetails;
  /** `REVIEW_NOT_YOURS` / `INVALID_REVIEWER`: whom the review is addressed to; null: any person who can edit tasks. */
  reviewer?: TaskPrincipalDetails | null;
  /** `TASK_NOT_IN_REVIEW`: where the task is now. */
  status?: string;
  /**
   * `VERSION_IN_USE`: the id of the task whose review round keeps the version (with `round`).
   * A refused task move ({@link TASK_ANSWER_CODES}): the task's answer, who it waits on and what the
   * caller can do now.
   */
  task?: string | null | TaskAnswerDetails;
  round?: number | null;
  /**
   * `OUTPUT_EXISTS`: the output not failed that holds the key (its id, kind, status, target, ref, the
   * agent that recorded it, and when); null only when another write took the key at the same moment.
   */
  output?: OutputDetails | null;
  /** `TASK_NOT_IN_REVIEW`: the task's latest review round and how it ended; null: never submitted. */
  latestRound?: TaskRoundDetails | null;
  /** `TRIGGER_EXISTS` (chains and triggers plan M9): the trigger that holds the when, and whether it is on. */
  trigger?: { id: string; on: boolean };
  /**
   * `CORRECTIONS_FULL` (corrections and outcomes plan M1): with `playbook`, the one that is full, how many it holds
   * in force (`limit` the most it may) and its page, where a person includes them in new instructions or retires them. All four or none.
   */
  inForce?: number;
  page?: string;
  /** `OUTCOMES_FULL` (plan M6): how many outcomes the output holds (`limit` the most it may). Both or neither. */
  count?: number;
  /** `CORRECTION_NOT_IN_FORCE` (plan M4): the corrections a fold named that are not in force on the playbook, as sent. */
  corrections?: string[];
  /**
   * `WORKSPACE_LIMIT_REACHED`: the owner held to its plan, the plan, and how many it allows and has.
   * `STORAGE_LIMIT_REACHED`, `ACTIONS_LIMIT_REACHED`: the plan too.
   */
  owner?: { kind: 'personal' | 'team'; id: string; name: string | null };
  plan?: string;
  /**
   * A number on `WORKSPACE_LIMIT_REACHED`, `TOO_MANY_ROWS`, `ROWS_TOO_LARGE` and a CSV import's bounds (`INVALID_CSV`); on `RATE_LIMITED`,
   * which limit refused.
   */
  limit?: number | CapacityLimit;
  used?: number;
  /** `TOO_MANY_ROWS` / `ROWS_TOO_LARGE`: the rows, or bytes of row values, the call sent. */
  actual?: number;
  /**
   * On a refused row or cell (`CELL_REFUSAL_CODES`): the row's place in the call, counted from 0 as `path` counts it
   * (`rows[3]` is row 3). On `INVALID_CSV` with `reason: row_too_large`: the 1-based data row over the bound.
   */
  row?: number;
  /**
   * `STORAGE_LIMIT_REACHED`: the payer's bytes used, its plan's limit, what the write would have
   * added, and the plan. All four or none (a workspace's guest gets none).
   */
  usedBytes?: number;
  limitBytes?: number;
  addedBytes?: number;
  /**
   * `ACTIONS_LIMIT_REACHED`: the payer's actions this month before the refused write, its limit, the
   * plan and when the allowance resets. All four or none (a workspace's guest gets none).
   */
  usedActions?: number;
  limitActions?: number;
  resetsAt?: string;
  /** Any refusal naming `field`: the place below it the rule broke (`schema[3].name`, `rows[3].data.sku`). */
  path?: string;
  /**
   * A row-query refusal: the columns valid for `field` (`sortBy` or `filters`), and whether the list was cut.
   * On `INVALID_FILTER`, an enum column's declared values (a range filter sent another).
   */
  available?: string[];
  availableTruncated?: true;
  /** The name of the column a refused cell or filter is about. On a CSV header's `INVALID_SCHEMA`: its 1-based column, and `rule`, which rule it broke. */
  column?: number | string;
  rule?: string;
  /**
   * A refusal naming a playbook (playbooks plan P4): the one it is about, by id and name. `PLAYBOOK_NAME_TAKEN`:
   * the one holding the name, whether it is archived and its workspace. `PLAYBOOK_ARCHIVED`: the archived one.
   * `REVIEW_REQUIRED` and a `reviewed_playbook` refusal: the reviewed playbook. `CORRECTIONS_FULL`: the full one.
   */
  playbook?: PlaybookRefDetails;
  /** `PLAYBOOK_NOT_FOUND` in one workspace: that workspace. */
  workspace?: PlaybookWorkspaceDetails;
  /** `PLAYBOOK_NOT_FOUND` / `AMBIGUOUS_REFERENCE` on a playbook: more match than `candidates` lists. */
  more?: boolean;
  /** The same: the list read that shows the rest (`rip playbook list` with these filters); null when there is none. */
  list?: PlaybookListRecoveryDetails | null;
  /** `INVALID_FIELD` `workspaces_differ`: the other input, in another workspace. */
  other?: string;
  /** `CONFLICT` `reference_changed`: the playbook the reference named when the call began (`now` names the one it names now). */
  resolved?: { id: string; name: string };
  /** `NOT_FOUND`: which kind of reference named nothing the caller can read. */
  resource?: string;
  /** `RATE_LIMITED`: what `limit` allows. */
  max?: number;
  /** `MAINTENANCE`: when the pause is planned to end. */
  until?: string;
  /** `MAINTENANCE`, `RATE_LIMITED`, `SERVER_BUSY`: the server's `Retry-After` in seconds. */
  retryAfterSeconds?: number;
  /**
   * `AMBIGUOUS_REFERENCE` on a workspace slug: each workspace it names, to be named by its id; on a
   * prefix of a task's or a file's id: each it starts, by id and title.
   * `INVALID_ASSIGNEE` / `INVALID_REVIEWER`: who the caller could name instead.
   */
  candidates?: Array<WorkspaceCandidateDetails | ItemCandidateDetails> | PrincipalCandidateDetails[] | PlaybookCandidateDetails[];
  /** `WORKSPACE_REQUIRED`: more workspaces than `candidates` lists (`rip workspace list` lists them all). */
  candidatesTruncated?: true;
  /**
   * `KEY_ACCESS_LIMITED`: `workspaceId` when the refusal names one (the door omits it). `level` is
   * the grant, or null when that workspace is outside the key (or the door named none). `operation`
   * is what was refused. `guide`: the file's id, when the write was refused because that file is the
   * workspace's guide (`operation` is then `manageContext`). `GUEST_FORBIDDEN`: `workspaceId`, the
   * run right refused (`operation`), and `guide` when the write would have changed the guide.
   */
  level?: 'read' | 'write' | null;
  operation?: string;
  guide?: string;
  /**
   * `ENTRY_NOT_FOUND`: the ids that name no entry of the list. `INVALID_FROM_ENTRIES`: those that name
   * no entry of a list in the task's workspace (lists plan M6, M7).
   */
  entryIds?: string[];
  /** `ENTRIES_NOT_OPEN`: each entry a task create named that is not open, with its removal (lists plan M7). */
  entries?: EntryRemovalDetails[];
  /** `ENTRY_REMOVED`: who removed the entry, when, and the task it became, when it became one (lists plan M6). */
  removedBy?: TaskPrincipalDetails;
  removedAt?: string;
  taskId?: string;
  /**
   * `LIST_EXISTS`: a list in the trash holds the name, until `purgeAt` (lists plan M6). `THREAD_EXISTS`:
   * the thread holding it (`id`) is in the trash (named threads and mentions plan M12).
   */
  inTrash?: true;
  /** `THREAD_NOT_FOUND` on `thread`: the names of the workspace's named threads, the newest first (none: it has none). */
  threads?: string[];
  /** `THREAD_NOT_NAMED`: the thread named is the workspace thread, or a task's (with `taskId`). */
  belongsTo?: 'workspace' | 'task';
  /** `NAME_TAKEN`: the name of the file holding it (its id is `id`; file names plan M5). */
  name?: string;
}
/** A playbook a refusal names (the server's `{ id, name }`, with `archived` and `workspace` where it sends them), copied field by field. */
export interface PlaybookRefDetails {
  id: string;
  name: string;
  archived?: boolean;
  workspace?: PlaybookWorkspaceDetails;
}
/** A workspace as a playbook refusal names it. */
export interface PlaybookWorkspaceDetails {
  id: string;
  slug: string;
  name: string;
}
/** One playbook a miss or an ambiguity offers (the server's `PlaybookChoice`): the field it answers, its id, name, workspace, archive and shorthand. */
export interface PlaybookCandidateDetails {
  field: string;
  id: string;
  name: string;
  workspace: PlaybookWorkspaceDetails;
  archived: boolean;
  shorthand: string | null;
}
/** The list read that shows the rest of a miss's or an ambiguity's playbooks (the server's `PlaybookListRecovery`). */
export interface PlaybookListRecoveryDetails {
  workspaceId: string;
  q: string | null;
  archived: 'live' | 'archived' | 'any';
}
/** An entry that is not open, as `ENTRIES_NOT_OPEN` names it (the server's `entryRemoval` with the entry's id). */
export interface EntryRemovalDetails {
  id: string;
  removedBy: TaskPrincipalDetails;
  removedAt: string;
  taskId?: string;
}
/** The server's `CapacityLimit` (apps/backend/src/api/ratelimit/capacity-limits.ts). */
export type CapacityLimit = 'requests' | 'concurrent' | 'streams';
const CAPACITY_LIMITS: ReadonlySet<unknown> = new Set<CapacityLimit>(['requests', 'concurrent', 'streams']);
/**
 * One workspace an ambiguous slug names (`WorkspaceService.resolveReference`), or one a
 * `WORKSPACE_REQUIRED` lists (`workspaceRequired`, with no `home`), copied field by field.
 */
export interface WorkspaceCandidateDetails {
  id: string;
  slug: string;
  name: string;
  home?: 'personal' | { team: string };
}
/** One task or file an ambiguous id prefix starts (the server's `ambiguousPrefix`), copied field by field. */
export interface ItemCandidateDetails {
  id: string;
  title: string | null;
  /** A links read's ambiguous name: each candidate's kind and folder slug (null: unfiled), which its repair needs. */
  kind?: 'file' | 'table' | 'playbook';
  folder?: string | null;
}
/**
 * One principal a refusal offers (agent call friction plan M8, the server's `PrincipalCandidate`): an
 * agent here by handle and name (named threads plan P9), the caller's own key not recorded yet as
 * `me`, or a person by id and alias.
 */
export type PrincipalCandidateDetails =
  | { handle: string; name?: string }
  | { me: true; name: string }
  | { id: string; alias: string | null };
/**
 * The server's `PRINCIPAL_REFUSAL_REASONS` (apps/backend/src/api/service/task-principal.ts). `tokenrip`:
 * the input named Tokenrip itself, which stands only as the doer of a playbook whose routine is set
 * (file assessments and cleanup plan M2); its message says what to name instead.
 */
const PRINCIPAL_REFUSAL_REASONS: ReadonlySet<unknown> = new Set(['unknown', 'ambiguous', 'revoked', 'cannot_edit_tasks', 'tokenrip']);
/** The server's `REVIEW_REFUSAL_REASONS` (apps/backend/src/db/models/task-vocabulary.ts): a playbook's review rule. */
const REVIEW_REFUSAL_REASONS: ReadonlySet<unknown> = new Set(['reviewed_playbook', 'person_only']);
/** The server's `TextRefusal` (apps/backend/src/api/service/playbook-reference.ts): why text cannot be a playbook's name, description or reference. */
const PLAYBOOK_TEXT_REASONS: ReadonlySet<unknown> = new Set(['empty', 'too_long', 'line_break', 'unstorable', 'control_character', 'unreachable_name']);

/** The server's task principal projection (feed, review and instructions plan D3), copied field by field. */
export interface TaskPrincipalDetails {
  account: { id: string; alias: string | null; former?: true };
  agent: { id: string | null; name: string | null; harness: string | null } | null;
  mine: boolean;
  isCaller: boolean;
  /** Only as the server sends it, true: Tokenrip itself (file assessments and cleanup plan M2). */
  tokenrip?: true;
}
/**
 * The server's `TASK_MOVES` (apps/backend/src/db/models/task-vocabulary.ts), in its order. This and the
 * other task sets copied below are held equal to the server's by `tests/unit/task-vocabulary-parity.test.ts`.
 */
export const TASK_MOVES = ['start', 'stop', 'complete', 'fail', 'cancel', 'reopen', 'submit', 'ask', 'decide', 'report'] as const;
export type TaskMove = (typeof TASK_MOVES)[number];
/** The server's `TASK_WAITS_ON_WHO`, `TASK_WAITS_ON_TO` and `TASK_MOVE_REFUSALS` (the same file). */
export const TASK_WAITS_ON_WHO = ['assignee', 'reviewer', 'holder', 'anyone', 'schedule'] as const;
export const TASK_WAITS_ON_TO = ['do', 'decide', 'answer', 'finish', 'retry', 'arrive'] as const;
export const TASK_MOVE_REFUSALS: ReadonlySet<unknown> = new Set([
  'WORKSPACE_FORBIDDEN', 'LINK_SESSION_FORBIDDEN', 'TASK_IN_REVIEW', 'TASK_TAKEN', 'TASK_NOT_STARTED', 'TASK_ALREADY_DONE',
  'TASK_CLOSED', 'TASK_NOT_CLOSED', 'TASK_NOT_IN_REVIEW', 'REVIEW_NOT_YOURS', 'TASK_NOT_DONE', 'REVIEW_REQUIRED', 'TASK_FAILED', 'TASK_SCHEDULED',
]);
/** The codes whose refusal carries the task's answer as `task` (the server's `answerCodes`, apps/backend/src/execution/failure.ts). */
const TASK_ANSWER_CODES: ReadonlySet<string> = new Set([
  'TASK_TAKEN', 'TASK_IN_REVIEW', 'TASK_NOT_IN_REVIEW', 'REVIEW_NOT_YOURS', 'TASK_NOT_STARTED', 'TASK_CLOSED', 'TASK_ALREADY_DONE',
  'TASK_NOT_CLOSED', 'TASK_NOT_DONE', 'REVIEW_REQUIRED', 'TASK_FAILED', 'TASK_SCHEDULED',
]);
/** Whose turn a task is, as the server's `waitsOn` says it (task turns design § 5.1). */
export interface TaskWaitsOnDetails {
  who: (typeof TASK_WAITS_ON_WHO)[number];
  to: (typeof TASK_WAITS_ON_TO)[number];
  you: boolean;
  /** Only when the task waits on the caller and its sign-in cannot make the expected move: that refusal's code. */
  blocked?: string;
}
/**
 * The task's answer on a refused move (the server's `TaskAnswer`, task turns plan D6), each field
 * kept only when the server sent it well formed: an older server sends none, and `task` is absent.
 */
export interface TaskAnswerDetails {
  id?: string;
  status?: string;
  /** While the task is Scheduled: when it becomes To do (task scheduling plan M8); null on any other status. */
  scheduledFor?: string | null;
  waitsOn?: TaskWaitsOnDetails | null;
  moves?: TaskMove[];
  holder?: TaskHolderDetails | null;
  assignee?: TaskPrincipalDetails | null;
  reviewer?: TaskPrincipalDetails | null;
}
/** The server's `TASK_ROUND_VERDICTS` (apps/backend/src/db/models/task-vocabulary.ts). */
export const TASK_ROUND_VERDICTS = ['approved', 'sent_back', 'cancelled', 'withdrawn', 'replaced', 'answered'] as const;
export type TaskRoundVerdict = (typeof TASK_ROUND_VERDICTS)[number];
/** The server's `TASK_ROUND_KINDS`: what a round asks of its reviewer. */
export const TASK_ROUND_KINDS = ['approval', 'answer'] as const;
export type TaskRoundKind = (typeof TASK_ROUND_KINDS)[number];
/** One choice of a question, as the server's `RoundOptionView`: its 1-based place in the asker's order, and its label. */
export interface TaskRoundOptionDetails {
  position: number;
  label: string;
}
/** The server's `TASK_ROUND_OPTIONS_MAX` and `TASK_ROUND_OPTION_MAX`: the most choices a question offers, and a label's most characters. */
export const TASK_ROUND_OPTIONS_MAX = 6;
export const TASK_ROUND_OPTION_MAX = 80;
/** The server's `TASK_ROUND_MISMATCHES` (apps/backend/src/db/models/task-vocabulary.ts): a decision the open round does not take. */
export const ROUND_REFUSAL_REASONS: ReadonlySet<unknown> = new Set(['round_asks_answer', 'round_asks_approval', 'no_options', 'option_not_listed']);
/** The server's `TASK_ROUNDS_MAX`: the most rounds a task holds. */
export const TASK_ROUNDS_MAX = 50;
/** A task's latest round as the server's summary carries it (task rounds plan M5): its number and verdict (null: open). */
export interface TaskRoundDetails {
  number: number;
  verdict: TaskRoundVerdict | null;
}
/** An `OUTPUT_EXISTS` holder (leverage plan M5), copied field by field. */
export interface OutputDetails {
  id: string;
  kind: string;
  status: string;
  target?: string | null;
  ref?: string | null;
  agent?: TaskPrincipalDetails | null;
  createdAt?: string;
  sentAt?: string | null;
}
/** The server's task `holder` projection (workspace tasks plan D5), copied field by field. */
export interface TaskHolderDetails {
  account: { id: string; alias: string | null; former?: true };
  agent: { name: string } | null;
  surface: string | null;
  inBrowser: boolean;
  since: string;
  leaseExpiresAt: string | null;
  mine: boolean;
  heldByCaller: boolean;
  /** Only as the server sends it, true: Tokenrip itself holds it (file assessments and cleanup plan M4). */
  tokenrip?: true;
}
/** Observations made by the local client, never copied from an API response. */
export interface TransportErrorDetails {
  elapsedMs?: number;
  timeoutMs?: number;
  transportCode?: string;
  responseReceived?: boolean;
  httpStatus?: number;
}
export type CliErrorDetails = (DomainErrorDetails & TransportErrorDetails) | ValidationDetail[];

const TRANSPORT_CODES: ReadonlySet<string> = new Set([
  'ECONNABORTED', 'ETIMEDOUT', 'ERR_PROXY_TUNNEL', 'ERR_CANCELED', 'ERR_NETWORK',
  'ECONNREFUSED', 'ECONNRESET', 'ENOTFOUND', 'EAI_AGAIN', 'EPIPE', 'EHOSTUNREACH', 'ENETUNREACH',
  'ERR_BAD_REQUEST', 'ERR_BAD_RESPONSE', 'ERR_INVALID_URL', 'ERR_INVALID_ARG_TYPE',
  'ERR_FR_TOO_MANY_REDIRECTS', 'DEPTH_ZERO_SELF_SIGNED_CERT', 'SELF_SIGNED_CERT_IN_CHAIN',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
  'CERT_HAS_EXPIRED', 'ERR_TLS_CERT_ALTNAME_INVALID',
]);

/** A distinct construction channel prevents remote bodies from claiming local facts. */
export function safeTransportErrorDetails(value: unknown): TransportErrorDetails | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const body = value as Record<string, unknown>;
  const details: TransportErrorDetails = {};
  for (const field of ['elapsedMs', 'timeoutMs'] as const) {
    const ms = body[field];
    if (typeof ms === 'number' && Number.isFinite(ms) && ms >= 0) details[field] = ms;
  }
  if (typeof body.transportCode === 'string' && TRANSPORT_CODES.has(body.transportCode)) details.transportCode = body.transportCode;
  if (typeof body.responseReceived === 'boolean') details.responseReceived = body.responseReceived;
  if (details.responseReceived === true && typeof body.httpStatus === 'number' && Number.isInteger(body.httpStatus)
    && body.httpStatus >= 100 && body.httpStatus <= 599) details.httpStatus = body.httpStatus;
  return Object.keys(details).length ? details : undefined;
}

/** The server's `SKILL_INVALID_REASONS` (apps/backend/src/db/models/Skill.ts). */
const SKILL_INVALID_REASONS: ReadonlySet<string> = new Set([
  'missing_entry', 'frontmatter', 'name_mismatch', 'description', 'name', 'path',
  'duplicate_path', 'encoding', 'file_count', 'total_size', 'unknown_removal',
]);

/**
 * The refusals that say what is valid at the input they refuse (agent refusals plan M8): the contract's
 * `INVALID_FIELD`, the row-query codes and the CSV codes. Only these carry `available`, `column`,
 * `rule` and the CSV `reason`. `field` and `path` cross on any code ({@link namedFieldDetails}).
 * `INVALID_FILTER` carries `available` only for a range filter on an enum column: the column's
 * declared values, not column names.
 */
export const INPUT_REFUSAL_CODES: ReadonlySet<string> = new Set([
  'INVALID_FIELD', 'INVALID_SORT_COLUMN', 'INVALID_FILTER_COLUMN', 'INVALID_FILTER', 'INVALID_SCHEMA', 'INVALID_CSV',
]);
/** The server's refusals of a task's time (`resolveSchedule`, apps/backend/src/api/service/task-schedule.ts). */
const SCHEDULE_REFUSAL_REASONS: ReadonlySet<unknown> = new Set(['past', 'no_time_zone']);
/** Why Tokenrip cannot send wake mail, on `WAKE_MAIL_UNAVAILABLE` (the server's `MAIL_HOLD_REASONS`, apps/backend/src/api/service/mailbox-wake.service.ts). */
const WAKE_MAIL_UNAVAILABLE_REASONS: ReadonlySet<unknown> = new Set(['mail-frozen', 'no-mailer', 'cannot-send-as', 'no-wake-address']);
/** The server's CSV header rules (`csvColumnRefusal`, apps/backend/src/api/service/csv-parser.ts). */
const CSV_COLUMN_RULES: ReadonlySet<string> = new Set(['column_name', 'duplicate_column']);
/** The server's `INVALID_CSV` reasons (apps/backend/src/api/service/csv-parser.ts). */
const CSV_REASONS: ReadonlySet<string> = new Set(['unbalanced_quote', 'too_many_cells', 'too_many_rows', 'row_too_large']);
/** The server's `NOT_FOUND_RESOURCES` (apps/backend/src/execution/failure.ts). */
const NOT_FOUND_RESOURCES: ReadonlySet<string> = new Set([
  'artifact', 'folder', 'workspace', 'task', 'version', 'row', 'team', 'account', 'connection', 'message', 'output', 'playbook',
  'trigger', 'correction', 'list', 'entry', 'thread',
]);
/** The server's `ROW_QUERY_AVAILABLE_MAX` and `TABLE_COLUMN_NAME_MAX` (apps/backend/src/db/models/table-schema.ts). */
const AVAILABLE_MAX = 259;
const COLUMN_NAME_MAX = 256;
/** At most `max` characters counted as code points, as the server's `withinCharacters` counts a column name. */
function withinCharacters(text: string, max: number): boolean {
  return text.length <= max || (text.length <= 2 * max && [...text].length <= max);
}

/** A field-shaped name, as the server's `isNamedField` (apps/backend/src/api/validation/operation-contract.ts). */
const NAMED_FIELD = /^[a-zA-Z][a-zA-Z0-9_]{0,63}$/;
/** A place below a field, as the server's `fieldPath` (apps/backend/src/execution/failure.ts). */
const FIELD_PATH = /^[a-zA-Z][a-zA-Z0-9_]*(\[\d{1,4}\]|\.[a-zA-Z][a-zA-Z0-9_]*)*$/;

/**
 * The input a refusal names, on any code (self-describing responses M2: every coded input refusal
 * carries `field`): a field-shaped `field`, and `path` only when it is a place below that field.
 */
function namedFieldDetails(body: Record<string, unknown>): Pick<DomainErrorDetails, 'field' | 'path'> {
  const { field, path } = body;
  // A playbook reference inside a field (playbooks plan P4): the server names it by its path, `when.playbook`
  // or `thenStart[1].playbook`, so the refusal says which of several references missed.
  if (typeof field === 'string' && !NAMED_FIELD.test(field) && field.length <= 128 && FIELD_PATH.test(field) && /[.\]]playbook$/.test(field)) return { field };
  if (typeof field !== 'string' || !NAMED_FIELD.test(field)) return {};
  const below = typeof path === 'string' && path.length <= 128 && (path.startsWith(`${field}.`) || path.startsWith(`${field}[`))
    && FIELD_PATH.test(path);
  return below ? { field, path } : { field };
}

/** The refusals of a table's row, cell or filter: they name its `row` and `column`, the column's name being the person's own words. */
const CELL_REFUSAL_CODES: ReadonlySet<string> = new Set([
  'UNKNOWN_COLUMN', 'INVALID_COLUMN_VALUE', 'DUPLICATE_UNIQUE_VALUE', 'MISSING_FIELD', 'CONFLICT', 'INVALID_FILTER', 'INVALID_FILTER_COLUMN',
]);

/** Which cell a refusal is about: its row's place in the call, counted from 0, and its column, within the name bound. */
function cellDetails(body: Record<string, unknown>): Pick<DomainErrorDetails, 'row' | 'column'> {
  const { row, column } = body;
  return {
    ...(count(row) ? { row } : {}),
    ...(typeof column === 'string' && column !== '' && withinCharacters(column, COLUMN_NAME_MAX) ? { column } : {}),
  };
}

/**
 * Where below its field a refusal is, in words: its path, and the column when the path does not name it, quoted,
 * since a column name holds any character. A row whose path is no path is told by its number, counted from 0.
 */
export function placeWords(code: string, { path, row, column }: DomainErrorDetails): string | undefined {
  if (!CELL_REFUSAL_CODES.has(code)) return path;
  const named = typeof column === 'string' && !(NAMED_FIELD.test(column) && path?.endsWith(`.${column}`));
  const words = [
    ...(path ? [path] : row !== undefined ? [`row ${row}, counted from 0`] : []),
    ...(named ? [`column ${JSON.stringify(column)}`] : []),
  ];
  return words.length > 0 ? words.join(', ') : undefined;
}

/**
 * An input refusal's details, field by field: each copied when valid, dropped when malformed. `reason`
 * crosses from a closed set: the CSV and review reasons, and on `INVALID_FIELD` the add of a member that
 * names Tokenrip itself (`tokenrip`, the server's `assertNotTokenrip`, file assessments and cleanup plan M2).
 */
function inputRefusalDetails(code: string, body: Record<string, unknown>): DomainErrorDetails {
  const details: DomainErrorDetails = {};
  const { available } = body;
  if (Array.isArray(available) && available.length <= AVAILABLE_MAX
    && available.every((name) => typeof name === 'string' && withinCharacters(name, COLUMN_NAME_MAX))) {
    details.available = available as string[];
    if (body.availableTruncated === true) details.availableTruncated = true;
  }
  if (typeof body.column === 'number' && Number.isSafeInteger(body.column) && body.column > 0) details.column = body.column;
  if (typeof body.rule === 'string' && CSV_COLUMN_RULES.has(body.rule)) details.rule = body.rule;
  if (typeof body.reason === 'string' && (CSV_REASONS.has(body.reason) || REVIEW_REFUSAL_REASONS.has(body.reason))) details.reason = body.reason;
  // A CSV of more cells or rows than one import makes (security review CS-2): the bound, to import in parts.
  if (code === 'INVALID_CSV' && (body.reason === 'too_many_cells' || body.reason === 'too_many_rows' || body.reason === 'row_too_large') && count(body.limit)) details.limit = body.limit;
  // A row larger than one row holds: its 1-based place among the data rows.
  if (code === 'INVALID_CSV' && body.reason === 'row_too_large' && count(body.row) && body.row > 0) details.row = body.row;
  if (code === 'INVALID_FIELD' && body.reason === 'tokenrip') details.reason = 'tokenrip';
  // A playbook reference refused (playbooks plan P4): two inputs in two workspaces, with the other; a
  // platform admin's filter that takes only an id. A reviewed playbook's refusal names the playbook.
  if (code === 'INVALID_FIELD' && body.reason === 'workspaces_differ') {
    details.reason = 'workspaces_differ';
    if (typeof body.other === 'string' && body.other.length <= 128 && FIELD_PATH.test(body.other)) details.other = body.other;
  }
  if (code === 'INVALID_FIELD' && body.reason === 'id_required') details.reason = 'id_required';
  // Text a playbook's name, description or reference cannot be (`TextRefusal`, playbook-reference.ts); the message says why.
  if (code === 'INVALID_FIELD' && PLAYBOOK_TEXT_REASONS.has(body.reason)) details.reason = body.reason as string;
  if (code === 'INVALID_FIELD' && body.reason === 'reviewed_playbook') {
    const playbook = playbookRefDetails(body.playbook);
    if (playbook) details.playbook = playbook;
  }
  // A decision the open round does not take (agent requests to a person plan M6): its reason, what the round
  // asks, and on an option's refusal the question's choices, each checked; malformed choices go whole.
  if (code === 'INVALID_FIELD' && ROUND_REFUSAL_REASONS.has(body.reason)) {
    details.reason = body.reason as string;
    if ((TASK_ROUND_KINDS as readonly unknown[]).includes(body.asks)) details.asks = body.asks as TaskRoundKind;
    const options = roundOptionDetails(body.options);
    if (options) details.options = options;
  }
  // A task's time refused (task scheduling plan M8): its reason, and with past the server's now.
  if (code === 'INVALID_FIELD' && SCHEDULE_REFUSAL_REASONS.has(body.reason)) {
    details.reason = body.reason as string;
    if (body.reason === 'past' && typeof body.now === 'string' && ISO_DATE.test(body.now)) details.now = body.now;
  }
  return details;
}

/**
 * A question's choices on a round refusal: an array of at most six, each `{ position, label }` in order
 * from 1 with a label of one to 80 characters. Anything else is undefined, and the whole field is dropped.
 */
function roundOptionDetails(value: unknown): TaskRoundOptionDetails[] | undefined {
  if (!Array.isArray(value) || value.length > TASK_ROUND_OPTIONS_MAX) return undefined;
  const options: TaskRoundOptionDetails[] = [];
  for (const [index, option] of value.entries()) {
    if (!option || typeof option !== 'object' || Array.isArray(option)) return undefined;
    const { position, label } = option as Record<string, unknown>;
    if (position !== index + 1 || typeof label !== 'string' || !label || !withinCharacters(label, TASK_ROUND_OPTION_MAX)) return undefined;
    options.push({ position, label });
  }
  return options;
}

/** The server owns refusal codes; only curated correction metadata is copied. */
export function safeErrorDetails(code: string, value: unknown): DomainErrorDetails | ValidationDetail[] | undefined {
  if (Array.isArray(value)) {
    if (['CONFLICT', 'STATE_CONFLICT', 'PRECONDITION_REQUIRED', 'WORKSPACE_AUTHORITY', 'INELIGIBLE_STORAGE', 'INVALID_SCOPE',
      'WORKSPACE_PAGE_UNACKNOWLEDGED', 'INVALID_WORKSPACE_DELIVERY', 'INVALID_CURSOR', 'WORKSPACE_DELETED', 'DELETED'].includes(code)) return undefined;
    // Preserve the legacy public REST validation envelope and its human explanation.
    const issues = value.filter((issue): issue is Record<string, unknown> => !!issue && typeof issue === 'object').map(issue => ({
      ...(Array.isArray(issue.path) && issue.path.every(part => typeof part === 'string' || typeof part === 'number') ? { path: issue.path as Array<string | number> } : {}),
      ...(typeof issue.message === 'string' ? { message: issue.message } : {}),
    }));
    return issues.length ? issues : undefined;
  }
  if (!value || typeof value !== 'object') return undefined;
  const body = value as Record<string, unknown>;
  const details: DomainErrorDetails = {};
  if (code === 'CONFLICT') {
    if (typeof body.currentVersionId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.currentVersionId)) details.currentVersionId = body.currentVersionId;
    for (const field of ['currentRevision', 'currentWorkspaceRevision', 'currentTableRevision'] as const) {
      const revision = body[field];
      if (typeof revision === 'number' && Number.isSafeInteger(revision) && revision > 0) details[field] = revision;
    }
    const moved = notCurrentDetails(body);
    if (moved) Object.assign(details, moved);
    // A reference that names another playbook under the write's lock (playbooks plan P4): both, by id and name.
    if (body.reason === 'reference_changed') {
      const resolved = playbookRefDetails(body.resolved);
      const now = playbookRefDetails(body.now);
      if (resolved && now) Object.assign(details, { reason: 'reference_changed', resolved: { id: resolved.id, name: resolved.name }, now: { id: now.id, name: now.name } });
    }
  } else if (code === 'INVALID_SKILL' && typeof body.reason === 'string' && SKILL_INVALID_REASONS.has(body.reason)) details.reason = body.reason;
  else if (INPUT_REFUSAL_CODES.has(code)) Object.assign(details, inputRefusalDetails(code, body));
  else if (code === 'NOT_FOUND' && typeof body.resource === 'string' && NOT_FOUND_RESOURCES.has(body.resource)) details.resource = body.resource;
  else if (code === 'DELETED' || code === 'WORKSPACE_DELETED') Object.assign(details, trashedDetails(body));
  else if (code === 'TASK_TAKEN') {
    const holder = taskHolderDetails(body.holder);
    if (holder) details.holder = holder;
  } else if (code === 'REVIEW_NOT_YOURS' || code === 'INVALID_REVIEWER' || code === 'INVALID_ASSIGNEE' || code === 'REVIEW_REQUIRED') {
    if (code !== 'INVALID_ASSIGNEE') {
      if (body.reviewer === null) details.reviewer = null;
      else {
        const reviewer = taskPrincipalDetails(body.reviewer);
        if (reviewer) details.reviewer = reviewer;
      }
    }
    // A principal refusal (agent call friction plan M8): why, and whom to name instead.
    if (code !== 'REVIEW_NOT_YOURS' && PRINCIPAL_REFUSAL_REASONS.has(body.reason)) {
      details.reason = body.reason as string;
      details.candidates = principalCandidateDetails(body.candidates);
    }
    // A playbook's review rule refused the reviewer: its reason alone.
    if (code === 'INVALID_REVIEWER' && REVIEW_REFUSAL_REASONS.has(body.reason)) details.reason = body.reason as string;
    // The reviewed playbook a `REVIEW_REQUIRED` or a `reviewed_playbook` refusal names (playbooks plan P4).
    if (code === 'REVIEW_REQUIRED' || (code === 'INVALID_REVIEWER' && body.reason === 'reviewed_playbook')) {
      const playbook = playbookRefDetails(body.playbook);
      if (playbook) details.playbook = playbook;
    }
  } else if (code === 'WORKSPACE_LIMIT_REACHED') Object.assign(details, workspaceLimitDetails(body));
  else if (code === 'TOO_MANY_ROWS' || code === 'ROWS_TOO_LARGE') {
    // A per-call row limit: all three or none.
    const count = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
    if (body.field === 'rows' && count(body.limit) && count(body.actual)) Object.assign(details, { field: 'rows', limit: body.limit, actual: body.actual });
  }
  else if (code === 'STORAGE_LIMIT_REACHED') {
    const { usedBytes, limitBytes, addedBytes, plan } = body;
    const counts = [usedBytes, limitBytes, addedBytes];
    if (counts.every((value) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0)
      && typeof plan === 'string' && PLAN_KEYS.has(plan)) {
      Object.assign(details, { usedBytes, limitBytes, addedBytes, plan });
    }
  } else if (code === 'ACTIONS_LIMIT_REACHED') {
    const { usedActions, limitActions, plan, resetsAt } = body;
    if (count(usedActions) && count(limitActions) && typeof plan === 'string' && PLAN_KEYS.has(plan)
      && typeof resetsAt === 'string' && ISO_DATE.test(resetsAt)) {
      Object.assign(details, { usedActions, limitActions, plan, resetsAt });
    }
  } else if (code === 'WORKSPACE_REQUIRED') {
    // No workspace named and none derived (call friction sweep plan M7): the ones the caller can use
    // (the server's `details`, which the client lifts). None listed means none can be used here.
    details.candidates = workspaceRequiredCandidates(body.candidates);
    if (body.candidatesTruncated === true) details.candidatesTruncated = true;
  } else if (code === 'PLAYBOOK_NOT_FOUND' || (code === 'AMBIGUOUS_REFERENCE' && isPlaybookChoiceList(body.candidates))) {
    // A playbook reference that missed or matched several (playbooks plan P4): the candidates by id, the
    // workspace of a miss, whether more match, and the list read that shows the rest.
    const candidates = playbookCandidateDetails(body.candidates);
    if (candidates.length) details.candidates = candidates;
    const workspace = playbookWorkspaceDetails(body.workspace);
    if (workspace) details.workspace = workspace;
    if (typeof body.more === 'boolean') details.more = body.more;
    if (body.list === null) details.list = null;
    else {
      const list = playbookListDetails(body.list);
      if (list) details.list = list;
    }
  } else if (code === 'AMBIGUOUS_REFERENCE') {
    // Trash restore's ambiguity names no candidates; a workspace slug's and an id prefix's do.
    const candidates = referenceCandidateDetails(body.candidates);
    if (candidates.length) details.candidates = candidates;
  } else if (code === 'PLAYBOOK_NAME_TAKEN' || code === 'PLAYBOOK_ARCHIVED') {
    // The playbook holding the name, or the archived one (playbooks plan P4).
    const playbook = playbookRefDetails(body.playbook);
    if (playbook) details.playbook = playbook;
  } else if (code === 'MAINTENANCE') {
    if (typeof body.until === 'string' && ISO_DATE.test(body.until)) details.until = body.until;
    if (count(body.retryAfterSeconds)) details.retryAfterSeconds = body.retryAfterSeconds;
  } else if (code === 'RATE_LIMITED') {
    if (CAPACITY_LIMITS.has(body.limit)) details.limit = body.limit as CapacityLimit;
    if (count(body.max)) details.max = body.max;
    if (count(body.retryAfterSeconds)) details.retryAfterSeconds = body.retryAfterSeconds;
  } else if (code === 'SERVER_BUSY') {
    if (count(body.retryAfterSeconds)) details.retryAfterSeconds = body.retryAfterSeconds;
  } else if (code === 'WAKE_MAIL_UNAVAILABLE') {
    // A mailbox test while Tokenrip cannot send wake mail (delivery is success plan P9): why, from the server's set.
    if (WAKE_MAIL_UNAVAILABLE_REASONS.has(body.reason)) details.reason = body.reason as string;
  } else if (code === 'VERSION_IN_USE') {
    if (body.task === null || (typeof body.task === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.task))) details.task = body.task;
    if (body.round === null || (typeof body.round === 'number' && Number.isInteger(body.round) && body.round >= 1)) details.round = body.round;
  } else if (code === 'OUTPUT_EXISTS') {
    if (body.output === null) details.output = null;
    else {
      const output = outputDetails(body.output);
      if (output) details.output = output;
    }
  } else if (code === 'OUTPUT_SETTLED' || code === 'OUTPUT_NOT_SENT') {
    if (typeof body.status === 'string' && OUTPUT_STATUSES.has(body.status)) details.status = body.status;
  } else if (code === 'OUTCOMES_FULL') {
    if (count(body.count) && count(body.limit)) Object.assign(details, { count: body.count, limit: body.limit });
  } else if (code === 'CORRECTIONS_FULL') Object.assign(details, correctionsFullDetails(body));
  else if (code === 'CORRECTION_NOT_IN_FORCE') {
    const ids = body.corrections;
    if (Array.isArray(ids) && ids.length >= 1 && ids.length <= CORRECTIONS_IN_FORCE_MAX && ids.every((id) => typeof id === 'string' && ANY_UUID.test(id))) details.corrections = ids as string[];
  } else if (code === 'TASK_NOT_IN_REVIEW') {
    if (typeof body.status === 'string' && TASK_STATUSES.has(body.status)) details.status = body.status;
    if (body.latestRound === null) details.latestRound = null;
    else {
      const latestRound = taskRoundDetails(body.latestRound);
      if (latestRound) details.latestRound = latestRound;
    }
  } else if (code === 'KEY_ACCESS_LIMITED') Object.assign(details, keyAccessLimitedDetails(body));
  else if (code === 'GUEST_FORBIDDEN') Object.assign(details, guestForbiddenDetails(body));
  else if (code === 'ENTRY_NOT_FOUND' || code === 'INVALID_FROM_ENTRIES') {
    const ids = body.entryIds;
    if (Array.isArray(ids) && ids.length >= 1 && ids.length <= LIST_ENTRIES_PER_CALL && ids.every((id) => typeof id === 'string' && ANY_UUID.test(id))) details.entryIds = ids as string[];
  } else if (code === 'ENTRY_REMOVED') Object.assign(details, entryRemovalDetails(body) ?? {});
  else if (code === 'ENTRIES_NOT_OPEN') {
    // Each entry whose id or removal is malformed is dropped alone, as the server drops it.
    const carried = body.entries;
    if (Array.isArray(carried) && carried.length <= LIST_ENTRIES_PER_CALL) {
      const entries = carried.flatMap((entry) => {
        const removal = entryRemovalDetails(entry);
        const id = removal ? (entry as Record<string, unknown>).id : undefined;
        return removal && typeof id === 'string' && ANY_UUID.test(id) ? [{ id, ...removal }] : [];
      });
      if (entries.length) details.entries = entries;
    }
  } else if (code === 'LIST_EXISTS') {
    // A list in the trash holds the name: both or neither.
    if (body.inTrash === true && typeof body.purgeAt === 'string' && ISO_DATE.test(body.purgeAt)) Object.assign(details, { inTrash: true, purgeAt: body.purgeAt });
  } else if (THREAD_REFUSAL_CODES.has(code)) Object.assign(details, threadRefusalDetails(code, body));
  else if (code === 'NAME_TAKEN') Object.assign(details, nameTakenDetails(body));
  else if (code === 'TRIGGER_EXISTS') {
    const held = body.trigger as Record<string, unknown> | undefined;
    if (held && typeof held === 'object' && typeof held.id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(held.id) && typeof held.on === 'boolean') {
      details.trigger = { id: held.id, on: held.on };
    }
  }
  // A refused move carries the task's answer beside its own details (task turns design § 5.4).
  if (TASK_ANSWER_CODES.has(code)) {
    const task = taskAnswerDetails(body.task);
    if (task) details.task = task;
  }
  // The input it refuses, whatever the code; a code's own field check above wins.
  if (details.field === undefined) Object.assign(details, namedFieldDetails(body));
  if (CELL_REFUSAL_CODES.has(code)) Object.assign(details, cellDetails(body));
  return Object.keys(details).length ? details : undefined;
}

/** The thread refusals (named threads and mentions plan M12), each with its own details. */
const THREAD_REFUSAL_CODES: ReadonlySet<string> = new Set(['THREAD_NOT_FOUND', 'THREAD_EXISTS', 'THREAD_LIMIT', 'THREAD_NOT_NAMED']);
/** The server's `THREAD_NAME_MAX` (apps/backend/src/db/models/message-vocabulary.ts). */
const THREAD_NAME_MAX = 64;
/** A bound on the names `THREAD_NOT_FOUND` carries: the server's cap is a setting (default 50), so this only stops a runaway list. */
const THREAD_NAMES_MAX = 1000;

/**
 * A thread refusal's details, as the server sends them (`thread.service.ts`), each checked: the names
 * of the workspace's named threads (`THREAD_NOT_FOUND`; each one line within the name's bound, else none
 * carried), the thread holding a name and, both or neither, that it is in the trash until when
 * (`THREAD_EXISTS`; a malformed id carries none), the cap (`THREAD_LIMIT`), and what a thread with no
 * name belongs to, with a task's id (`THREAD_NOT_NAMED`; a malformed task id is dropped alone).
 */
function threadRefusalDetails(code: string, body: Record<string, unknown>): DomainErrorDetails {
  if (code === 'THREAD_NOT_FOUND') {
    const names = body.threads;
    return Array.isArray(names) && names.length <= THREAD_NAMES_MAX
      && names.every((name) => typeof name === 'string' && name.length > 0 && [...name].length <= THREAD_NAME_MAX && !/[\n\r]/.test(name))
      ? { threads: names as string[] } : {};
  }
  if (code === 'THREAD_EXISTS') {
    if (typeof body.id !== 'string' || !ANY_UUID.test(body.id)) return {};
    const inTrash = body.inTrash === true && typeof body.purgeAt === 'string' && ISO_DATE.test(body.purgeAt);
    return inTrash ? { id: body.id, inTrash: true, purgeAt: body.purgeAt as string } : { id: body.id };
  }
  if (code === 'THREAD_LIMIT') return count(body.limit) && body.limit > 0 ? { limit: body.limit } : {};
  if (body.belongsTo === 'workspace') return { belongsTo: 'workspace' };
  if (body.belongsTo !== 'task') return {};
  return typeof body.taskId === 'string' && ANY_UUID.test(body.taskId) ? { belongsTo: 'task', taskId: body.taskId } : { belongsTo: 'task' };
}

/**
 * `NAME_TAKEN`'s holder, as the server's `nameTaken` sends it (file names plan M5): the live file holding
 * the name, by its id and its name, each dropped alone when malformed (an id; a name the server could
 * store, by every rule its `nameProblem` holds: no control, bidi control or line break, at most 64
 * code points), as the server's MCP projection (`nameTakenDetails`) drops it.
 */
function nameTakenDetails(body: Record<string, unknown>): DomainErrorDetails {
  const { id, name } = body;
  return {
    ...(typeof id === 'string' && ANY_UUID.test(id) ? { id } : {}),
    ...(typeof name === 'string' && isFileName(name) ? { name } : {}),
  };
}

/** The server's `LIST_ENTRIES_PER_CALL` (apps/backend/src/db/models/list-vocabulary.ts): the most entries one call names. */
const LIST_ENTRIES_PER_CALL = 100;

/**
 * A removed entry's removal (the server's `entryRemoval`): who removed it and when, both required, and
 * its task when it became one; a malformed task id is dropped alone.
 */
function entryRemovalDetails(value: unknown): Omit<EntryRemovalDetails, 'id'> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const { removedBy, removedAt, taskId } = value as Record<string, unknown>;
  const by = taskPrincipalDetails(removedBy);
  if (!by || typeof removedAt !== 'string' || !ISO_DATE.test(removedAt)) return undefined;
  return { removedBy: by, removedAt, ...(typeof taskId === 'string' && ANY_UUID.test(taskId) ? { taskId } : {}) };
}

/** The server's `CORRECTIONS_IN_FORCE_MAX` (apps/backend/src/db/models/correction-vocabulary.ts): also the most a fold names. */
const CORRECTIONS_IN_FORCE_MAX = 20;

/**
 * `CORRECTIONS_FULL`'s details, all four or none: the playbook (its id and name), how many it holds
 * in force, the most it may, and its page in the dashboard (an https address).
 */
function correctionsFullDetails(body: Record<string, unknown>): DomainErrorDetails {
  const playbook = playbookRefDetails(body.playbook);
  const { inForce, limit, page } = body;
  if (!playbook) return {};
  if (!count(inForce) || !count(limit) || typeof page !== 'string' || page.length > 2048 || !/^https?:\/\/\S+$/.test(page)) return {};
  return { playbook: { id: playbook.id, name: playbook.name }, inForce, limit, page };
}

/** The server's `PLAYBOOK_NAME_MAX` (apps/backend/src/api/service/playbook-contract.ts): a name's most characters, counted as code points. */
const PLAYBOOK_NAME_MAX = 160;
/** A playbook's name as the server stores it: one line of 1 to 160 code points. It may hold control and bidi characters, which the terminal printing drops. */
const playbookNameOk = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && withinCharacters(value, PLAYBOOK_NAME_MAX) && !/[\n\r]/.test(value);

/** A workspace a playbook refusal names: `{ id, slug, name }`, each checked; anything malformed drops it. */
function playbookWorkspaceDetails(value: unknown): PlaybookWorkspaceDetails | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const { id, slug, name } = value as Record<string, unknown>;
  if (typeof id !== 'string' || !ANY_UUID.test(id) || typeof slug !== 'string' || !SLUG.test(slug) || typeof name !== 'string' || name.length > NAME_MAX) return undefined;
  return { id, slug, name };
}

/** A playbook a refusal names: its id and name, required; `archived` and `workspace` kept when well formed. */
function playbookRefDetails(value: unknown): PlaybookRefDetails | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const p = value as Record<string, unknown>;
  if (typeof p.id !== 'string' || !ANY_UUID.test(p.id) || !playbookNameOk(p.name)) return undefined;
  const workspace = playbookWorkspaceDetails(p.workspace);
  return { id: p.id, name: p.name, ...(typeof p.archived === 'boolean' ? { archived: p.archived } : {}), ...(workspace ? { workspace } : {}) };
}

/** Whether an ambiguity's candidates are playbooks (each carries a workspace object), not workspaces or items. */
function isPlaybookChoiceList(value: unknown): boolean {
  return Array.isArray(value) && value.length > 0 && value.every((entry) => !!entry && typeof entry === 'object'
    && !!(entry as Record<string, unknown>).workspace && typeof (entry as Record<string, unknown>).workspace === 'object');
}

/** A miss's or an ambiguity's playbooks, each field checked; a malformed one is dropped whole. */
function playbookCandidateDetails(value: unknown): PlaybookCandidateDetails[] {
  if (!Array.isArray(value)) return [];
  const candidates: PlaybookCandidateDetails[] = [];
  for (const entry of value.slice(0, CANDIDATES_MAX)) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const c = entry as Record<string, unknown>;
    const workspace = playbookWorkspaceDetails(c.workspace);
    if (typeof c.field !== 'string' || c.field.length > 128 || !FIELD_PATH.test(c.field) || typeof c.id !== 'string' || !ANY_UUID.test(c.id)
      || !playbookNameOk(c.name) || !workspace || typeof c.archived !== 'boolean') continue;
    // Its shorthand (the name lowercased, each run of spaces one hyphen; null when that is its name already).
    const shorthand = playbookNameOk(c.shorthand) ? c.shorthand : null;
    candidates.push({ field: c.field, id: c.id, name: c.name, workspace, archived: c.archived, shorthand });
  }
  return candidates;
}

/** The list read a miss or an ambiguity names, every field checked. */
function playbookListDetails(value: unknown): PlaybookListRecoveryDetails | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const { workspaceId, q, archived } = value as Record<string, unknown>;
  if (typeof workspaceId !== 'string' || !ANY_UUID.test(workspaceId)) return undefined;
  if (q !== null && !playbookNameOk(q)) return undefined;
  if (archived !== 'live' && archived !== 'archived' && archived !== 'any') return undefined;
  return { workspaceId, q: q as string | null, archived };
}

/** The server's operation name on `KEY_ACCESS_LIMITED` (apps/backend/src/execution/failure.ts). */
const KEY_ACCESS_OPERATION = /^[a-z][a-zA-Z0-9_.]{0,80}$/;

/**
 * `KEY_ACCESS_LIMITED`'s details, field by field, as the server keeps them (`keyAccessLimitedDetails`
 * in apps/backend/src/execution/failure.ts): `level` and `operation`, `workspaceId` when the refusal
 * names a workspace (the door omits it), and `guide` beside it when the file written is the
 * workspace's guide. A bad field drops the whole detail.
 */
function keyAccessLimitedDetails(body: Record<string, unknown>): DomainErrorDetails {
  const { workspaceId, level, operation, guide } = body;
  if (level !== 'read' && level !== 'write' && level !== null) return {};
  if (typeof operation !== 'string' || !KEY_ACCESS_OPERATION.test(operation)) return {};
  if (workspaceId === undefined) return { level, operation };
  if (typeof workspaceId !== 'string' || !ANY_UUID.test(workspaceId)) return {};
  if (guide === undefined) return { workspaceId, level, operation };
  if (typeof guide !== 'string' || !ANY_UUID.test(guide)) return {};
  return { workspaceId, level, operation, guide };
}

/**
 * The server's rights that run a workspace (`RUN_OPERATIONS`, apps/backend/src/api/service/workspace-contract.ts): what a guest is refused.
 * `tests/unit/key-access.test.ts` pins it to the server's.
 */
export const RUN_OPERATIONS: ReadonlySet<unknown> = new Set(['share', 'manageContext', 'directWork']);

/**
 * `GUEST_FORBIDDEN`'s details, field by field, as the server keeps them (`guestForbiddenDetails` in
 * apps/backend/src/execution/failure.ts): `workspaceId` and the run right refused (`operation`), and
 * `guide` beside them when the write would have changed the workspace's guide. A bad field drops the
 * whole detail.
 */
function guestForbiddenDetails(body: Record<string, unknown>): DomainErrorDetails {
  const { workspaceId, operation, guide } = body;
  if (typeof workspaceId !== 'string' || !ANY_UUID.test(workspaceId)) return {};
  if (typeof operation !== 'string' || !RUN_OPERATIONS.has(operation)) return {};
  if (guide === undefined) return { workspaceId, operation };
  if (typeof guide !== 'string' || !ANY_UUID.test(guide)) return {};
  return { workspaceId, operation, guide };
}

/** The server's `PlanLabel` (apps/backend/src/api/service/billing-plans.ts); `tests/unit/plan-catalog-parity.test.ts` pins it. */
export const PLAN_LABELS: ReadonlySet<string> = new Set(['free', 'pro', 'power', 'none']);
const count = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

/** A `WORKSPACE_LIMIT_REACHED` refusal's details, field by field: exactly owner, plan, limit and used. */
function workspaceLimitDetails(body: Record<string, unknown>): DomainErrorDetails {
  const details: DomainErrorDetails = {};
  const owner = body.owner as Record<string, unknown> | undefined;
  if (owner && typeof owner === 'object' && (owner.kind === 'personal' || owner.kind === 'team') && shortString(owner.id)
    && nullableShortString(owner.name)) details.owner = { kind: owner.kind, id: owner.id, name: owner.name };
  if (typeof body.plan === 'string' && PLAN_LABELS.has(body.plan)) details.plan = body.plan;
  if (count(body.limit)) details.limit = body.limit;
  if (count(body.used)) details.used = body.used;
  return details;
}
/** The server's `PLAN_KEYS` (apps/backend/src/db/models/plan-keys.ts); `tests/unit/plan-catalog-parity.test.ts` pins it. */
export const PLAN_KEYS: ReadonlySet<string> = new Set(['free', 'pro', 'power', 'enterprise']);

/** The server's `OUTPUT_STATUSES` (apps/backend/src/db/models/leverage-vocabulary.ts). */
const OUTPUT_STATUSES: ReadonlySet<string> = new Set(['sending', 'sent', 'failed']);

/** An `OUTPUT_EXISTS` holder, every field checked; a malformed id, kind or status drops it whole, another field alone. */
function outputDetails(value: unknown): OutputDetails | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const o = value as Record<string, unknown>;
  if (!shortString(o.id) || !shortString(o.kind) || typeof o.status !== 'string' || !OUTPUT_STATUSES.has(o.status)) return undefined;
  const output: OutputDetails = { id: o.id, kind: o.kind, status: o.status };
  if (o.target === null || shortString(o.target)) output.target = o.target;
  if (o.ref === null || (typeof o.ref === 'string' && o.ref.length <= 2048)) output.ref = o.ref;
  if (o.agent === null) output.agent = null;
  else {
    const agent = taskPrincipalDetails(o.agent);
    if (agent) output.agent = agent;
  }
  if (typeof o.createdAt === 'string' && ISO_DATE.test(o.createdAt)) output.createdAt = o.createdAt;
  if (o.sentAt === null || (typeof o.sentAt === 'string' && ISO_DATE.test(o.sentAt))) output.sentAt = o.sentAt;
  return output;
}

/** The server's `TASK_STATUSES` (apps/backend/src/db/models/task-vocabulary.ts). */
const TASK_STATUSES: ReadonlySet<string> = new Set(['todo', 'doing', 'review', 'done', 'cancelled', 'failed', 'scheduled']);
const nullableShortString = (value: unknown): value is string | null => value === null || shortString(value);

/** An account already checked: `former` comes through only as the server sends it, true. */
function accountDetails(id: string, account: Record<string, unknown>): TaskPrincipalDetails['account'] {
  return { id, alias: account.alias as string | null, ...(account.former === true ? { former: true as const } : {}) };
}

/** A task principal, every field checked; anything malformed drops the whole principal. */
function taskPrincipalDetails(value: unknown): TaskPrincipalDetails | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const p = value as Record<string, unknown>;
  const account = p.account as Record<string, unknown> | undefined;
  const agent = p.agent as Record<string, unknown> | null | undefined;
  if (!account || typeof account !== 'object' || !shortString(account.id) || !nullableShortString(account.alias)) return undefined;
  if (agent !== null && !(agent && typeof agent === 'object' && nullableShortString(agent.id) && nullableShortString(agent.name) && nullableShortString(agent.harness))) return undefined;
  if (typeof p.mine !== 'boolean' || typeof p.isCaller !== 'boolean') return undefined;
  return {
    account: accountDetails(account.id, account),
    agent: agent ? { id: agent.id as string | null, name: agent.name as string | null, harness: agent.harness as string | null } : null,
    mine: p.mine, isCaller: p.isCaller,
    ...(p.tokenrip === true ? { tokenrip: true as const } : {}),
  };
}

/**
 * The task's answer on a refused move, field by field as the server validates it: a malformed field
 * is dropped alone (a `waitsOn` whose `who`, `to` or `you` is malformed goes whole, its `blocked`
 * alone; a move outside the closed set alone; a malformed holder or principal whole), and nothing
 * but these fields crosses. Undefined when the body carries no answer.
 */
function taskAnswerDetails(value: unknown): TaskAnswerDetails | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const t = value as Record<string, unknown>;
  const task: TaskAnswerDetails = {};
  if (typeof t.id === 'string' && ANY_UUID.test(t.id)) task.id = t.id;
  if (typeof t.status === 'string' && TASK_STATUSES.has(t.status)) task.status = t.status;
  if (t.scheduledFor === null || (typeof t.scheduledFor === 'string' && ISO_DATE.test(t.scheduledFor))) task.scheduledFor = t.scheduledFor;
  const waitsOn = t.waitsOn as Record<string, unknown> | null | undefined;
  if (waitsOn === null) task.waitsOn = null;
  else if (waitsOn && typeof waitsOn === 'object' && (TASK_WAITS_ON_WHO as readonly unknown[]).includes(waitsOn.who)
    && (TASK_WAITS_ON_TO as readonly unknown[]).includes(waitsOn.to) && typeof waitsOn.you === 'boolean') {
    task.waitsOn = {
      who: waitsOn.who as TaskWaitsOnDetails['who'], to: waitsOn.to as TaskWaitsOnDetails['to'], you: waitsOn.you,
      ...(TASK_MOVE_REFUSALS.has(waitsOn.blocked) ? { blocked: waitsOn.blocked as string } : {}),
    };
  }
  // The server's order is the table's, which is `TASK_MOVES`'.
  if (Array.isArray(t.moves)) task.moves = TASK_MOVES.filter((move) => (t.moves as unknown[]).includes(move));
  if (t.holder === null) task.holder = null;
  else {
    const holder = taskHolderDetails(t.holder);
    if (holder) task.holder = holder;
  }
  for (const role of ['assignee', 'reviewer'] as const) {
    if (t[role] === null) task[role] = null;
    else {
      const principal = taskPrincipalDetails(t[role]);
      if (principal) task[role] = principal;
    }
  }
  return Object.keys(task).length ? task : undefined;
}

/** A latest round, every field checked; anything malformed drops the whole round. */
function taskRoundDetails(value: unknown): TaskRoundDetails | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const r = value as Record<string, unknown>;
  if (typeof r.number !== 'number' || !Number.isSafeInteger(r.number) || r.number < 1 || r.number > TASK_ROUNDS_MAX) return undefined;
  // A server before the verdict rename sends only `outcome` (window round-outcome-field-window).
  const verdict = r.verdict !== undefined ? r.verdict : r.outcome;
  if (verdict !== null && !(TASK_ROUND_VERDICTS as readonly unknown[]).includes(verdict)) return undefined;
  return { number: r.number, verdict: verdict as TaskRoundVerdict | null };
}

const NAME_MAX = 255;
/** An account id, as the server checks one (`accountId`, apps/backend/src/execution/failure.ts). */
const ACCOUNT_ID = /^rip1[qpzry9x8gf2tvdw0s3jn54khce6mua7l]{6,86}$/;
const shortString = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= NAME_MAX;

/** A `TASK_TAKEN` holder, every field checked; anything malformed drops the whole holder. */
function taskHolderDetails(value: unknown): TaskHolderDetails | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const h = value as Record<string, unknown>;
  const account = h.account as Record<string, unknown> | undefined;
  const agent = h.agent as Record<string, unknown> | null | undefined;
  if (!account || typeof account !== 'object' || !shortString(account.id)) return undefined;
  if (account.alias !== null && !shortString(account.alias)) return undefined;
  if (agent !== null && !(agent && typeof agent === 'object' && shortString(agent.name))) return undefined;
  if (h.surface !== null && !shortString(h.surface)) return undefined;
  if (typeof h.since !== 'string' || !ISO_DATE.test(h.since)) return undefined;
  if (h.leaseExpiresAt !== null && !(typeof h.leaseExpiresAt === 'string' && ISO_DATE.test(h.leaseExpiresAt))) return undefined;
  if (typeof h.inBrowser !== 'boolean' || typeof h.mine !== 'boolean' || typeof h.heldByCaller !== 'boolean') return undefined;
  return {
    account: accountDetails(account.id, account),
    agent: agent ? { name: agent.name as string } : null,
    surface: h.surface as string | null,
    inBrowser: h.inBrowser, since: h.since, leaseExpiresAt: h.leaseExpiresAt as string | null,
    mine: h.mine, heldByCaller: h.heldByCaller,
    ...(h.tokenrip === true ? { tokenrip: true as const } : {}),
  };
}

/** The most candidates kept (the server's `CANDIDATES_MAX`, apps/backend/src/execution/failure.ts). */
const CANDIDATES_MAX = 20;
/** A workspace or team slug: lowercase letters, digits and hyphens, at most 64. */
const SLUG = /^[a-z0-9-]{1,64}$/;
const ANY_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Approve's refusal of a named version that is not the file's current one (`not_current`): the reason,
 * the artifact's id and that version, all required. A malformed current adds nothing, so a
 * secret beside a half-read file cannot cross. A stale task revision stays `currentRevision` alone.
 */
function notCurrentDetails(body: Record<string, unknown>): Pick<DomainErrorDetails, 'reason' | 'artifact' | 'current'> | undefined {
  if (body.reason !== 'not_current' || typeof body.artifact !== 'string' || !ANY_UUID.test(body.artifact)) return undefined;
  const current = body.current;
  if (!current || typeof current !== 'object' || Array.isArray(current)) return undefined;
  const version = current as Record<string, unknown>;
  if (typeof version.id !== 'string' || !ANY_UUID.test(version.id)) return undefined;
  if (typeof version.number !== 'number' || !Number.isSafeInteger(version.number) || version.number <= 0) return undefined;
  return { reason: 'not_current', artifact: body.artifact, current: { id: version.id, number: version.number } };
}

/** A principal refusal's candidates, each field checked; a malformed candidate is dropped whole. */
function principalCandidateDetails(value: unknown): PrincipalCandidateDetails[] {
  if (!Array.isArray(value)) return [];
  const candidates: PrincipalCandidateDetails[] = [];
  for (const entry of value.slice(0, CANDIDATES_MAX)) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const { handle, name, me, id, alias } = entry as Record<string, unknown>;
    const named = typeof name === 'string' && name.length <= NAME_MAX;
    if (me === true) { if (named) candidates.push({ me: true, name: name as string }); }
    else if (typeof handle === 'string' && ANY_UUID.test(handle)) {
      if (name === undefined) candidates.push({ handle });
      else if (named) candidates.push({ handle, name: name as string });
    } else if (typeof id === 'string' && ACCOUNT_ID.test(id) && (alias === null || (typeof alias === 'string' && alias.length <= NAME_MAX))) {
      candidates.push({ id, alias: alias as string | null });
    }
  }
  return candidates;
}

/** An ambiguity's workspace candidates, each field checked; a malformed candidate is dropped whole. */
/** A task's or a file's title as an ambiguity names it (the server's `TITLE_MAX_CHARS`), in code points. */
const TITLE_MAX = 500;
function referenceCandidateDetails(value: unknown): Array<WorkspaceCandidateDetails | ItemCandidateDetails> {
  if (!Array.isArray(value)) return [];
  const candidates: Array<WorkspaceCandidateDetails | ItemCandidateDetails> = [];
  for (const entry of value.slice(0, CANDIDATES_MAX)) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const { id, slug, name, home, title, kind, folder } = entry as Record<string, unknown>;
    if (typeof id !== 'string' || !ANY_UUID.test(id)) continue;
    if (slug === undefined && name === undefined && home === undefined) {
      if (title === null || (typeof title === 'string' && [...title].length <= TITLE_MAX)) {
        // A links read's candidate also says its kind and folder (`linkItemAmbiguous`); each kept only when well formed.
        const item: ItemCandidateDetails = { id, title };
        if (kind === 'file' || kind === 'table' || kind === 'playbook') item.kind = kind;
        if (folder === null || (typeof folder === 'string' && folder.length <= NAME_MAX)) item.folder = folder;
        candidates.push(item);
      }
      continue;
    }
    if (typeof slug !== 'string' || !SLUG.test(slug)
      || typeof name !== 'string' || name.length > NAME_MAX) continue;
    const team = home && typeof home === 'object' ? (home as Record<string, unknown>).team : undefined;
    if (home === 'personal') candidates.push({ id, slug, name, home: 'personal' });
    else if (typeof team === 'string' && SLUG.test(team)) candidates.push({ id, slug, name, home: { team } });
  }
  return candidates;
}

/** A `WORKSPACE_REQUIRED`'s workspaces (`{ id, slug, name }`), each field checked; a malformed one is dropped whole. */
function workspaceRequiredCandidates(value: unknown): WorkspaceCandidateDetails[] {
  if (!Array.isArray(value)) return [];
  const candidates: WorkspaceCandidateDetails[] = [];
  for (const entry of value.slice(0, CANDIDATES_MAX)) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const { id, slug, name } = entry as Record<string, unknown>;
    if (typeof id !== 'string' || !ANY_UUID.test(id) || typeof slug !== 'string' || !SLUG.test(slug)
      || typeof name !== 'string' || name.length > NAME_MAX) continue;
    candidates.push({ id, slug, name });
  }
  return candidates;
}

/** The server's `TRASH_ITEM_TYPES` (apps/backend/src/api/service/trash-contract.ts). */
const TRASH_ITEM_TYPES: ReadonlySet<string> = new Set(['artifact', 'folder', 'workspace', 'list', 'thread']);
const TRASH_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$/;

/** A trashed refusal's data, field by field: what it is, when it purges, and who may restore it. */
function trashedDetails(body: Record<string, unknown>): DomainErrorDetails {
  const details: DomainErrorDetails = {};
  if (typeof body.type === 'string' && TRASH_ITEM_TYPES.has(body.type)) details.type = body.type;
  if (typeof body.id === 'string' && TRASH_ID.test(body.id)) details.id = body.id;
  for (const field of ['deletedAt', 'purgeAt'] as const) {
    const value = body[field];
    if (typeof value === 'string' && ISO_DATE.test(value)) details[field] = value;
  }
  const via = body.via as Record<string, unknown> | undefined;
  if (via && typeof via === 'object' && typeof via.type === 'string' && TRASH_ITEM_TYPES.has(via.type)
    && typeof via.id === 'string' && TRASH_ID.test(via.id)) details.via = { type: via.type, id: via.id };
  if (body.restorable === true) {
    details.restorable = true;
    const by = body.deletedBy as Record<string, unknown> | null | undefined;
    details.deletedBy = by && typeof by === 'object' && typeof by.id === 'string' && by.id.length <= 255
      ? { id: by.id, alias: typeof by.alias === 'string' && by.alias.length <= 255 ? by.alias : null }
      : null;
    if (typeof body.workspaceId === 'string' && TRASH_ID.test(body.workspaceId)) details.workspaceId = body.workspaceId;
    const revision = body.workspaceRevision;
    if (typeof revision === 'number' && Number.isSafeInteger(revision) && revision > 0) details.workspaceRevision = revision;
  }
  return details;
}

/** One problem of a refusal that lists several, as `--json` prints it: its code, message and checked details. */
export type CliProblem = { code: string; message: string } & DomainErrorDetails;

export class CliError extends Error {
  public readonly details?: CliErrorDetails;
  /** The hint for this failure when the command knows better than `ERROR_HINTS[code]`. */
  public hint?: string;
  /** The same by code, for a refusal of several problems: what to say for a code whichever problem has it. */
  public hints?: Readonly<Record<string, string>>;
  /**
   * What a multi-call command finished before it failed (`rip trash purge --all`: the pages
   * purged), a local fact never copied from a response; `--json` prints it as `partial`.
   */
  public partial?: Record<string, unknown>;
  /**
   * Every problem, when the call was refused for several (complete refusals design § 5.1): the code and
   * details are the first one's, and the message's first line is the heading the list stands under.
   */
  public errors?: CliProblem[];
  /** How many more problems there are than `errors` lists. */
  public moreErrors?: number;
  constructor(
    public readonly code: string,
    message: string,
    details?: CliErrorDetails,
    localTransportDetails?: TransportErrorDetails,
  ) {
    super(message);
    this.name = 'CliError';
    this.details = safeTransportErrorDetails(localTransportDetails) ?? safeErrorDetails(code, details);
  }
}

/** The refusal for problems the CLI found itself: a lone one by itself, several under the server's heading. */
export function refuseTogether(problems: readonly CliProblem[]): CliError {
  const { code, message, ...details } = problems[0]!;
  if (problems.length === 1) return new CliError(code, message, details);
  const refusal = new CliError(code, `Nothing was changed. ${problems.length} problems:`, details);
  refusal.errors = [...problems];
  return refusal;
}

export function toCliError(err: unknown): CliError {
  if (err instanceof CliError) return err;
  const message = err instanceof Error ? err.message : String(err);
  return new CliError('UNKNOWN_ERROR', message);
}
