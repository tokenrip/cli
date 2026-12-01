import { CliError, toCliError, type PrincipalCandidateDetails, type TaskAnswerDetails, type WorkspaceCandidateDetails } from './errors.js';
import { formatReadable, principalWho, taskAnswerLines, taskHolderLine, verdictWords, type Formatter } from './formatters.js';

let forceJson = false;
let configHuman = false;

export function setForceJson(value: boolean): void {
  forceJson = value;
}

export function setConfigHuman(value: boolean): void {
  configHuman = value;
}

function isJsonMode(): boolean {
  if (forceJson) return true;
  if (process.env.TOKENRIP_OUTPUT === 'json') return true;
  if (process.env.TOKENRIP_OUTPUT === 'human') return false;
  if (configHuman) return false;
  return false;
}

/**
 * A success on stdout: the envelope `{ ok: true, data }` in JSON mode, else the command's formatter,
 * else `formatReadable`. Human mode never prints the envelope. `beside` is what the server's reply
 * carries beside `data` (a list's `note`), kept there in JSON mode; the formatter prints it in human mode.
 */
export function outputSuccess(data: Record<string, unknown>, formatter?: Formatter, beside?: Record<string, unknown>): void {
  if (isJsonMode()) {
    console.log(JSON.stringify({ ok: true, data, ...beside }));
  } else {
    console.log((formatter ?? formatReadable)(data));
  }
  // Write hints (a write's receipt, `data.hints`): stderr in human mode, so stdout stays
  // the receipt; --json already carries them.
  if (!isJsonMode()) {
    for (const message of hintMessages(data)) console.error(`Hint: ${message}`);
  }
}

/** The messages of a receipt's `hints` (`{ code, message }[]`); anything else reads as none. */
function hintMessages(data: Record<string, unknown>): string[] {
  const hints = data.hints;
  if (!Array.isArray(hints)) return [];
  return hints.flatMap((hint) => (hint && typeof hint === 'object' && typeof hint.message === 'string' ? [hint.message] : []));
}

/**
 * Whether a refusal's field prints as a "Required field" line rather than a `Field:` line: a missing
 * precondition, and a scope missing its workspace. A scope refusal naming another field (`team`, sent
 * beside `workspaceId`) names the field it refuses, as any other refusal does.
 */
function requiredField(code: string, field: string): boolean {
  return code === 'PRECONDITION_REQUIRED' || (code === 'INVALID_SCOPE' && field === 'workspaceId');
}

/** What a refusal's `available` lists, by its code and field: a follow-on's types with a definition, a filter's declared values, else a table's columns. */
function availableLabel(code: string, field: string | undefined): string {
  if (field === 'thenStart') return 'Types with a task definition';
  return code === 'INVALID_FILTER' ? 'Declared values' : 'Available columns';
}

export function outputError(err: CliError): never {
  if (isJsonMode()) {
    console.log(JSON.stringify({
      ok: false, error: err.code, message: err.message,
      ...(err.details ? { details: err.details } : {}),
      ...(err.partial ? { partial: err.partial } : {}),
    }));
  } else {
    console.error(`Error [${err.code}]: ${err.message}`);
    const details = err.details;
    if (details && !Array.isArray(details) && ('elapsedMs' in details || 'timeoutMs' in details || 'transportCode' in details || 'responseReceived' in details)) {
      if (details.elapsedMs !== undefined) console.error(`Elapsed: ${Math.round(details.elapsedMs)} ms`);
      if (details.timeoutMs !== undefined) console.error(`Configured timeout: ${details.timeoutMs} ms`);
      if (details.transportCode) console.error(`Transport code: ${details.transportCode}`);
      if (details.responseReceived !== undefined) console.error(`HTTP response received: ${details.responseReceived ? 'yes' : 'no'}`);
      if (details.httpStatus !== undefined) console.error(`HTTP status: ${details.httpStatus}`);
    } else if (details && !Array.isArray(details)) {
      if (details.currentVersionId) console.error(`Current version: ${details.currentVersionId}`);
      if (err.code === 'CONFLICT' && details.current) console.error(`Current version: v${details.current.number}`);
      if (details.currentRevision) console.error(`Current revision: ${details.currentRevision}`);
      if (details.currentWorkspaceRevision) console.error(`Current workspace revision: ${details.currentWorkspaceRevision}`);
      if (details.currentTableRevision) console.error(`Current table revision: ${details.currentTableRevision}`);
      if ((err.code === 'TOO_MANY_ROWS' || err.code === 'ROWS_TOO_LARGE') && details.actual !== undefined) {
        console.error(`Limit: ${details.limit} ${err.code === 'TOO_MANY_ROWS' ? 'rows' : 'bytes of row values'} per call (sent ${details.actual})`);
      }
      if (err.code === 'CONFLICT') console.error('Read the current resource and reconcile your changes before another write.');
      // The server's message names the read that supplies the token; the line adds only the field.
      if (err.code === 'PRECONDITION_REQUIRED' && details.field) console.error(`Required field: ${details.field}.`);
      // Any refusal naming its input (self-describing responses M2); a precondition and a scope keep their own line.
      if (details.field && !requiredField(err.code, details.field)) console.error(`Field: ${details.field}${details.path ? ` (${details.path})` : ''}`);
      if (details.available) console.error(`${availableLabel(err.code, details.field)}: ${details.available.join(', ') || '(none)'}${details.availableTruncated ? (details.field === 'thenStart' ? ' (more: rip definition list --workspace-id <ws>)' : " (more in the table's schema)") : ''}`);
      if (details.column !== undefined) console.error(`Header column ${details.column}`);
      if (err.code === 'INVALID_SCOPE' && details.field === 'workspaceId') console.error(`Required field: ${details.field}. Supply the workspace identity or omit workspace-only fields.`);
      if (details.fields?.length) console.error(`Omit incompatible fields: ${details.fields.join(', ')}. ${err.code === 'INELIGIBLE_STORAGE' ? 'Workspace content cannot use independently public storage.' : 'To open a workspace file to anyone with its URL, publish it, then run: rip artifact patch <id> --visibility link'}`);
      if (details.reason) console.error(`Reason: ${details.reason}`);
      if (err.code === 'VERSION_IN_USE' && details.task) console.error(`In use by: task ${details.task}, round ${details.round}`);
      // A refused task move's answer (`task`, an object; `VERSION_IN_USE` carries a task id there). Its
      // holder, reviewer and status are the ones printed when it has them; the top-level fields an
      // older server sends (window task-refusal-flat-fields-window) are the fallback, so none prints twice.
      const answer: TaskAnswerDetails | undefined = details.task && typeof details.task === 'object' ? details.task : undefined;
      const holder = answer && 'holder' in answer ? answer.holder : details.holder;
      if (holder) console.error(`Held by: ${taskHolderLine(holder)}`);
      // A write needs its why: the command prints with the placeholder, as moveCommands prints a move's.
      if (details.trigger) console.error(`Trigger:   ${details.trigger.id} (${details.trigger.on ? 'on): nothing to add' : `off): rip trigger on ${details.trigger.id} --why "…"`}`);
      if (details.output) console.error(`Held by output: ${details.output.id} (${details.output.kind}, ${details.output.status}${details.output.ref ? `, ${details.output.ref}` : ''})`);
      // Corrections and outcomes plan M12: a full definition with its page, a full output, a fold naming corrections not in force.
      if (err.code === 'CORRECTIONS_FULL' && details.definition) {
        console.error(`Corrections: ${details.inForce} of ${details.limit} in force on ${details.definition.type}  [${details.definition.id}]`);
        console.error(`Page: ${details.page}`);
      }
      if (err.code === 'OUTCOMES_FULL' && details.count !== undefined) console.error(`Outcomes: ${details.count} of ${details.limit} on this output`);
      if (details.corrections?.length) console.error(`Not in force: ${details.corrections.join(', ')}`);
      const reviewer = details.reviewer !== undefined || err.code !== 'REVIEW_NOT_YOURS' ? details.reviewer : answer?.reviewer;
      if (reviewer !== undefined) console.error(`Reviewer: ${reviewer ? principalWho(reviewer) : 'any person who can edit tasks'}`);
      const status = details.status ?? answer?.status;
      if (status) console.error(`Status: ${status}`);
      if (details.latestRound !== undefined) console.error(`Latest round: ${details.latestRound ? `${details.latestRound.number} · ${verdictWords(details.latestRound.verdict)}` : 'none (never submitted)'}`);
      // Who the task waits on and what the caller can do now: details, printed in every mode.
      if (answer) for (const line of taskAnswerLines(answer)) console.error(line);
      if (err.code === 'RATE_LIMITED' && details.retryAfterSeconds !== undefined) console.error(`Retry after: ${details.retryAfterSeconds} s`);
      if (details.used !== undefined && details.limit !== undefined) console.error(`Workspaces: ${details.used} of ${details.limit}${details.plan ? ` (${details.plan})` : ''}`);
      if (err.code === 'INVALID_ASSIGNEE' || err.code === 'INVALID_REVIEWER') {
        const named = (details.candidates ?? []) as PrincipalCandidateDetails[];
        if (named.length) console.error(`Candidates: ${named.map(principalCandidateWords).join(', ')}`);
      } else {
        for (const candidate of (details.candidates ?? []) as WorkspaceCandidateDetails[]) {
          const home = candidate.home === 'personal' ? 'personal' : `team ${candidate.home.team}`;
          console.error(`Candidate: ${candidate.id}  ${home}  ${candidate.name}`);
        }
      }
    }
  }

  // The next step, on stderr whether or not it is a terminal (agents read piped stderr), in every
  // output mode: stdout stays the command's data.
  const hint = errorHint(err);
  if (hint) console.error(`Hint: ${hint}`);

  process.exit(1);
}

/** One principal a refusal offers, as the value to send: `agent:<handle> (name)`, `me (name)`, `@alias` or the account id. */
function principalCandidateWords(candidate: PrincipalCandidateDetails): string {
  if ('me' in candidate) return `me (${candidate.name})`;
  if ('handle' in candidate) return `agent:${candidate.handle}${candidate.name ? ` (${candidate.name})` : ''}`;
  return candidate.alias ? `@${candidate.alias}` : candidate.id;
}

/**
 * A guest's `ACTIONS_LIMIT_REACHED` carries no numbers, so it is told apart by their absence. It names
 * no command: `rip actions` reads the caller's own account, not the owner's whose month ran out.
 */
export const ACTIONS_GUEST_HINT = 'Nothing was changed. Reading still works. Tell your person.';

/** The hint for a failure: the command's own, else the code's. */
function errorHint(err: CliError): string | undefined {
  if (err.hint) return err.hint;
  if (err.code === 'ACTIONS_LIMIT_REACHED' && !err.details) return ACTIONS_GUEST_HINT;
  return ERROR_HINTS[err.code];
}

export function wrapCommand<T extends (...args: any[]) => Promise<void>>(fn: T): T {
  const wrapped = async (...args: any[]) => {
    try {
      await fn(...args);
    } catch (err) {
      outputError(toCliError(err));
    }
  };
  return wrapped as unknown as T;
}

export const ERROR_HINTS: Record<string, string> = {
  NO_API_KEY: 'Sign in with your email: `rip auth login --email <your email>`.',
  UNAUTHORIZED: 'A key stops working when it is revoked (`rip auth keys revoke`, the dashboard) or replaced by a newer sign-in on this machine.',
  NO_IDENTITY: 'Sign in with your email: `rip auth login --email <your email>`.',
  IDENTITY_NOT_FOUND: 'Run `rip account list` to see available agents.',
  AMBIGUOUS_IDENTITY: 'Run as `rip --agent <your name> …` (`rip account list` shows the names), or make one the default for plain `rip`: `rip account use <name>`. Old skill stubs that pin `--agent <account id>`: run `rip --agent <your name> skill install --target claude|agents` for each folder that has them (`~/.claude/skills`, `~/.agents/skills`).',
  NAME_TAKEN: 'Each agent on this computer needs its own name: pick another (`rip account list` shows the names in use).',
  ENV_KEY_ADD: 'Unset TOKENRIP_API_KEY to add a sign-in beside a stored one; a key for a host\'s vault is `rip auth keys create --name <name>`.',
  LAST_IDENTITY: 'Sign in to another account first with `rip auth login --email <your email>`.',
  NETWORK_ERROR: 'Check your connection. Run `rip config show` to verify the API URL.',
  TIMEOUT: 'Inspect the operation outcome before repeating a write; the server may have committed it.',
  FILE_NOT_FOUND: 'Check the file path and try again.',
  INVALID_TYPE: 'Valid types depend on the command; for artifacts they include markdown, html, chart, code, text, json, csv, and table.',
  INVALID_JSON: 'Check quoting and make sure the value is valid JSON.',
  INVALID_DURATION: 'Use formats like 30m, 1h, or 7d.',
  INVALID_REF: 'Use a full URL or an artifact UUID.',
  AUTH_FAILED: 'Could not create API key. Is the server running?',
  INVALID_CODE: 'Codes last 10 minutes and work once. Request a new one: `rip auth login --email <your email>`, or ask a connected agent to run `rip auth code`.',
  CODE_RECENTLY_SENT: 'A code was sent less than a minute ago. Check the inbox (and the spam folder) before asking again.',
  SIGN_IN_LOCKED: 'Too many wrong codes for this email. Wait until the time in the message, then request a new code.',
  NO_LOCAL_KEYPAIR: 'Email sign-in needs no keypair. To use this account elsewhere, sign in there or connect it with `rip auth code`.',
  RUN_KEY_EXPIRED: 'Get a new code from your key sign-in page and sign in again.',
  RUN_KEY_FORBIDDEN: 'Run keys cannot manage keys; ask the person to use the Agents page.',
  KEY_ACCESS_LIMITED: "Ask your person to change this agent's access on the Agents page; retrying will not help.",
  NO_OPERATOR: 'This account is not linked to a verified person. Sign in by email instead (`rip auth login --email <your email>`), or link this agent with `rip operator-link`.',
  INVALID_AGENT_ID: 'Agent IDs start with rip1. Example: rip1x9a2f...',
  INVALID_OUTPUT_FORMAT: 'Valid values are "json" and "human".',
  DELETED: 'The item is in the trash. If you deleted it (or may delete it), bring it back with `rip trash restore <id>`; `rip trash list` shows the entry.',
  WORKSPACE_DELETED: 'The workspace is in the trash. A workspace admin can bring it back, with everything in it, using `rip trash restore <workspace-id>`.',
  WHY_REQUIRED: 'Add --why "<what the person is trying to accomplish>" or set TOKENRIP_WHY. If your rip has no --why flag, run `rip self-update`.',
  TASK_IN_REVIEW: 'The task waits for a decision: nothing starts or completes it (its reviewer and assignee can still change with `rip task update`). If it is your submission, stop here: an approved round finishes the task (`rip task show <id>` says how it was decided); a sent-back one comes back to you, and `rip workspace load` lists it under Waiting on you: change it as the comment says and submit again; a cancelled one is over. To withdraw your own submission, `rip task stop <id>` (back to To do) or `rip task cancel <id>`. If it is someone else\'s, leave it to its reviewer.',
  TASK_NOT_IN_REVIEW: 'There is nothing to decide: its latest round was decided already (Latest round above) or it was never submitted. `rip task show <id>` shows where it stands.',
  REVIEW_NOT_YOURS: 'Decide only reviews addressed to you: `rip task list --workspace-id <ws> --reviewer me`. A person decides theirs in the dashboard; never decide your own submission.',
  INVALID_ASSIGNEE: 'Name someone who can edit tasks in this workspace: me (you), a person (account id, alias or @alias), or an agent as agent:me, agent:<name> (your own agents), agent:<key id> or agent:<handle> (from `rip workspace load`). Reason says why this one was refused; Candidates lists whom you can name.',
  INVALID_REVIEWER: 'Name someone who can edit tasks in this workspace: me, a person (account id, alias or @alias), or an agent as agent:me, agent:<name> (your own agents), agent:<key id> or agent:<handle> (from `rip workspace load`); Reason says why this one was refused and Candidates lists whom you can name. The reviewer may be the assignee, but never the one who submitted: not yourself on your own submission, and not the open round\'s submitter when you re-address a review with `rip task update --reviewer`. When submitting, omit --reviewer to ask your own person, or name the reviewer the task already has.',
  TOO_MANY_SUBMISSIONS: 'You have 200 submissions waiting In review in this workspace. Wait for decisions, or withdraw some with `rip task stop <id>`, before submitting more.',
  TOO_MANY_ROUNDS: 'The task has had 50 review rounds, the most a task holds. Finish it as it stands, or create a new task for the rest.',
  TASK_NOT_DONE: 'A later result goes on a Done task. To finish this one, `rip task done <id> --result-text "…"`; a failed task waits on a person, who retries or cancels it.',
  TASK_FAILED: 'The task failed and waits on a person, who retries or cancels it in Tokenrip; no agent works on it until then. Its result says what went wrong; tell your person if they have not seen it.',
  OUTPUT_EXISTS: 'Another output that is not failed holds this key here: it was claimed or sent, so do not send again. If its claim is stuck, settle it with `rip output update <id> --status sent|failed`.',
  OUTPUT_SETTLED: 'Only an output still sending is settled; a sent or failed output does not change. Record a new output instead.',
  OUTPUT_NOT_SENT: 'Nothing was recorded: only a sent output takes outcomes. A claim (sending) is settled first, `rip output update <id> --status sent` once it went out; a failed one did not go out.',
  OUTCOMES_FULL: 'Nothing was recorded: an output holds at most 50 outcomes. Record points worth comparing (likes.7d, likes.28d), not a daily series; keep a series in a table.',
  CORRECTIONS_FULL: 'Nothing was recorded. Make room on the definition first: accept the updated instructions that may wait on its page, include some in new instructions (`rip definition update <definition> --instructions-file <file> --includes <id> --expected-revision <n> --why "…"`), or retire one (`rip correction retire <id> --why "…"`); `rip correction list <definition>` lists those in force. Then add this again. On a decision (`rip task decide --correction`) nothing was decided: send the decision again without --correction.',
  CORRECTION_NOT_FOUND: 'No correction you can read has that id: `rip correction list <definition>` lists them by id (`--retired` the retired ones).',
  CORRECTION_NOT_IN_FORCE: 'Nothing was saved. `rip definition show <definition>` lists the corrections in force: name with --includes only those the new text works in.',
  NO_LIVE_DEFINITION: 'Nothing was decided. Send the decision again without --correction. To keep the point for every task of a type, define the type first (`rip definition create <type> --workspace-id <ws>`), then `rip correction add`.',
  DEFINITION_ARCHIVED: 'Nothing was recorded. Restore the definition first (`rip definition update <definition> --restore --expected-revision <n> --why "…"`), or record it on a live one; on a decision, send it again without --correction.',
  DEFINITION_TYPE_TAKEN: 'This type already has a task definition here, an archived one included: change that one with `rip definition update <type> --workspace-id <ws> --expected-revision <n>` (`--restore` brings back an archived one; `rip definition list --workspace-id <ws> --archived` lists them).',
  TRIGGER_EXISTS: 'A task definition has one trigger per when: the one named above holds it. A trigger is never edited; turn it on or off with `rip trigger on <id> --why "…"` or `rip trigger off <id> --why "…"` (`rip trigger list --workspace-id <ws> --definition <type>` lists them).',
  TRIGGER_NOT_FOUND: 'No trigger you can read has that id: `rip trigger list --workspace-id <ws>` lists them.',
  DEFINITION_NOT_FOUND: 'No task definition you can read matches: name it by its id, or by its type with --workspace-id. `rip definition list --workspace-id <ws>` lists them.',
  REVIEW_OFF_FORBIDDEN: 'Only a workspace admin, signed in to the dashboard in their own browser, turns review off or archives a reviewed definition. Give your person the page in the message.',
  REVIEW_REQUIRED: 'This task\'s type is reviewed (its task definition requires it). If you did the work, an agent finishes it only after a person approves a round: `rip task submit <id> --draft "…"` with what you did; the approval finishes it. If you were asked to review it, only a person approves it (reviewer says who: your own person; a workspace admin can too): you may send it back (`rip task decide <id> --send-back --comment "…" --expected-revision <n>`). A new report of this type is refused too: submit it, or report it without --type.',
  VERSION_IN_USE: "A task's review round uses this version, so it is kept while that task exists. Delete another version; `rip task show <task> --round <round>` shows the round.",
  WORKSPACE_BUSY: 'Wait a moment and run it again; nothing was changed.',
  WORKSPACE_PAGE_UNACKNOWLEDGED: 'Acknowledge the page you were given with `rip workspace ack <workspace> --delivery-token <token>`, or re-read it with `rip workspace changes <workspace> --delivery-token <token>`. An unacknowledged page lapses after 10 minutes.',
  AMBIGUOUS_REFERENCE: 'Name it by its id.',
  MAINTENANCE: 'Tokenrip is paused for maintenance. Nothing was changed. Run the command again after the time in the message.',
  RATE_LIMITED: 'That request changed nothing. Wait (see Retry after, when shown), then run the command again. If this comes from a loop, slow it down.',
  SERVER_BUSY: 'Tokenrip is busy. That request changed nothing. Wait a few seconds, then run the command again. If this comes from a loop, slow it down.',
  WORKSPACE_LIMIT_REACHED: 'A team-owned workspace needs a paid plan: tell your person. Otherwise the owner is at its maximum: delete a workspace to make room.',
  TEAM_HAS_PLAN: "Cancel the team's plan in Billing first.",
  STORAGE_LIMIT_REACHED: 'Nothing was stored. Tell your person, and do not delete anything on your own. Whoever pays (your account, your team, or the workspace\'s owner) can free space (`rip storage` shows what your account or team holds; deleted files count until their trash is emptied, `rip trash purge --all`, with `--team <slug>` for a team\'s or `--workspace-id <id>` for files deleted inside a workspace; `rip artifact prune-versions <id>` clears old versions) or move growing records into a table.',
  ACTIONS_LIMIT_REACHED: 'Nothing was changed. Reading still works. Tell your person: `rip actions` shows your account\'s count and reset, with `--team <slug>` for a team\'s.',
  MAILBOX_CODE_INVALID: 'Use the six-digit code from the latest confirmation email: `rip notify mailbox --code <code>`. Five wrong codes end it; then set the address again.',
  MAILBOX_CODE_EXPIRED: 'The code lasted 30 minutes or five tries. Set the address again for a new one: `rip notify mailbox <address>`.',
  MAILBOX_NOT_PENDING: 'No code is waiting. Set the address first (`rip notify mailbox <address>`), then confirm with the emailed code; `rip notify` shows the mailbox.',
  ENDPOINT_NOT_SET: 'This agent has no endpoint. Register one first: `rip notify endpoint set <address> --header-env <VAR>`; `rip notify` shows how this agent is reached.',
  ENDPOINT_ADDRESS_NOT_ALLOWED: 'Nothing was stored. Use a public https address whose name resolves to public addresses only, then set it again.',
  NO_TABLE_KEY: 'An upsert matches on the table\'s key, and this table has none: append without --upsert, or mark one column unique: true in its schema (rip artifact patch --metadata).',
  DUPLICATE_UNIQUE_VALUE: 'Nothing was written: the table\'s key column already holds this value, or the call repeats it. Change or remove the repeated value; to update a stored row instead, append with `--upsert` (it matches on the key).',
};
