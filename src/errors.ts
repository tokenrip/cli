import { isFileName } from './file-name.js';

export interface ValidationDetail {
  path?: Array<string | number>;
  message?: string;
}
/** One answer to what a yes leads to, as a submission's body carries it: what its doer does then, the tasks that come next, or nothing. */
export type WhatFollowsAnswer = { onYes: string } | { nextTasks: Array<{ title: string; assignee: string }> } | { nothingFollows: true };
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
   * `CONFLICT`: `not_current` when a named draft version is not the file's current one; `review_changed` when
   * what an approval covers changed since it was read.
   * `WAKE_MAIL_UNAVAILABLE`: why Tokenrip cannot send wake mail (`mail-frozen`, `no-mailer`, `cannot-send-as`, `no-wake-address`).
   */
  reason?: string;
  /** `INVALID_FIELD` on `scheduledFor` with `reason: 'past'`: the server's clock, which the time was not after. */
  now?: string | { id: string; name: string };
  /**
   * `INVALID_FIELD` for a decision the open round does not take (agent requests to a person plan M6): what the
   * round asks of its reviewer, `approval` (approve or send back a draft) or `answer` (a question). On `REOPEN_NEEDS_WORDS`
   * (tasks that wait plan M12), the done tasks the reopen would ask to look at the change, and how many more there are (`moreAsks`);
   * `notAsked`, those a person closed, which an agent's reopen cannot ask. `you`: its doer can no longer do it, so it would go to the caller.
   */
  asks?: TaskRoundKind | { id: string; title: string; you?: true }[];
  moreAsks?: number;
  notAsked?: { id: string; title: string }[];
  moreNotAsked?: number;
  /** The same refusal naming `option`: the question's choices in order, each with its 1-based position ([] when it offers none). */
  options?: TaskRoundOptionDetails[];
  /** `WHAT_FOLLOWS_REQUIRED`: the three answers to what a yes leads to, each as the submission would carry it. */
  answers?: WhatFollowsAnswer[];
  /**
   * `CONFLICT` `review_changed`: what an approval, or a finish, covers that changed since its `covers` was read. `DRAFT_REVISION_STALE`:
   * the parts of the task's draft changed since the revision the hand-in names, as they are now.
   */
  changed?: ReviewChange[] | TaskDraftPartDetails[];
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
  /** `TASK_STOPPED`: the stop, and the task's page, where a person continues it. */
  stopped?: TaskStoppedDetails;
  url?: string;
  /**
   * `ATTEMPT_ENDED`: the attempt whose reference the call presented; null when it is none this account was given for the task.
   * With the `reason` {@link LAUNCH_OVER}, the launch of the Mac app the key itself was made for.
   */
  ended?: EndedAttemptDetails | EndedLaunchDetails | null;
  /** `DRAFT_CHANGED`, and `PRECONDITION_REQUIRED` on a part's target: the part of the task's draft the refused save named, as it stands (attempts and drafts plan M6). */
  part?: TaskDraftPartDetails;
  /**
   * A refused hand-in's parts, by name (plan M8): on `DRAFT_HOLDS_MORE` those the draft holds and the submission does not
   * send, on `DELETED` the one whose file is gone, on `INVALID_FIELD` `file_twice` the two that are one file.
   */
  parts?: string[];
  /** `DRAFT_REVISION_STALE`: where the draft is now; null when nothing was ever saved to it. */
  draft?: TaskDraftHeadDetails | null;
  /** The same refusal: how many more parts changed than `changed` holds. */
  moreChanged?: number;
  /** `TARGET_MOVED`: each part whose target is no longer as it was when the work was made, with the target as it stands and who changed it last (plan M10; null where the server does not say). */
  moved?: { name: string; target: TaskDraftTargetDetails; changedBy: TaskPrincipalDetails | null; changedAt: string | null }[];
  /** `CHANGE_NOT_ALLOWED` (plan M10): each change of the draft the caller may not make, the right it needs (null: none is missing) and why: the refusal a direct write would give, or that another account, or another key of this one that could not make it itself, saved it. */
  changes?: { name: string; target: TaskDraftTargetDetails; needs: string | null; reason: string }[];
  /** `FILES_NOT_SAVED` with the `reason` `problem` (one task per launch plan M10): what the Tokenrip app on the Mac says of the file it could not save, and why. */
  problem?: string;
  /** `FOLLOW_UP_OPEN` (one task per launch plan M3): the task's open follow-ups the hand-in left unanswered. */
  followUps?: UnansweredFollowUpDetails[];
  /** `TASK_WAITS` (tasks that wait plan M2): the tasks this one waits for that are not finished, at most {@link TASK_WAITS_MAX}, and how many more there are. */
  waitsFor?: UnfinishedTaskDetails[];
  moreWaitsFor?: number;
  /** `REOPEN_NEEDS_WORDS` (tasks that wait plan M12): the tasks not done that the reopen would hold, and how many more there are. */
  holds?: { id: string; title: string }[];
  moreHolds?: number;
  /** `WAIT_CIRCLE` (tasks that wait plan M3): the way back to the task whose waits were sent, each waiting for the next, how many were left out before the last, and the ids sent that there is a way back from. */
  line?: { id: string; title: string }[];
  moreLine?: number;
  inCircle?: string[];
  /** `TOO_MANY_WAITS`: the ids sent that as many tasks wait for as may (`limit`), or, with reason `reopened`, the tasks more would wait for once a reopen landed; absent when the task itself would wait for too many. */
  waitedFor?: string[];
  /** `CHAIN_TOO_DEEP` with reason `reopened`: the tasks a reopen would put back past the longest line agents may make (`limit`). */
  tooDeep?: string[];
  /** `REVIEW_NOT_YOURS` / `INVALID_REVIEWER`: whom the review is addressed to; null: any person who can edit tasks. */
  reviewer?: TaskPrincipalDetails | null;
  /** `TASK_NOT_IN_REVIEW`: where the task is now. */
  status?: string;
  /**
   * `VERSION_IN_USE`: the id of the task whose review round keeps the version (with `round`), or whose saved work does (`round` null).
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
   * A number on `WORKSPACE_LIMIT_REACHED`, `TOO_MANY_ROWS`, `ROWS_TOO_LARGE`, `TOO_MANY_ATTEMPTS`, `TOO_MANY_PARTS`, `TOO_MANY_SAVES`, `TOO_MANY_WAITS`, `CHAIN_TOO_DEEP` and a CSV import's bounds (`INVALID_CSV`); on `RATE_LIMITED`,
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
const REVIEW_REFUSAL_REASONS: ReadonlySet<unknown> = new Set(['reviewed_playbook', 'person_only', 'person_reviewer']);
/** The server's `STOP_REFUSAL_REASONS` (the same file): why a stop is refused `TASK_NOT_STARTED`. */
export const STOP_REFUSAL_REASONS: ReadonlySet<unknown> = new Set(['nothing_to_stop', 'own_todo']);
/** The server's `START_FIRST` (the same file): why a call made through an attempt is refused `TASK_NOT_STARTED` with none open. */
export const START_FIRST = 'start_first';
/** `ATTEMPT_ENDED` for the key of a launch of the Mac app, once its launch is over (one task per launch plan M7). */
export const LAUNCH_OVER = 'launch_over';
/** The `reason` of a `TOO_MANY_WAITS` on a reopen: too many tasks would wait for one once the task, and what its cancel took along, are back. */
export const REOPENED = 'reopened';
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
export const TASK_WAITS_ON_WHO = ['assignee', 'reviewer', 'holder', 'anyone', 'schedule', 'tasks'] as const;
export const TASK_WAITS_ON_TO = ['do', 'decide', 'answer', 'finish', 'retry', 'arrive', 'continue', 'choose'] as const;
export const TASK_MOVE_REFUSALS: ReadonlySet<unknown> = new Set([
  'WORKSPACE_FORBIDDEN', 'LINK_SESSION_FORBIDDEN', 'TASK_IN_REVIEW', 'TASK_TAKEN', 'TASK_NOT_STARTED', 'TASK_ALREADY_DONE',
  'TASK_CLOSED', 'TASK_NOT_CLOSED', 'TASK_NOT_IN_REVIEW', 'REVIEW_NOT_YOURS', 'TASK_NOT_DONE', 'REVIEW_REQUIRED', 'TASK_FAILED', 'TASK_SCHEDULED', 'TASK_WAITS',
  'TASK_STOPPED', 'TASK_CLOSED_BY_PERSON',
]);
/** The server's `CHANGE_REFUSALS` (`task-draft-words.ts`): why a change of a draft is not the caller's to make (attempts and drafts plan M10). */
const CHANGE_REFUSALS: ReadonlySet<unknown> = new Set(['GUEST_FORBIDDEN', 'KEY_ACCESS_LIMITED', 'WORKSPACE_FORBIDDEN', 'SAVED_BY_ANOTHER_ACCOUNT', 'SAVED_BY_ANOTHER_KEY']);

/** A workspace right by its name: `writeContent`, `manageContext`. */
const CAPABILITY_NAME = /^[A-Za-z]{1,40}$/;

/** The server's `REVIEW_CHANGES` (the same file): what an approval covers that can change before it lands. */
export const REVIEW_CHANGES = ['text', 'files', 'starts', 'on_yes'] as const;
export type ReviewChange = (typeof REVIEW_CHANGES)[number];
/** The codes whose refusal carries the task's answer as `task` (the server's `answerCodes`, apps/backend/src/execution/failure.ts). */
const TASK_ANSWER_CODES: ReadonlySet<string> = new Set([
  'TASK_TAKEN', 'TASK_IN_REVIEW', 'TASK_NOT_IN_REVIEW', 'REVIEW_NOT_YOURS', 'TASK_NOT_STARTED', 'TASK_CLOSED', 'TASK_ALREADY_DONE',
  'TASK_NOT_CLOSED', 'TASK_NOT_DONE', 'REVIEW_REQUIRED', 'TASK_FAILED', 'TASK_SCHEDULED', 'TASK_WAITS', 'TASK_STOPPED', 'TASK_CLOSED_BY_PERSON', 'ATTEMPT_ENDED', 'ATTEMPT_OPEN', 'TOO_MANY_ATTEMPTS', 'LAUNCH_HOLDS_TASK',
]);
/** The server's `TASK_ATTEMPT_ENDINGS` and `TASK_ATTEMPTS_MAX` (the same file): how an attempt ends, and the most a task holds. */
export const TASK_ATTEMPT_ENDINGS = ['handed_in', 'gave_back', 'timed_out', 'replaced', 'stopped', 'task_closed', 'access_removed', 'launch_ended', 'split', 'held'] as const;
export type TaskAttemptEnding = (typeof TASK_ATTEMPT_ENDINGS)[number];
export const TASK_ATTEMPTS_MAX = 200;
/** The server's `APP_LAUNCH_ENDINGS` (apps/backend/src/db/models/app-channel-contract.ts): how a launch of the Mac app ends, beside its attempt and its review. */
export const APP_LAUNCH_ENDINGS = ['handed_in', 'no_hand_in', 'could_not_start', 'attempt_ended', 'app_closed', 'lost', 'disconnected'] as const;
/** The server's `FILES_NOT_SAVED_REASONS` (apps/backend/src/api/service/launch-hand-in-words.ts): why a launch's files are not in the draft it hands in; and the longest the app says of one (`APP_SAVE_PROBLEM_MAX`). */
export const FILES_NOT_SAVED_REASONS = ['problem', 'no_answer', 'being_saved', 'draft_moved'] as const;
const SAVE_PROBLEM_MAX = 300;
/** The server's `TASK_FAILURE_HOWS` (apps/backend/src/db/models/task-vocabulary.ts): how a task failed, by its agent's report or by Tokenrip (the rest). */
export const TASK_FAILURE_HOWS = ['reported', 'lapsed', 'no_progress', 'too_many_launches'] as const;
export type TaskFailureHow = (typeof TASK_FAILURE_HOWS)[number];
/** The server's `TASK_DRAFT_CONTENT_KINDS` (the same file): what a part of a task's draft is. */
export const TASK_DRAFT_CONTENT_KINDS = ['text', 'stored', 'file', 'removed'] as const;
export type TaskDraftContentKind = (typeof TASK_DRAFT_CONTENT_KINDS)[number];
/** The server's `TASK_WAITS_MAX` (the same file): the most tasks one task waits for. */
export const TASK_WAITS_MAX = 20;
/** A task another one waits for, as the server's `UnfinishedTask` (apps/backend/src/api/service/task-wait-words.ts). */
export interface UnfinishedTaskDetails {
  id: string;
  title: string;
  status: string;
}
/** Whose turn a task is, as the server's `waitsOn` says it (task turns design § 5.1). */
export interface TaskWaitsOnDetails {
  who: (typeof TASK_WAITS_ON_WHO)[number];
  to: (typeof TASK_WAITS_ON_TO)[number];
  you: boolean;
  /** When this turn began (ISO); null: none is running, or an agent filed the task for itself. Absent from an older server. */
  since?: string | null;
  /** When a message about this turn first reached the agent it waits on (ISO); null: none has. Absent from an older server. */
  toldAt?: string | null;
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
/** How the work of a launch of the Mac app ends: as its attempt did, as the review it was to decide was decided, or as its Mac ended it. */
const LAUNCH_OVER_HOWS: ReadonlySet<unknown> = new Set([...TASK_ATTEMPT_ENDINGS, ...TASK_ROUND_VERDICTS, ...APP_LAUNCH_ENDINGS]);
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
/**
 * The server's `ACCOUNT_DECIDED_WINDOW_DAYS` and `ACCOUNT_DECIDED_SCAN`: how many days a decided task stays in the
 * check's `account.decided`, and how many of a workspace's most recently finished tasks it is read among.
 */
export const ACCOUNT_DECIDED_WINDOW_DAYS = 7;
export const ACCOUNT_DECIDED_SCAN = 50;
/** The server's `TASK_ROUNDS_MAX`: the most rounds a task holds. */
export const TASK_ROUNDS_MAX = 50;
/** A task's latest round as the server's summary carries it (task rounds plan M5): its number and verdict (null: open). */
export interface TaskRoundDetails {
  number: number;
  verdict: TaskRoundVerdict | null;
}
/** A task's stop, as the server's `TaskStoppedView`: when, by whom and the words left with it (null: none). */
export interface TaskStoppedDetails {
  at: string;
  by: TaskPrincipalDetails;
  comment?: string | null;
}
/** The server's `MESSAGE_BODY_MAX` (apps/backend/src/db/models/message-vocabulary.ts): a stop's words and a follow-up's are a message. */
const MESSAGE_BODY_MAX = 8_000;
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
  /** The number of the attempt that is open, which a takeover names (`replaces`); null: a person's hold. Absent from an older server. */
  attemptNumber?: number | null;
  /** Only as the server sends it, true: Tokenrip itself holds it (file assessments and cleanup plan M4). */
  tokenrip?: true;
}
/** How an attempt ended (attempts and drafts plan M2), copied field by field; `by` null: nobody ended it, or no one to name. */
export interface EndedAttemptDetails {
  attemptNumber: number;
  how: TaskAttemptEnding;
  by: TaskPrincipalDetails | null;
  at: string;
}
/** How the work of a launch of the Mac app ended (one task per launch plan M7); `attemptNumber` null: it was to decide a review, which opens no attempt. */
export interface EndedLaunchDetails {
  attemptNumber: number | null;
  how: TaskAttemptEnding | TaskRoundVerdict | (typeof APP_LAUNCH_ENDINGS)[number];
  by: TaskPrincipalDetails | null;
  at: string;
}
/** A follow-up a refused hand-in did not answer (the server's `UnansweredFollowUp`): who asked, when, and what: a message's text, or the part of the draft they changed. */
export interface UnansweredFollowUpDetails {
  id: string;
  writer: TaskPrincipalDetails;
  text?: string | null;
  /** true: `text` is only its start; the task's read gives it whole. */
  textCut?: boolean;
  part?: string | null;
  at: string;
}
/** A file a part of a draft names, with its version when the part is that file. */
export interface TaskDraftFileDetails {
  id: string;
  name?: string;
  title?: string | null;
  version?: { id: string; number: number | null };
  inTrash?: boolean;
}
/** One part of the work saved to a task, as a refused save is shown it: what it holds is what `savedBy` wrote. */
export interface TaskDraftPartDetails {
  name: string;
  /** The revision it last changed in: the `from` of a save over it. */
  changedIn: number;
  savedBy: TaskPrincipalDetails;
  savedAt: string;
  kind: TaskDraftContentKind;
  mimeType?: string | null;
  sizeBytes?: number | null;
  text?: string | null;
  /** true: `text` is only its start; reading the part by its name gives it whole. */
  textCut?: boolean;
  artifact?: TaskDraftFileDetails | null;
  /** What approving the draft would change in the workspace with this part; null: nothing. */
  target?: TaskDraftTargetDetails | null;
}
/** The revision a task's draft is at, who saved it and when. */
export interface TaskDraftHeadDetails {
  revision: number;
  savedBy: TaskPrincipalDetails;
  savedAt: string;
}
/** What approving a part would change in the workspace, and what moved since the work was made (the server's `DraftTargetView`). */
export type TaskDraftTargetDetails =
  | { kind: 'replace'; artifact: TaskDraftFileDetails | null; fromVersion: TaskVersionDetails; currentVersion: TaskVersionDetails | null; moved?: 'changed' | 'deleted' | null }
  | { kind: 'create'; name: string; type: string; folder: { id: string; slug: string } | null; moved?: 'folder_deleted' | 'name_taken' | null; nameHolder: { id: string } | null };
export interface TaskVersionDetails {
  id: string;
  number: number | null;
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
  // or `nextTasks[1].playbook`, so the refusal says which of several references missed.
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
  // A start that presents a reference and names an attempt to take over (attempts and drafts plan M2).
  if (code === 'INVALID_FIELD' && body.reason === 'attempt_and_replaces') details.reason = 'attempt_and_replaces';
  // A stop or a cancel that says which attempt it ends twice (plan M3).
  if (code === 'INVALID_FIELD' && body.reason === 'attempt_and_number') details.reason = 'attempt_and_number';
  // A launch's hand-in that names a revision of the draft (one task per launch plan M10).
  if (code === 'INVALID_FIELD' && body.reason === 'launch_and_revision') details.reason = 'launch_and_revision';
  // A stop whose tasks to wait for are all finished (tasks that wait plan M8).
  if (code === 'INVALID_FIELD' && body.reason === 'all_finished') details.reason = 'all_finished';
  // An answer to a follow-up that is not open on the task (one task per launch plan M3).
  if (code === 'INVALID_FIELD' && body.reason === 'not_open') details.reason = 'not_open';
  // Two parts of the draft being handed in are one workspace file (plan M8): which two.
  if (code === 'INVALID_FIELD' && body.reason === 'file_twice') {
    details.reason = 'file_twice';
    const parts = partNames(body.parts);
    if (parts) details.parts = parts;
  }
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

/** Whether a value is an answer to what a yes leads to: `onYes`, `nextTasks` (a title and an assignee each) or `nothingFollows`, alone. */
function isWhatFollowsAnswer(value: unknown): value is WhatFollowsAnswer {
  const only = (item: unknown, keys: readonly string[]): item is Record<string, unknown> =>
    !!item && typeof item === 'object' && Object.keys(item).length === keys.length && keys.every((key) => Object.hasOwn(item, key));
  if (only(value, ['onYes'])) return typeof value.onYes === 'string';
  if (only(value, ['nothingFollows'])) return value.nothingFollows === true;
  return only(value, ['nextTasks']) && Array.isArray(value.nextTasks)
    && value.nextTasks.every((next) => only(next, ['title', 'assignee']) && typeof next.title === 'string' && typeof next.assignee === 'string');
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
    // What an approval's --covers stood for changed since it was read (exact decisions design § 5.3): which parts, with the task's answer.
    if (body.reason === 'review_changed' && Array.isArray(body.changed)) {
      const changed = REVIEW_CHANGES.filter((change) => (body.changed as unknown[]).includes(change));
      const task = taskAnswerDetails(body.task);
      if (changed.length) Object.assign(details, { reason: 'review_changed', changed, ...(task ? { task } : {}) });
    }
  } else if (code === 'INVALID_SKILL' && typeof body.reason === 'string' && SKILL_INVALID_REASONS.has(body.reason)) details.reason = body.reason;
  else if (INPUT_REFUSAL_CODES.has(code)) Object.assign(details, inputRefusalDetails(code, body));
  else if (code === 'NOT_FOUND' && typeof body.resource === 'string' && NOT_FOUND_RESOURCES.has(body.resource)) details.resource = body.resource;
  else if (code === 'DELETED' || code === 'WORKSPACE_DELETED') {
    Object.assign(details, trashedDetails(body));
    // The part of the draft being handed in whose file it is (attempts and drafts plan M8).
    const parts = partNames(body.parts);
    if (parts) details.parts = parts;
  }
  else if (code === 'TASK_TAKEN' || code === 'ATTEMPT_OPEN' || code === 'LAUNCH_HOLDS_TASK') {
    const holder = taskHolderDetails(body.holder);
    if (holder) details.holder = holder;
  } else if (code === 'ATTEMPT_ENDED') {
    if (body.reason === LAUNCH_OVER) details.reason = LAUNCH_OVER;
    const ended = body.ended === null ? null : body.reason === LAUNCH_OVER ? endedLaunchDetails(body.ended) : endedAttemptDetails(body.ended);
    if (ended !== undefined) details.ended = ended;
  } else if (code === 'TOO_MANY_ATTEMPTS') {
    if (isAttemptNumber(body.limit)) details.limit = body.limit;
  } else if (code === 'TOO_MANY_PARTS' || code === 'TOO_MANY_SAVES' || code === 'TOO_MANY_WAITS' || code === 'CHAIN_TOO_DEEP') {
    if (count(body.limit) && body.limit > 0) details.limit = body.limit;
    if (code === 'TOO_MANY_WAITS' && Array.isArray(body.waitedFor)) details.waitedFor = taskIds(body.waitedFor);
    if (code === 'CHAIN_TOO_DEEP' && Array.isArray(body.tooDeep)) details.tooDeep = taskIds(body.tooDeep);
    if ((code === 'TOO_MANY_WAITS' || code === 'CHAIN_TOO_DEEP') && body.reason === REOPENED) details.reason = REOPENED;
  } else if (code === 'DRAFT_CHANGED' || code === 'PRECONDITION_REQUIRED') {
    const part = draftPartDetails(body.part);
    if (part) details.part = part;
  } else if (code === 'DRAFT_HOLDS_MORE') {
    const parts = partNames(body.parts);
    if (parts) details.parts = parts;
  } else if (code === 'FILES_NOT_SAVED') {
    if ((FILES_NOT_SAVED_REASONS as readonly unknown[]).includes(body.reason)) details.reason = body.reason as string;
    if (body.reason === 'problem' && typeof body.problem === 'string') details.problem = body.problem.slice(0, SAVE_PROBLEM_MAX);
  } else if (code === 'FOLLOW_UP_OPEN') {
    details.followUps = (Array.isArray(body.followUps) ? body.followUps : []).flatMap((entry) => followUpDetails(entry) ?? []);
  } else if (code === 'TASK_WAITS') {
    details.waitsFor = unfinishedTaskDetails(body.waitsFor);
    if (count(body.moreWaitsFor) && body.moreWaitsFor > 0) details.moreWaitsFor = body.moreWaitsFor;
  } else if (code === 'REOPEN_NEEDS_WORDS') {
    details.holds = namedTaskDetails(body.holds);
    if (count(body.moreHolds) && body.moreHolds > 0) details.moreHolds = body.moreHolds;
    details.asks = askedTaskDetails(body.asks);
    if (count(body.moreAsks) && body.moreAsks > 0) details.moreAsks = body.moreAsks;
    if (Array.isArray(body.notAsked)) details.notAsked = namedTaskDetails(body.notAsked);
    if (count(body.moreNotAsked) && body.moreNotAsked > 0) details.moreNotAsked = body.moreNotAsked;
  } else if (code === 'WAIT_CIRCLE') {
    details.line = namedTaskDetails(body.line);
    if (count(body.moreLine) && body.moreLine > 0) details.moreLine = body.moreLine;
    details.inCircle = taskIds(body.inCircle);
  } else if (code === 'DRAFT_REVISION_STALE') {
    // Where the draft is and what changed since the revision named (attempts and drafts plan M8): a malformed part is dropped alone.
    const draft = body.draft === null ? null : draftHeadDetails(body.draft);
    if (draft !== undefined) details.draft = draft;
    details.changed = (Array.isArray(body.changed) ? body.changed : []).flatMap((part) => draftPartDetails(part) ?? []);
    if (count(body.moreChanged) && body.moreChanged > 0) details.moreChanged = body.moreChanged;
  } else if (code === 'TARGET_MOVED') {
    details.moved = (Array.isArray(body.moved) ? body.moved : []).flatMap((entry) => {
      const { name, target, changedBy, changedAt } = (entry ?? {}) as Record<string, unknown>;
      const shown = draftTargetDetails(target);
      if (typeof name !== 'string' || !PART_NAME.test(name) || !shown) return [];
      return [{ name, target: shown, changedBy: taskPrincipalDetails(changedBy) ?? null, changedAt: typeof changedAt === 'string' && ISO_DATE.test(changedAt) ? changedAt : null }];
    });
  } else if (code === 'CHANGE_NOT_ALLOWED') {
    details.changes = (Array.isArray(body.changes) ? body.changes : []).flatMap((entry) => {
      const { name, target, needs, reason } = (entry ?? {}) as Record<string, unknown>;
      const shown = draftTargetDetails(target);
      const right = needs === null || (typeof needs === 'string' && CAPABILITY_NAME.test(needs));
      return typeof name === 'string' && PART_NAME.test(name) && shown && right && CHANGE_REFUSALS.has(reason)
        ? [{ name, target: shown, needs: needs as string | null, reason: reason as string }] : [];
    });
  } else if (code === 'TASK_NOT_STARTED') {
    if (body.reason === START_FIRST || STOP_REFUSAL_REASONS.has(body.reason)) details.reason = body.reason as string;
  } else if (code === 'TASK_STOPPED') {
    const stopped = taskStoppedDetails(body.stopped);
    if (stopped) details.stopped = stopped;
    if (isPage(body.url)) details.url = body.url;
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
    // A person's review an agent would take: the task's page, where a person changes the reviewer.
    if (code === 'INVALID_REVIEWER' && body.reason === 'person_reviewer' && isPage(body.url)) details.url = body.url;
    // A review addressed to the caller's own account's person (what agents load part 2 plan M4): the task's page, where the person decides it.
    if (code === 'REVIEW_NOT_YOURS' && isPage(body.url)) details.url = body.url;
    // The reviewed playbook a `REVIEW_REQUIRED` or a `reviewed_playbook` refusal names (playbooks plan P4).
    if (code === 'REVIEW_REQUIRED' || (code === 'INVALID_REVIEWER' && body.reason === 'reviewed_playbook')) {
      const playbook = playbookRefDetails(body.playbook);
      if (playbook) details.playbook = playbook;
    }
    // A finish on a yes, of another draft than the one approved (tasks that wait plan M9).
    if (code === 'REVIEW_REQUIRED' && body.reason === 'draft_changed') details.reason = body.reason;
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
  } else if (code === 'WHAT_FOLLOWS_REQUIRED') {
    // What a yes leads to: each answer the server offers, one of another shape dropped alone. The server's closing line spells them as this CLI's flags.
    const answers = (Array.isArray(body.answers) ? body.answers : []).filter(isWhatFollowsAnswer);
    if (answers.length) details.answers = answers;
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
  if (!count(inForce) || !count(limit) || !isPage(page)) return {};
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
export const TASK_STATUSES: ReadonlySet<string> = new Set(['todo', 'doing', 'review', 'done', 'cancelled', 'failed', 'scheduled', 'waiting']);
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
 * is dropped alone (a `waitsOn` whose `who`, `to` or `you` is malformed goes whole, its `since`, `toldAt` and `blocked`
 * each alone; a move outside the closed set alone; a malformed holder or principal whole), and nothing
 * but these fields crosses. Undefined when the body carries no answer.
 */
function taskAnswerDetails(value: unknown): TaskAnswerDetails | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const t = value as Record<string, unknown>;
  const task: TaskAnswerDetails = {};
  const moment = (at: unknown): at is string | null => at === null || (typeof at === 'string' && ISO_DATE.test(at));
  if (typeof t.id === 'string' && ANY_UUID.test(t.id)) task.id = t.id;
  if (typeof t.status === 'string' && TASK_STATUSES.has(t.status)) task.status = t.status;
  if (moment(t.scheduledFor)) task.scheduledFor = t.scheduledFor;
  const waitsOn = t.waitsOn as Record<string, unknown> | null | undefined;
  if (waitsOn === null) task.waitsOn = null;
  else if (waitsOn && typeof waitsOn === 'object' && (TASK_WAITS_ON_WHO as readonly unknown[]).includes(waitsOn.who)
    && (TASK_WAITS_ON_TO as readonly unknown[]).includes(waitsOn.to) && typeof waitsOn.you === 'boolean') {
    task.waitsOn = {
      who: waitsOn.who as TaskWaitsOnDetails['who'], to: waitsOn.to as TaskWaitsOnDetails['to'], you: waitsOn.you,
      ...(moment(waitsOn.since) ? { since: waitsOn.since } : {}), ...(moment(waitsOn.toldAt) ? { toldAt: waitsOn.toldAt } : {}),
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

/** A dashboard page's address, whole: http or https, with no space or line break. */
const isPage = (value: unknown): value is string => typeof value === 'string' && value.length <= 2048 && /^https?:\/\/\S+$/.test(value);

/** A `TASK_STOPPED` stop: a malformed moment or principal drops it whole, malformed words are dropped alone. */
function taskStoppedDetails(value: unknown): TaskStoppedDetails | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const { at, by: who, comment } = value as Record<string, unknown>;
  const by = taskPrincipalDetails(who);
  if (typeof at !== 'string' || !ISO_DATE.test(at) || !by) return undefined;
  return { at, by, ...(comment === null || (typeof comment === 'string' && [...comment].length <= MESSAGE_BODY_MAX) ? { comment } : {}) };
}

/** The unfinished tasks a `TASK_WAITS` names: a malformed one is dropped alone. */
function unfinishedTaskDetails(value: unknown): UnfinishedTaskDetails[] {
  return (Array.isArray(value) ? value : []).slice(0, TASK_WAITS_MAX).flatMap((entry) => {
    const { id, title, status } = (entry ?? {}) as Record<string, unknown>;
    return typeof id === 'string' && ANY_UUID.test(id) && typeof title === 'string' && [...title].length <= TITLE_MAX
      && typeof status === 'string' && TASK_STATUSES.has(status) ? [{ id, title, status }] : [];
  });
}

/** Tasks a refusal names by id and title: a malformed one is dropped alone. */
function namedTaskDetails(value: unknown): { id: string; title: string }[] {
  return (Array.isArray(value) ? value : []).slice(0, TASK_WAITS_MAX).flatMap((entry) => {
    const { id, title } = (entry ?? {}) as Record<string, unknown>;
    return typeof id === 'string' && ANY_UUID.test(id) && typeof title === 'string' && [...title].length <= TITLE_MAX ? [{ id, title }] : [];
  });
}

/** The tasks a reopen would ask, with `you` on one that would go to the caller as its doer is gone. */
const askedTaskDetails = (value: unknown): { id: string; title: string; you?: true }[] =>
  (Array.isArray(value) ? value : []).slice(0, TASK_WAITS_MAX).flatMap((entry) => namedTaskDetails([entry]).map((named) => ({ ...named, ...(entry.you === true ? { you: true as const } : {}) })));

/** The ids a refused `waitsFor` is about: at most as many as one task waits for. */
function taskIds(value: unknown): string[] {
  return (Array.isArray(value) ? value : []).filter((id): id is string => typeof id === 'string' && ANY_UUID.test(id)).slice(0, TASK_WAITS_MAX);
}

/** An attempt's number, from 1 to the most a task holds. */
const isAttemptNumber = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= TASK_ATTEMPTS_MAX;

/** How an `ATTEMPT_ENDED` attempt ended: a malformed number, ending or moment drops it whole, a malformed principal reads as none. */
function endedAttemptDetails(value: unknown): EndedAttemptDetails | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const { attemptNumber, how, by, at } = value as Record<string, unknown>;
  if (!isAttemptNumber(attemptNumber) || !(TASK_ATTEMPT_ENDINGS as readonly unknown[]).includes(how) || typeof at !== 'string' || !ISO_DATE.test(at)) return undefined;
  return { attemptNumber, how: how as TaskAttemptEnding, by: taskPrincipalDetails(by) ?? null, at };
}

/** {@link endedAttemptDetails}, of a launch: with no number when it was to decide a review, and with the ways a round or a launch ends too. */
function endedLaunchDetails(value: unknown): EndedLaunchDetails | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const { attemptNumber, how, by, at } = value as Record<string, unknown>;
  if (!(attemptNumber === null || isAttemptNumber(attemptNumber)) || !LAUNCH_OVER_HOWS.has(how) || typeof at !== 'string' || !ISO_DATE.test(at)) return undefined;
  return { attemptNumber, how: how as EndedLaunchDetails['how'], by: taskPrincipalDetails(by) ?? null, at };
}

/** The most characters of a part's text kept: what one part holds. */
const PART_TEXT_MAX = 64_000;
/** A part's name, as the server's `partName` takes it. */
const PART_NAME = /^[a-z0-9][a-z0-9-]{0,63}$/;
/** The parts a refusal names, or none when any of them is no part's name. */
const partNames = (value: unknown): string[] | undefined =>
  (Array.isArray(value) && value.length > 0 && value.every((name) => typeof name === 'string' && PART_NAME.test(name)) ? value as string[] : undefined);

/**
 * A part a refusal shows as it stands. Its text goes only beside the name of who wrote it: without a well-formed
 * name, revision, saver, time and kind there is no part; another malformed field is dropped alone.
 */
function draftPartDetails(value: unknown): TaskDraftPartDetails | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const { name, changedIn, savedBy, savedAt, kind, mimeType, sizeBytes, text, textCut, artifact, target } = value as Record<string, unknown>;
  const by = taskPrincipalDetails(savedBy);
  if (typeof name !== 'string' || !PART_NAME.test(name) || !count(changedIn) || changedIn < 1 || !by
    || typeof savedAt !== 'string' || !ISO_DATE.test(savedAt) || !(TASK_DRAFT_CONTENT_KINDS as readonly unknown[]).includes(kind)) return undefined;
  const file = artifact === null ? null : draftFileDetails(artifact);
  const aim = target === null ? null : draftTargetDetails(target);
  return {
    name, changedIn, savedBy: by, savedAt, kind: kind as TaskDraftContentKind,
    ...(mimeType === null || shortString(mimeType) ? { mimeType: mimeType as string | null } : {}),
    ...(sizeBytes === null || count(sizeBytes) ? { sizeBytes: sizeBytes as number | null } : {}),
    ...(text === null || (typeof text === 'string' && withinCharacters(text, PART_TEXT_MAX)) ? { text: text as string | null } : {}),
    ...(typeof textCut === 'boolean' ? { textCut } : {}),
    ...(file !== undefined ? { artifact: file } : {}),
    ...(aim !== undefined ? { target: aim } : {}),
  };
}

/**
 * A follow-up a hand-in did not answer. Its text goes only beside the name of who wrote it: without a well-formed id,
 * writer and time there is none; another malformed field is dropped alone.
 */
function followUpDetails(value: unknown): UnansweredFollowUpDetails | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const { id, writer: who, text, textCut, part, at } = value as Record<string, unknown>;
  const writer = taskPrincipalDetails(who);
  if (typeof id !== 'string' || !ANY_UUID.test(id) || !writer || typeof at !== 'string' || !ISO_DATE.test(at)) return undefined;
  return {
    id, writer,
    ...(text === null || (typeof text === 'string' && withinCharacters(text, MESSAGE_BODY_MAX)) ? { text: text as string | null } : {}),
    ...(typeof textCut === 'boolean' ? { textCut } : {}),
    ...(part === null || (typeof part === 'string' && PART_NAME.test(part)) ? { part: part as string | null } : {}),
    at,
  };
}

/** Where a draft is: a malformed revision, saver or time drops it whole. */
function draftHeadDetails(value: unknown): TaskDraftHeadDetails | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const { revision, savedBy: who, savedAt } = value as Record<string, unknown>;
  const savedBy = taskPrincipalDetails(who);
  return count(revision) && revision > 0 && savedBy && typeof savedAt === 'string' && ISO_DATE.test(savedAt) ? { revision, savedBy, savedAt } : undefined;
}

const versionDetails = (value: unknown): TaskVersionDetails | undefined => {
  const { id, number } = (value ?? {}) as Record<string, unknown>;
  return typeof id === 'string' && ANY_UUID.test(id) && (number === null || (count(number) && number > 0)) ? { id, number: number as number | null } : undefined;
};

/** A part's target as it stands: with no version it was made from, or no name and type for the new file, there is none. */
function draftTargetDetails(value: unknown): TaskDraftTargetDetails | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const { kind, artifact, fromVersion, currentVersion, name, type, folder, nameHolder, moved } = value as Record<string, unknown>;
  if (kind === 'replace') {
    const from = versionDetails(fromVersion);
    if (!from) return undefined;
    return {
      kind, artifact: draftFileDetails(artifact) ?? null, fromVersion: from, currentVersion: versionDetails(currentVersion) ?? null,
      ...(moved === null || moved === 'changed' || moved === 'deleted' ? { moved } : {}),
    };
  }
  if (kind !== 'create' || typeof name !== 'string' || !isFileName(name) || !shortString(type)) return undefined;
  const at = (folder ?? {}) as Record<string, unknown>;
  const holder = (nameHolder ?? {}) as Record<string, unknown>;
  return {
    kind, name, type: type as string,
    folder: typeof at.id === 'string' && ANY_UUID.test(at.id) && typeof at.slug === 'string' && SLUG.test(at.slug) ? { id: at.id, slug: at.slug } : null,
    ...(moved === null || moved === 'folder_deleted' || moved === 'name_taken' ? { moved } : {}),
    nameHolder: typeof holder.id === 'string' && ANY_UUID.test(holder.id) ? { id: holder.id } : null,
  };
}

function draftFileDetails(value: unknown): TaskDraftFileDetails | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const { id, name, title, version, inTrash } = value as Record<string, unknown>;
  if (typeof id !== 'string' || !ANY_UUID.test(id)) return undefined;
  const at = version && typeof version === 'object' ? version as Record<string, unknown> : {};
  return {
    id,
    ...(shortString(name) ? { name: name as string } : {}),
    ...(title === null || shortString(title) ? { title: title as string | null } : {}),
    ...(typeof at.id === 'string' && ANY_UUID.test(at.id) && (at.number === null || (count(at.number) && at.number > 0)) ? { version: { id: at.id, number: at.number as number | null } } : {}),
    ...(typeof inTrash === 'boolean' ? { inTrash } : {}),
  };
}

/** A `TASK_TAKEN` or `ATTEMPT_OPEN` holder, every field checked; anything malformed drops the whole holder, but a malformed attempt number is dropped alone. */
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
    ...(h.attemptNumber === null || isAttemptNumber(h.attemptNumber) ? { attemptNumber: h.attemptNumber } : {}),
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
