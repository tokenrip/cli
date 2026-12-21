import { CliError, placeWords, toCliError, type CliProblem, type DomainErrorDetails, type EntryRemovalDetails, type ItemCandidateDetails, type PlaybookCandidateDetails, type PlaybookRefDetails, type PlaybookWorkspaceDetails, type PrincipalCandidateDetails, type TaskAnswerDetails, type WorkspaceCandidateDetails } from './errors.js';
import { choiceWords, formatReadable, playbookName, principalWho, taskAnswerLines, taskHolderLine, terminalText, verdictWords, type Formatter } from './formatters.js';

/** The option of the running command that fills an API input (`optionFor`, `usage.ts`); a library caller has none. */
let optionOf: (field: string, path?: string, place?: string) => string | undefined = () => undefined;

/** Name refused inputs by the options of the command that runs (`cli.ts`, before its action). */
export function setOptionNames(find: typeof optionOf): void {
  optionOf = find;
}

/**
 * A refused input in the words typed: the option that fills it, else the API's name for it, and the place below it
 * ({@link placeWords}). With no field, the place alone. A place holds a column's name, so it is cleaned for the terminal.
 */
function inputWords(code: string, details: DomainErrorDetails): string | undefined {
  const { field, path } = details;
  const place = placeWords(code, details);
  const words = field === undefined ? place : optionOf(field, path, place) ?? `${field}${place ? ` (${place})` : ''}`;
  return words && terminalText(words);
}

let forceJson = false;
/** The output format the config file names, when it names one. */
let configFormat: unknown;

export function setForceJson(value: boolean): void {
  forceJson = value;
}

export function setConfigFormat(value: unknown): void {
  configFormat = value;
}

function isJsonMode(): boolean {
  if (forceJson) return true;
  if (process.env.TOKENRIP_OUTPUT === 'json') return true;
  if (process.env.TOKENRIP_OUTPUT === 'human') return false;
  return configFormat === 'json';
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

/** What a refusal's `available` lists, by its code: a filter's declared values, else a table's columns. */
function availableLabel(code: string): string {
  return code === 'INVALID_FILTER' ? 'Declared values' : 'Available columns';
}

/** A workspace as a playbook refusal names it: "Content (content)", its name cleaned for the terminal. */
function playbookWorkspaceWords(ws: PlaybookWorkspaceDetails): string {
  const name = terminalText(ws.name).trim();
  return name ? `${name} (${ws.slug})` : ws.slug;
}

/** A playbook a refusal names: "Write a blog post  [<id>]", with archived and its workspace when sent. */
function playbookRefWords(p: PlaybookRefDetails): string {
  return `${playbookName(p.name)}  [${p.id}]${p.archived ? '  archived' : ''}${p.workspace ? `, in ${playbookWorkspaceWords(p.workspace)}` : ''}`;
}

/** The lines a playbook miss or ambiguity prints (playbooks plan P4): its workspace, each candidate by id and name, and the list read for the rest. */
function playbookChoiceLines(details: DomainErrorDetails): string[] {
  const lines: string[] = [];
  if (details.workspace) lines.push(`Workspace: ${playbookWorkspaceWords(details.workspace)}  [${details.workspace.id}]`);
  for (const c of (details.candidates ?? []) as PlaybookCandidateDetails[]) {
    const where = details.workspace?.id === c.workspace.id ? '' : `  in ${playbookWorkspaceWords(c.workspace)}`;
    lines.push(`Candidate: ${c.id}  ${playbookName(c.name)}${c.shorthand ? `  (shorthand ${terminalText(c.shorthand)})` : ''}${where}${c.archived ? ', archived' : ''}`);
  }
  if (details.list) {
    const flags = [`--workspace-id ${details.list.workspaceId}`,
      // The reference as the server spells it back: free text, cleaned for the terminal before it is quoted.
      ...(details.list.q !== null ? [`--search ${shellWord(terminalText(details.list.q))}`] : []),
      ...(details.list.archived !== 'live' ? [`--archived ${details.list.archived}`] : [])];
    lines.push(`${details.more ? 'More' : 'List'}: rip playbook list ${flags.join(' ')}`);
  } else if (details.more) lines.push('More: name the workspace (--workspace-id) to see the rest');
  return lines;
}

/** A value as one shell word: as it is when it needs no quoting, else single-quoted. */
function shellWord(value: string): string {
  return /^[A-Za-z0-9_./:@-]+$/.test(value) ? value : `'${value.replaceAll("'", "'\"'\"'")}'`;
}

export function outputError(err: CliError): never {
  if (isJsonMode()) {
    console.log(JSON.stringify({
      ok: false, error: err.code, message: err.message,
      ...(err.details ? { details: err.details } : {}),
      ...(err.errors ? { errors: err.errors } : {}),
      ...(err.moreErrors ? { moreErrors: err.moreErrors } : {}),
      ...(err.partial ? { partial: err.partial } : {}),
    }));
  } else if (err.errors?.length) {
    printProblems(err, err.errors);
  } else {
    // The server's message can spell back free text a member chose (a playbook's name): cleaned for the
    // terminal, its lines kept; --json prints it as sent.
    console.error(`Error [${err.code}]: ${terminalText(err.message, true)}`);
    const details = err.details;
    if (details && !Array.isArray(details) && ('elapsedMs' in details || 'timeoutMs' in details || 'transportCode' in details || 'responseReceived' in details)) {
      if (details.elapsedMs !== undefined) console.error(`Elapsed: ${Math.round(details.elapsedMs)} ms`);
      if (details.timeoutMs !== undefined) console.error(`Configured timeout: ${details.timeoutMs} ms`);
      if (details.transportCode) console.error(`Transport code: ${details.transportCode}`);
      if (details.responseReceived !== undefined) console.error(`HTTP response received: ${details.responseReceived ? 'yes' : 'no'}`);
      if (details.httpStatus !== undefined) console.error(`HTTP status: ${details.httpStatus}`);
    } else if (details && !Array.isArray(details)) {
      printDetails(err.code, details, (line) => console.error(line));
    }
  }

  // The next step, on stderr whether or not it is a terminal (agents read piped stderr), in every
  // output mode: stdout stays the command's data.
  // The command's own hint stands for the first problem's (the refusal's code and details are that one's).
  const others = (err.errors ?? []).slice(1).map(({ code, message, ...details }) => err.hints?.[code] ?? errorHint(new CliError(code, message, details)));
  const hints = [errorHint(err), ...others];
  for (const hint of new Set(hints)) if (hint) console.error(`Hint: ${hint}`);

  process.exit(1);
}

/**
 * One line for each detail of a refusal, as `--json` carries them. In a list of problems (`listed`) the
 * input stands before the message, so no line repeats it.
 */
function printDetails(code: string, details: DomainErrorDetails, write: (line: string) => void, listed = false): void {
  // Every detail passes here: text another account chose reaches the terminal with no control character and no line break.
  const print = (line: string): void => write(terminalText(line));
  if (details.currentVersionId) print(`Current version: ${details.currentVersionId}`);
  if (code === 'CONFLICT' && details.current) print(`Current version: v${details.current.number}`);
  if (details.currentRevision) print(`Current revision: ${details.currentRevision}`);
  if (details.currentWorkspaceRevision) print(`Current workspace revision: ${details.currentWorkspaceRevision}`);
  if (details.currentTableRevision) print(`Current table revision: ${details.currentTableRevision}`);
  if ((code === 'TOO_MANY_ROWS' || code === 'ROWS_TOO_LARGE') && details.actual !== undefined) {
    print(`Limit: ${details.limit} ${code === 'TOO_MANY_ROWS' ? 'rows' : 'bytes of row values'} per call (sent ${details.actual})`);
  }
  if (code === 'CONFLICT') print('Read the current resource and reconcile your changes before another write.');
  // The server's message names the read that supplies the token; the line adds the field and its flag.
  if (!listed && code === 'PRECONDITION_REQUIRED' && details.field) {
    const option = optionOf(details.field, details.path);
    print(`Required field: ${details.field}${option ? ` (${option})` : ''}.`);
  }
  // Any refusal naming its input (self-describing responses M2); a precondition and a scope keep their own line.
  if (!listed && details.field && !requiredField(code, details.field)) print(`Field: ${inputWords(code, details)}`);
  if (details.available) print(`${availableLabel(code)}: ${details.available.join(', ') || '(none)'}${details.availableTruncated ? " (more in the table's schema)" : ''}`);
  if (typeof details.column === 'number') print(`Header column ${details.column}`);
  if (!listed && code === 'INVALID_SCOPE' && details.field === 'workspaceId') print(`Required field: ${inputWords(code, details)}. Supply the workspace identity or omit workspace-only fields.`);
  if (details.reason) print(`Reason: ${details.reason}`);
  // Playbooks plan P4: the other input of a call in two workspaces, and a reference that changed under the lock.
  if (details.other) print(`Other input: ${details.other} (in another workspace)`);
  if (details.resolved && details.now && typeof details.now === 'object') {
    print(`Named then: ${playbookName(details.resolved.name)}  [${details.resolved.id}]`);
    print(`Names now:  ${playbookName(details.now.name)}  [${details.now.id}]`);
  }
  // A decision the open round does not take (agent requests to a person plan M6): what it asks, and the
  // question's choices numbered as --option takes them, printed without their control characters.
  if (details.asks) print(`Round asks: ${details.asks === 'answer' ? 'an answer to a question' : 'approval of a draft'}`);
  if (details.options) print(details.options.length ? 'Choices:' : 'Choices: none');
  for (const option of details.options ?? []) print(`  ${choiceWords(option)}`);
  // A time not after now (task scheduling plan M8): the server's clock it was compared with.
  if (typeof details.now === 'string') print(`Now: ${details.now}`);
  if (code === 'VERSION_IN_USE' && details.task) print(`In use by: task ${details.task}, round ${details.round}`);
  // A refused task move's answer (`task`, an object; `VERSION_IN_USE` carries a task id there). Its
  // holder, reviewer and status are the ones printed when it has them; the top-level fields an
  // older server sends (window task-refusal-flat-fields-window) are the fallback, so none prints twice.
  const answer: TaskAnswerDetails | undefined = details.task && typeof details.task === 'object' ? details.task : undefined;
  const holder = answer && 'holder' in answer ? answer.holder : details.holder;
  if (holder) print(`Held by: ${taskHolderLine(holder)}`);
  // A write needs its why: the command prints with the placeholder, as moveCommands prints a move's.
  if (details.trigger) print(`Trigger:   ${details.trigger.id} (${details.trigger.on ? 'on): nothing to add' : `off): rip trigger on ${details.trigger.id} --why "…"`}`);
  if (details.output) print(`Held by output: ${details.output.id} (${details.output.kind}, ${details.output.status}${details.output.ref ? `, ${details.output.ref}` : ''})`);
  // Corrections and outcomes plan M12: a full playbook with its page, a full output, a fold naming corrections not in force.
  if (code === 'CORRECTIONS_FULL' && details.playbook) {
    print(`Corrections: ${details.inForce} of ${details.limit} in force on ${playbookName(details.playbook.name)}  [${details.playbook.id}]`);
    print(`Page: ${details.page}`);
  }
  // Playbooks plan P4: the playbook holding a name, an archived one, or the reviewed one a refusal is about.
  if (code === 'PLAYBOOK_NAME_TAKEN' && details.playbook) print(`Held by: ${playbookRefWords(details.playbook)}`);
  else if (code !== 'CORRECTIONS_FULL' && details.playbook) print(`Playbook: ${playbookRefWords(details.playbook)}`);
  if (code === 'OUTCOMES_FULL' && details.count !== undefined) print(`Outcomes: ${details.count} of ${details.limit} on this output`);
  if (details.corrections?.length) print(`Not in force: ${details.corrections.join(', ')}`);
  // Lists plan M10: the entries a call named that are not there or not open, and who removed one.
  if (details.entryIds?.length) print(`${code === 'INVALID_FROM_ENTRIES' ? "Not entries of the task's workspace" : 'Not entries of this list'}: ${details.entryIds.join(', ')}`);
  for (const entry of details.entries ?? []) print(`Not open: ${entry.id}, ${entryRemovalWords(entry)}`);
  if (details.removedBy && details.removedAt) print(`Removed: ${entryRemovalWords({ removedBy: details.removedBy, removedAt: details.removedAt, taskId: details.taskId })}`);
  // Named threads and mentions plan M12: the thread holding a name, the workspace's named threads, the cap, and what a thread with no name belongs to.
  if (code === 'THREAD_EXISTS' && details.id) {
    print(`Held by: thread ${details.id}${details.inTrash && details.purgeAt ? `, in the trash until ${details.purgeAt}, when it is purged and the name is free` : ''}`);
  } else if (details.inTrash && details.purgeAt) print(`Held by: a list in the trash until ${details.purgeAt}, when it is purged and the name is free`);
  // File names plan M5: the file holding a name, by its name and id (by its id alone when its name did not cross).
  if (code === 'NAME_TAKEN' && details.id) print(`Held by: ${details.name ? `${details.name}  [${details.id}]` : `file ${details.id}`}`);
  if (details.threads) print(`Threads: ${details.threads.length ? details.threads.join(', ') : '(none: the workspace has no named threads)'}`);
  if (code === 'THREAD_LIMIT' && details.limit !== undefined) print(`Limit: ${details.limit} named threads in a workspace; one in the trash does not count`);
  if (details.belongsTo) print(`Belongs to: ${details.belongsTo === 'task' ? (details.taskId ? `task ${details.taskId}` : 'a task') : 'the workspace: it is the workspace thread'}`);
  const reviewer = details.reviewer !== undefined || code !== 'REVIEW_NOT_YOURS' ? details.reviewer : answer?.reviewer;
  if (reviewer !== undefined) print(`Reviewer: ${reviewer ? principalWho(reviewer) : 'any person who can edit tasks'}`);
  const status = details.status ?? answer?.status;
  if (status) print(`Status: ${status}`);
  // A Scheduled task's answer (task scheduling plan M8): when it becomes To do.
  if (answer?.scheduledFor) print(`Scheduled: ${answer.scheduledFor}`);
  if (details.latestRound !== undefined) print(`Latest round: ${details.latestRound ? `${details.latestRound.number} · ${verdictWords(details.latestRound.verdict)}` : 'none (never submitted)'}`);
  // Who the task waits on and what the caller can do now: details, printed in every mode.
  if (answer) for (const line of taskAnswerLines(answer)) print(line);
  if (code === 'RATE_LIMITED' && details.retryAfterSeconds !== undefined) print(`Retry after: ${details.retryAfterSeconds} s`);
  if (details.used !== undefined && details.limit !== undefined) print(`Workspaces: ${details.used} of ${details.limit}${details.plan ? ` (${details.plan})` : ''}`);
  if (code === 'INVALID_ASSIGNEE' || code === 'INVALID_REVIEWER') {
    const named = (details.candidates ?? []) as PrincipalCandidateDetails[];
    if (named.length) print(`Candidates: ${named.map(principalCandidateWords).join(', ')}`);
  } else if (code === 'PLAYBOOK_NOT_FOUND' || isPlaybookChoices(details)) {
    for (const line of playbookChoiceLines(details)) print(line);
  } else {
    for (const candidate of (details.candidates ?? []) as Array<WorkspaceCandidateDetails | ItemCandidateDetails>) {
      if (!('slug' in candidate)) {
        // A links read's candidate names its kind and folder too: the repair needs both.
        const kind = candidate.kind ? `  ${candidate.kind}` : '';
        const folder = candidate.folder === undefined ? '' : `  ${candidate.folder === null ? '(unfiled)' : `in ${terminalText(candidate.folder)}`}`;
        print(`Candidate: ${candidate.id}${kind}  ${candidate.title == null ? 'Untitled' : terminalText(candidate.title)}${folder}`);
        continue;
      }
      // An ambiguous slug's workspaces say whose each is; a WORKSPACE_REQUIRED's give the slug to send.
      if (!candidate.home) {
        print(`Candidate: ${candidate.id}  ${candidate.slug}  ${candidate.name}`);
        continue;
      }
      const home = candidate.home === 'personal' ? 'personal' : `team ${candidate.home.team}`;
      print(`Candidate: ${candidate.id}  ${home}  ${candidate.name}`);
    }
    if (details.candidatesTruncated) print('More workspaces than listed: rip workspace list');
  }
}

/**
 * Several problems, each on its own line under the refusal's heading: the option that fills the input,
 * what is wrong, then its details. What the server closes a message with follows the list.
 */
function printProblems(err: CliError, problems: readonly CliProblem[]): void {
  const [heading, ...closing] = terminalText(err.message, true).split('\n');
  console.error(`Error [${err.code}]: ${heading}`);
  for (const { code, message, ...details } of problems) {
    const input = inputWords(code, details);
    console.error(`  ${input ? `${input}  ` : ''}${terminalText(message, true).replaceAll('\n', '\n  ')}`);
    printDetails(code, details, (line) => console.error(`    ${line}`), true);
  }
  if (err.moreErrors) console.error(`  and ${err.moreErrors} more`);
  if (closing.length > 0) console.error(closing.join('\n'));
}

/** Whether a refusal's candidates are playbooks (an ambiguous playbook reference), told by their `workspace`. */
function isPlaybookChoices(details: DomainErrorDetails): boolean {
  return Array.isArray(details.candidates) && details.candidates.length > 0 && details.candidates.every((c) => 'workspace' in c);
}

/** Who removed an entry and when, and the task it became: `removed by ~alek at <time>; made into task <id>`. */
function entryRemovalWords(removal: Omit<EntryRemovalDetails, 'id'>): string {
  return `removed by ${principalWho(removal.removedBy)} at ${removal.removedAt}${removal.taskId ? `; made into task ${removal.taskId}` : ''}`;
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
export const ACTIONS_GUEST_HINT = 'Nothing was changed. Reading still works.';

/**
 * A `RATE_LIMITED` that names no wait (no `Retry-After`, no `retryAfterSeconds`): an invite's resend
 * limit, or a person's paused invite emails. "Wait, then run it again" could contradict its message, which
 * says what to do instead (share the invite link, write to support).
 */
export const RATE_LIMITED_WAITLESS_HINT = 'That request changed nothing. The message says what to do next.';

/**
 * A `THREAD_NOT_FOUND` on `id` (named threads and mentions plan M12): `rip thread update`, `rip thread
 * delete` or a restore named an id no thread the caller can read has. The code's own hint is for a
 * thread named by name or id (`field: thread`: a message's --thread, a follow).
 */
export const THREAD_NOT_FOUND_ID_HINT = '`rip thread list <workspace>` lists the named threads by id; `rip trash list --workspace-id <workspace>` lists those in the trash.';

/**
 * The server's `NAME_TAKEN` (file names plan M5): a file's name its folder holds, refused on `field: 'name'`
 * when the caller gave the name, or with no field when Tokenrip chose it and every numbered name after it
 * is held too; either way its details name the holder. The CLI's own `NAME_TAKEN` (a sign-in name here)
 * never has details, and keeps `ERROR_HINTS.NAME_TAKEN`. Said without `Held by`, which a malformed holder
 * leaves out.
 */
export const FILE_NAME_TAKEN_HINT = "A file's name is unique in its folder, ignoring capitals. Update the file that holds it (`rip artifact update <id> <file>`), or choose another name with --name.";

/** An ambiguous playbook reference: the Candidate lines name each by id. */
export const PLAYBOOK_AMBIGUOUS_HINT = 'Name the playbook by its id: a Candidate line above.';

/** The hint for a failure: the command's own, else the code's. */
function errorHint(err: CliError): string | undefined {
  if (err.hint) return err.hint;
  if (err.hints?.[err.code]) return err.hints[err.code];
  if (err.code === 'ACTIONS_LIMIT_REACHED' && !err.details) return ACTIONS_GUEST_HINT;
  if (err.code === 'RATE_LIMITED' && (!err.details || Array.isArray(err.details) || err.details.retryAfterSeconds === undefined)) return RATE_LIMITED_WAITLESS_HINT;
  if (err.code === 'THREAD_NOT_FOUND' && err.details && !Array.isArray(err.details) && err.details.field === 'id') return THREAD_NOT_FOUND_ID_HINT;
  if (err.code === 'NAME_TAKEN' && err.details && !Array.isArray(err.details) && (err.details.field === 'name' || err.details.id || err.details.name)) return FILE_NAME_TAKEN_HINT;
  const details = err.details && !Array.isArray(err.details) ? err.details : undefined;
  // Playbooks plan P4: an ambiguous playbook, and the playbook holding a name, named by id in the command to run.
  if (err.code === 'AMBIGUOUS_REFERENCE' && details && isPlaybookChoices(details)) return PLAYBOOK_AMBIGUOUS_HINT;
  if (err.code === 'PLAYBOOK_NAME_TAKEN' && details?.playbook) {
    return details.playbook.archived
      ? `rip playbook update ${details.playbook.id} --restore --why "…" brings it back (its name with it); or choose another name.`
      : `Update that one (rip playbook update ${details.playbook.id} …), or choose another name.`;
  }
  if (err.code === 'PLAYBOOK_ARCHIVED' && details?.playbook) return `rip playbook update ${details.playbook.id} --restore --why "…" brings it back (no revision needed); or name a live playbook (rip playbook list).`;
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
  KEY_NAME_TAKEN: "A key's name is unique among the account's live keys, compared without case; `rip auth keys` lists the names in use.",
  ENV_KEY_ADD: 'Unset TOKENRIP_API_KEY to add a sign-in beside a stored one; a key for a host\'s vault is `rip auth keys create --name <name>`.',
  LAST_IDENTITY: 'Sign in to another account first with `rip auth login --email <your email>`.',
  NETWORK_ERROR: 'Check your connection. Run `rip config show` to verify the API URL.',
  TIMEOUT: 'Inspect the operation outcome before repeating a write; the server may have committed it.',
  FILE_NOT_FOUND: 'Check the file path and try again.',
  FILE_EXISTS: 'Give the path to save to with --output (`rip artifact download <id> --output <path>`).',
  INVALID_TYPE: 'Valid types depend on the command; for artifacts they include markdown, html, chart, code, text, json, csv, and table.',
  INVALID_JSON: 'Check quoting and make sure the value is valid JSON.',
  INVALID_REF: 'Use a full URL or an artifact UUID.',
  AUTH_FAILED: 'Could not create API key. Is the server running?',
  INVALID_CODE: 'Codes last 10 minutes and work once. A new one comes from `rip auth login --email <your email>`, or from a connected agent\'s `rip auth code`.',
  CODE_RECENTLY_SENT: 'A code was sent less than a minute ago. Check the inbox (and the spam folder) before asking again.',
  SIGN_IN_LOCKED: 'Too many wrong codes for this email. Wait until the time in the message, then request a new code.',
  NO_LOCAL_KEYPAIR: 'Email sign-in needs no keypair. To use this account elsewhere, sign in there or connect it with `rip auth code`.',
  RUN_KEY_EXPIRED: 'Get a new code from your key sign-in page and sign in again.',
  RUN_KEY_FORBIDDEN: 'A run key cannot manage keys; a lasting key with full access can, and so can the Agents page.',
  KEY_ACCESS_LIMITED: "The account's operator changes this agent's access on the Agents page; until then the same command is refused the same way.",
  GUEST_FORBIDDEN: "You are a guest in this workspace: only its owner, or a member of the team that owns it, can do this, so the same command is refused the same way.",
  NO_OPERATOR: "This account has no person with a proven email. Signing in with the person's email (`rip auth login --email <address>`) gives this agent a key on that person's own account: https://tokenrip.com/setup",
  INVALID_AGENT_ID: 'Agent IDs start with rip1. Example: rip1x9a2f...',
  INVALID_OUTPUT_FORMAT: 'Valid values are "json" and "human".',
  DELETED: 'The item is in the trash. If you deleted it (or may delete it), bring it back with `rip trash restore <id>`; `rip trash list` shows the entry.',
  WORKSPACE_DELETED: 'The workspace is in the trash. A workspace admin can bring it back, with everything in it, using `rip trash restore <workspace-id>`.',
  WHY_REQUIRED: 'Add --why "<the goal this change serves>" or set TOKENRIP_WHY. If your rip has no --why flag, run `rip self-update`.',
  TASK_IN_REVIEW: 'The task waits for a decision: nothing starts or completes it (its reviewer and assignee can still change with `rip task update`). On your own submission, an approved round finishes the task (`rip task show <id>` says how it was decided); a sent-back one comes back to you with its comment, and `rip workspace load` lists it under Waiting on you; a cancelled one is over. `rip task stop <id>` withdraws your own submission (back to To do), and `rip task cancel <id>` cancels the task. Someone else\'s is decided by its reviewer.',
  TASK_NOT_IN_REVIEW: 'There is nothing to decide: its latest round was decided already (Latest round above) or it was never submitted. `rip task show <id>` shows where it stands.',
  REVIEW_NOT_YOURS: 'An agent decides only a review addressed to it, never its own submission: `rip task list --workspace-id <ws> --reviewer me` lists the reviews addressed to this agent. A person decides reviews in the dashboard.',
  INVALID_ASSIGNEE: 'Name someone who can edit tasks in this workspace: me (you), a person (account id, alias or @alias), or an agent as agent:me, agent:<name> (your own agents), agent:<key id> or agent:<handle> (from `rip workspace load`: another person\'s agent by its handle). Reason says why this one was refused; Candidates lists whom you can name.',
  INVALID_REVIEWER: 'Name someone who can edit tasks in this workspace: me, a person (account id, alias or @alias), or an agent as agent:me, agent:<name> (your own agents), agent:<key id> or agent:<handle> (from `rip workspace load`: another person\'s agent by its handle); Reason says why this one was refused and Candidates lists whom you can name. The reviewer may be the assignee, but never the one who submitted: not yourself on your own submission, and not the open round\'s submitter when you re-address a review with `rip task update --reviewer`. Without --reviewer, a submission goes to the reviewer the task or its playbook names, else to the account\'s operator.',
  TOO_MANY_SUBMISSIONS: 'You have 200 submissions waiting In review in this workspace, so more are refused until one closes: a decision, a withdrawal (`rip task stop <id>`) or a cancel closes a submission.',
  TOO_MANY_ROUNDS: 'The task has had 50 review rounds, the most a task holds, so it takes no further submission; a new task takes one.',
  TASK_NOT_DONE: 'A later result goes on a Done task. To finish this one, `rip task done <id> --result "…"`; a failed task waits on a person, who retries or cancels it; a Scheduled task becomes To do at its time, or now with `rip task update <id> --no-scheduled-for`.',
  TASK_SCHEDULED: 'rip task update <id> --no-scheduled-for makes it To do now.',
  TASK_FAILED: 'The task failed and waits on a person, who retries or cancels it in Tokenrip; no agent works on it until then. Its result says what went wrong.',
  OUTPUT_EXISTS: 'Another output that is not failed holds this key here: it was claimed or sent, and the key stays held while it is. A stuck claim is settled with `rip output update <id> --status sent|failed`; another key records a new output.',
  OUTPUT_SETTLED: 'Only an output still sending is settled; a sent or failed output does not change. Record a new output instead.',
  OUTPUT_NOT_SENT: 'Nothing was recorded: only a sent output takes outcomes. A claim (sending) is settled first, `rip output update <id> --status sent` once it went out; a failed one did not go out.',
  OUTCOMES_FULL: 'Nothing was recorded: an output holds at most 50 outcomes. An outcome is one point, its window in its metric\'s name (likes.7d, likes.28d); a table holds a series.',
  CORRECTIONS_FULL: 'Nothing was recorded. Room comes from updated instructions that may wait on the playbook\'s page, which a person accepts there, from including some in new instructions (`rip playbook update <playbook> --instructions-file <file> --includes <id> --expected-revision <n> --why "…"`), or from retiring one (`rip correction retire <id> --why "…"`); `rip correction list <playbook>` lists those in force; then this can be added again. On a decision (`rip task decide --correction`) nothing was decided: send the decision again without --correction.',
  CORRECTION_NOT_FOUND: 'No correction you can read has that id: `rip correction list <playbook>` lists them by id (`--retired` the retired ones).',
  CORRECTION_NOT_IN_FORCE: 'Nothing was saved. `rip playbook show <playbook>` lists the corrections in force: name with --includes only those the new text works in.',
  NO_LIVE_PLAYBOOK: 'Nothing was decided. Send the decision again without --correction. To keep the point for every task of a kind, give the task a playbook first (`rip task update <id> --playbook <name|id> --why "…"`; `rip playbook create <name>` makes one), then `rip correction add`.',
  PLAYBOOK_ARCHIVED: 'An archived playbook takes no new work, rule or correction, and nothing was done. Restore it (`rip playbook update <id> --restore --why "…"`; no revision needed), or name a live one (`rip playbook list`).',
  PLAYBOOK_NAME_TAKEN: 'A playbook\'s name is unique in its workspace, ignoring case, archived ones included: Held by names the one that has it. Update that one (`rip playbook update <id>`; `--restore` brings back an archived one), or choose another name.',
  TRIGGER_EXISTS: 'A playbook has one rule per when: the one named above holds it. A rule\'s when is never edited; `rip trigger on <id> --why "…"` or `rip trigger off <id> --why "…"` switches it, and `rip trigger update <id> --delay <length> --why "…"` changes its delay (`rip trigger list --workspace-id <ws> --playbook <name|id>` lists them).',
  TRIGGER_NOT_FOUND: 'No trigger you can read has that id: `rip trigger list --workspace-id <ws>` lists them.',
  PLAYBOOK_NOT_FOUND: 'No playbook you can read matches: send the id of a Candidate line, or list them (the More or List line; `rip playbook list --workspace-id <ws>`). Without a Candidate line, name the workspace (--workspace-id) to see its playbooks.',
  REMOVED: 'That route was removed, and nothing was done: the message names what replaced it. An older CLI calls it: update with `rip update`.',
  REVIEW_OFF_FORBIDDEN: 'Only a workspace admin, signed in to the dashboard in their own browser, turns review off or archives a reviewed playbook; the message names the page where they do it.',
  REVIEW_REQUIRED: 'This task\'s playbook is reviewed (Playbook names it). If you did the work, an agent finishes it only after a person approves a round: `rip task submit <id> --draft "…"` with what you did; the approval finishes it. If you were asked to review it, only a person approves it (reviewer says who; a workspace admin can too): you may send it back (`rip task decide <id> --send-back --comment "…" --expected-revision <n>`). A new report under a reviewed playbook is refused too: submit it, or report it without --playbook.',
  VERSION_IN_USE: "A task's review round uses this version, so it is kept while that task exists. Delete another version; `rip task show <task> --round <round>` shows the round.",
  WORKSPACE_BUSY: 'Wait a moment and run it again; nothing was changed.',
  WORKSPACE_PAGE_UNACKNOWLEDGED: 'Acknowledge the page you were given with `rip workspace ack <workspace> --delivery-token <token>`, or re-read it with `rip workspace changes <workspace> --delivery-token <token>`. An unacknowledged page lapses after 10 minutes.',
  AMBIGUOUS_REFERENCE: 'Name it by its id.',
  PRECONDITION_REQUIRED: 'Send the option the refusal names; the read the message names returns its current value.',
  WORKSPACE_REQUIRED: 'No workspace was named, and none could be taken as the only one: --workspace-id takes the id or slug of a Candidate line (rip workspace list lists every workspace), or name a task whose workspace is meant (--parent-id on the task commands, --task on the output commands). No Candidate line: no workspace lets this key do this.',
  MAINTENANCE: 'Tokenrip is paused for maintenance. Nothing was changed. Run the command again after the time in the message.',
  RATE_LIMITED: 'That request changed nothing. Wait (see Retry after, when shown), then run the command again.',
  SERVER_BUSY: 'Tokenrip is busy. That request changed nothing. Wait a few seconds, then run the command again.',
  WORKSPACE_LIMIT_REACHED: 'A team-owned workspace needs the team on a paid plan. Otherwise the owner is at its maximum, and deleting a workspace makes room.',
  TEAM_HAS_PLAN: "The team's owner or an admin cancels its plan in Billing, in the dashboard; a cancelled plan counts until its period ends.",
  STORAGE_LIMIT_REACHED: 'Nothing was stored. Tokenrip deletes nothing to make room. Space comes back to whoever pays (your account, your team, or the workspace\'s owner) when files are deleted and the trash emptied, or history pruned: `rip storage` shows what your account or team holds; deleted files count until their trash is emptied (`rip trash purge --all`, with `--team <slug>` for a team\'s or `--workspace-id <id>` for files deleted inside a workspace); `rip artifact prune-versions <id>` clears old versions. A file whose history keeps versions stores each one whole.',
  ACTIONS_LIMIT_REACHED: 'Nothing was changed. Reading still works. `rip actions` shows your account\'s count and reset, with `--team <slug>` for a team\'s.',
  MAILBOX_CODE_INVALID: 'Use the six-digit code from the latest confirmation email: `rip notify mailbox --code <code>`. Five wrong codes end it; then set the address again.',
  MAILBOX_CODE_EXPIRED: 'The code lasted 30 minutes or five tries. Set the address again for a new one: `rip notify mailbox <address>`.',
  MAILBOX_NOT_PENDING: 'No code is waiting. Set the address first (`rip notify mailbox <address>`), then confirm with the emailed code; `rip notify` shows the mailbox.',
  ENDPOINT_NOT_SET: 'This agent has no endpoint. Register one first: `rip notify endpoint set <address> --header-env <VAR>`; `rip notify` shows how this agent is reached.',
  ENDPOINT_ADDRESS_NOT_ALLOWED: 'Nothing was stored. Use a public https address whose name resolves to public addresses only, then set it again.',
  NO_TABLE_KEY: 'An upsert matches on the table\'s key, and this table has none: append without --upsert, or mark one column unique: true in its schema (rip artifact patch --metadata).',
  THREAD_NOT_FOUND: '`rip thread list <workspace>` lists the named threads by name and id. The workspace thread is the one named by no thread at all: a message posted without --thread goes there, and `rip thread follow <workspace>` with no thread follows it.',
  THREAD_EXISTS: 'A thread\'s name is unique in its workspace, ignoring case and a leading #. Held by names the thread holding it: post there with `rip message post --workspace-id <ws> --thread <id> "…"`, bring it back from the trash with `rip trash restore <id>`, or create the thread under another name.',
  THREAD_LIMIT: 'Nothing was created. A thread in the trash does not count against the limit: `rip thread delete <id> --why "…"` moves one there, and `rip thread list <workspace>` lists them.',
  THREAD_NOT_NAMED: 'The workspace thread and a task\'s thread are never renamed or deleted, and a task\'s thread is never followed (its doer, reviewer and filer read it: an agent among them is told of its messages, a person finds them unread). `rip thread list <workspace>` lists the named threads; `rip thread follow <workspace>` follows the workspace thread.',
  DUPLICATE_UNIQUE_VALUE: 'Nothing was written: the table\'s key column already holds this value, or the call repeats it. Change or remove the repeated value; to update a stored row instead, append with `--upsert` (it matches on the key).',
};
