import { CliError, LAUNCH_OVER, neverReached, placeWords, REOPENED, START_FIRST, toCliError, type CliProblem, type DomainErrorDetails, type EntryRemovalDetails, type ItemCandidateDetails, type PlaybookCandidateDetails, type PlaybookRefDetails, type PlaybookWorkspaceDetails, type PrincipalCandidateDetails, type ReviewChange, type TaskAnswerDetails, type TaskDraftPartDetails, type WorkspaceCandidateDetails } from './errors.js';
import { choiceWords, draftPartWords, draftTargetFlag, draftTargetWords, formatReadable, playbookName, principalWho, stoppedWords, taskAnswerLines, taskHolderLine, taskStatusWord, terminalText, verdictWords, type Formatter } from './formatters.js';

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

/** Whether a success is printed as the JSON envelope (`--json`, `TOKENRIP_OUTPUT`, the config file). */
export function isJsonMode(): boolean {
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

/** Who holds the task a refusal is about: the task's answer's, else the top-level one an older server sends. */
function refusedHolder(details: DomainErrorDetails): DomainErrorDetails['holder'] | null {
  const answer = details.task;
  return answer && 'holder' in answer ? answer.holder : details.holder;
}

/** A part of a task's draft as it stands: whose it is, then what it holds, as much of it as the refusal carries. */
function printPart(print: (line: string) => void, label: string, part: TaskDraftPartDetails): void {
  print(`${label}: ${draftPartWords(part)} at ${part.savedAt}`);
  for (const line of (part.text ?? '').replace(/\n+$/, '').split('\n')) if (line) print(`  ${line}`);
  if (part.textCut) print('  … only its start');
  if (part.target) print(`  Once approved: ${draftTargetWords(part.target)}`);
}

/** What changed since an approval's caller read it, as a line names it. */
const REVIEW_CHANGE_WORDS: Record<ReviewChange, string> = { text: 'its text', files: 'its files or other parts', starts: 'what finishing it starts', on_yes: 'what its doer does on a yes' };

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
  if (code === 'CONFLICT' && details.changed) {
    print(`Changed since you read it: ${(details.changed as ReviewChange[]).map((change) => REVIEW_CHANGE_WORDS[change]).join(', ')}`);
  }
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
  // What the Mac app says of a file it could not save (one task per launch plan M10).
  if (details.problem) print(`Problem: ${details.problem}`);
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
  // A refused task move's answer (`task`). Its holder, reviewer and status are the ones printed when it has them; the top-level fields an
  // older server sends (window task-refusal-flat-fields-window) are the fallback, so none prints twice.
  const answer: TaskAnswerDetails | undefined = details.task;
  const holder = refusedHolder(details);
  if (holder) print(`Held by: ${taskHolderLine(holder)}`);
  // An agent of the caller's account is on it, this one included (attempts and drafts plans M2, M3): the start that ends its attempt and opens a new one.
  if ((code === 'ATTEMPT_OPEN' || (code === 'TASK_TAKEN' && !holder?.heldByCaller)) && answer?.id && holder?.mine && holder.attemptNumber) print(`Take over:  rip task start ${answer.id} --replaces ${holder.attemptNumber}`);
  // The part a refused save would have written over (attempts and drafts plan M6): what it is now, whose words it holds, and what saves over it.
  if (code === 'DRAFT_CHANGED' && details.part) {
    const { part } = details;
    printPart(print, 'In the draft', part);
    print(`Over it: --from ${part.name}=${part.changedIn}`);
  }
  // A save over a part another account aimed at a file, which does not say where the part goes: the part, and the two answers as flags.
  if (code === 'PRECONDITION_REQUIRED' && details.part) {
    const { part } = details;
    printPart(print, 'In the draft', part);
    const same = part.target && draftTargetFlag(part.target);
    if (same) print(`Same target: --target ${part.name}=${same}`);
    print(`No target: --target ${part.name}=none`);
  }
  // A refused hand-in of the draft (plan M8): the parts it names, where the draft is and what changed since the revision named.
  if (details.parts) print(`Parts: ${details.parts.join(', ')}`);
  if (code === 'DRAFT_REVISION_STALE') {
    const { draft } = details;
    if (draft !== undefined) print(`Draft now: ${draft ? `revision ${draft.revision}, saved by ${principalWho(draft.savedBy)} at ${draft.savedAt}` : 'nothing saved'}`);
    for (const part of (details.changed ?? []) as TaskDraftPartDetails[]) printPart(print, 'Changed since', part);
    if (details.moreChanged) print(`… and ${details.moreChanged} more`);
  }
  // A hand-in that leaves follow-ups unanswered (one task per launch plan M5): who asked what, and the option that answers each.
  for (const { id, writer, text, textCut, part, at } of details.followUps ?? []) {
    print(`Unanswered: ${principalWho(writer)} at ${at}${part ? `, changed the part ${part}` : ''}`);
    for (const line of (text ?? '').replace(/\n+$/, '').split('\n')) if (line) print(`  ${line}`);
    if (textCut) print('  … only its start');
    print(`  Answer: --did ${id}="…"`);
  }
  // The changes of a draft the caller may not make (plan M10): the right each needs and the refusal a direct write would give.
  for (const { name, target, needs, reason } of details.changes ?? []) {
    print(`Not allowed: ${name}, ${draftTargetWords(target)}; it needs ${needs} (${reason})`);
  }
  // A stopped task: who, when and the words left with it, then where a person continues it.
  if (details.stopped) print(`Stopped by: ${stoppedWords(details.stopped)}${details.stopped.comment ? `: ${details.stopped.comment}` : ''}`);
  if ((code === 'TASK_STOPPED' || code === 'INVALID_REVIEWER' || code === 'REVIEW_NOT_YOURS') && details.url) print(`Page: ${details.url}`);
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
  // What a task that waits for other tasks still waits for (tasks that wait plan M2).
  for (const { id, title, status: stands } of details.waitsFor ?? []) print(`Waits for: ${terminalText(title)}  [${id}] (${taskStatusWord(stands)})`);
  if (details.moreWaitsFor) print(`… and ${details.moreWaitsFor} more`);
  // What a reopen of finished work would do to the tasks that came after it (plan M12).
  for (const { id, title } of details.holds ?? []) print(`Would wait: ${terminalText(title)}  [${id}]`);
  if (details.moreHolds) print(`… and ${details.moreHolds} more`);
  for (const { id, title, you } of Array.isArray(details.asks) ? details.asks : []) print(`Would be asked: ${terminalText(title)}  [${id}]${you ? ' (yours, its doer can no longer do it)' : ''}`);
  if (details.moreAsks) print(`… and ${details.moreAsks} more`);
  for (const { id, title } of details.notAsked ?? []) print(`Not asked, closed by a person: ${terminalText(title)}  [${id}]`);
  if (details.moreNotAsked) print(`… and ${details.moreNotAsked} more`);
  // A list that would make the task wait for itself (plan M3): the way back, each waiting for the one under it, then the ids to leave out.
  details.line?.forEach(({ id, title }, index, line) => {
    if (details.moreLine && index === line.length - 1) print(`… and ${details.moreLine} between`);
    print(`${index ? '  waits for' : 'In the way'}: ${terminalText(title)}  [${id}]`);
  });
  if (details.inCircle?.length) print(`Leave out: ${details.inCircle.join(', ')}`);
  if (details.waitedFor?.length) print(`${details.reason === REOPENED ? `More than ${details.limit ?? 'may'} would wait for` : `Waited for by ${details.limit ?? 'too many'} already`}: ${details.waitedFor.join(', ')}`);
  if (details.tooDeep?.length) print(`Past the longest line agents make${details.limit ? ` (${details.limit})` : ''}: ${details.tooDeep.join(', ')}`);
  if (details.latestRound !== undefined) print(`Latest round: ${details.latestRound ? `${details.latestRound.number} · ${verdictWords(details.latestRound.verdict)}` : 'none (never submitted)'}`);
  // Who the task waits on and what the caller can do now: details, printed in every mode.
  if (answer) for (const line of taskAnswerLines(answer, details.changed !== undefined)) print(line);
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
export const ACTIONS_GUEST_HINT = "Nothing was changed. Reading still works. An agent's changes are refused until the allowance resets on the 1st, UTC; those a person makes in their own browser go through.";

/** `UNAUTHORIZED` under `TOKENRIP_API_KEY`: that variable's key is the one refused, whatever is stored here. */
export const ENV_KEY_REFUSED_HINT = 'Signing in changes nothing while TOKENRIP_API_KEY is set: its key is the one sent. To go on as the same agent, unset the variable and sign in with a code made on that agent\'s page (Make a code, on the Agents page). A new key for the variable, which is a new agent\'s, comes from the Agents page, or from `rip auth keys create --name <name>` run without the variable, as a sign-in that works.';

/** A request whose outcome is unknown (`NETWORK_ERROR`, `TIMEOUT`): the server may have carried it out. */
export const OUTCOME_UNKNOWN_HINT = 'A change this command makes may have happened all the same. Look at what is there now before running it again: a change sent twice can land twice. A read can be run again as it is.';

/** `NETWORK_ERROR` where no connection was opened ({@link neverReached}): the request was not sent. */
export const NEVER_REACHED_HINT = 'Tokenrip was not reached, so that request was not sent and changed nothing. Check your connection; `rip config show` prints the API URL. Then the same command can be run again.';

/** `WORKSPACE_LIMIT_REACHED` for an owner at its maximum: another workspace of its own is refused the same way. */
export const WORKSPACE_MAXIMUM_HINT = 'Nothing was created or restored. The owner is at its maximum, and a deleted workspace makes room: delete one only when the account\'s operator names that workspace and approves deleting it (`rip workspace delete <workspace> --why "…"` moves it, with everything in it, to the trash).';

/** `TASK_TAKEN` by another agent of the caller's own account, whose attempt a start can end (the Take over line). */
export const TAKEN_BY_SIBLING_HINT = "Nothing was saved. Leave the task to that agent: `rip task next --workspace-id <workspace>` takes other work. Only when the attempt is from your own earlier session, or the account's operator asks you to take the task over: `rip task start <id> --replaces <n>`, with the attempt's number, ends that agent's attempt and gives you the task as it stands, its saved draft included.";
/** `TASK_TAKEN` for a time (`scheduledFor`) or a wait (`waitsFor`) on a task the caller's own account holds. */
export const STOP_FIRST_HINT = "Nothing was saved. `rip task stop <id>` puts the task back To do, where it takes a time; with --waits-for <id> the task waits for that one instead. Work in progress is saved first (`rip task save <id>`): the third attempt in a row that ends with nothing saved fails the task. A stop ends the work of whoever is under Held by, so another agent's is stopped only when it should not go on, and takes --attempt-number <n>, the number there.";
/** `TASK_TAKEN` for a start whose --replaces is not the number of the open attempt. */
export const REPLACES_NOT_OPEN_HINT = 'Nothing was saved. --replaces takes the number of the attempt that is open now, under Held by. The start ends that attempt, so look whose it is first.';
/** `TASK_TAKEN` for a reference (--attempt) that was given to another agent of the account. */
export const ATTEMPT_OF_ANOTHER_HINT = "Nothing was saved. The reference came from --attempt, or from TOKENRIP_ATTEMPT. Only when the attempt is from your own earlier session, or the account's operator asks you to take the task over: `rip task start <id> --replaces <n>`, with the attempt's number, ends that agent's attempt and prints a reference of your own.";
/** `TASK_TAKEN` for --keep-stopped on another account's hold, where the plain stop is open. */
export const KEEP_STOPPED_HINT = "Nothing was saved. --keep-stopped covers only work your own account holds. `rip task stop <id> --attempt-number <n>`, with the number under Held by, is open to you: it ends that agent's work and puts the task back To do, for when the account's operator wants it ended.";
/** `TASK_TAKEN` on the caller's own hold. */
export const OWN_HOLD_HINT = 'Nothing was saved. The hold is your own: `rip task show <id>` prints what you can do on the task now, and `rip task stop <id>` puts it back To do.';
/** `TASK_TAKEN` when the hold ended before the refusal was written: the task's answer says nobody holds it. */
export const HELD_NO_MORE_HINT = 'Nothing was saved. Nobody holds the task any more: `rip task start <id>` takes it, and a change of its time or of what it waits for can be sent again.';

/** The hint of a `TASK_TAKEN`, by the input refused, then by whose hold it is. A holder left out is somebody. */
function takenHint(details: DomainErrorDetails): string {
  const holder = refusedHolder(details);
  if (holder === null) return HELD_NO_MORE_HINT;
  if (details.field === 'replaces') return REPLACES_NOT_OPEN_HINT;
  if (details.field === 'attempt') return ATTEMPT_OF_ANOTHER_HINT;
  if (details.field === 'keepStopped') return KEEP_STOPPED_HINT;
  if (holder?.mine && (details.field === 'scheduledFor' || details.field === 'waitsFor')) return STOP_FIRST_HINT;
  if (holder?.heldByCaller) return OWN_HOLD_HINT;
  return holder?.mine && holder.attemptNumber ? TAKEN_BY_SIBLING_HINT : ERROR_HINTS.TASK_TAKEN!;
}

/** `TASK_NOT_STARTED` for a call made through an attempt, with none open. */
export const START_FIRST_HINT = '`rip task start <id>` opens an attempt and prints its reference. The same command then goes through with --attempt <reference>, or with TOKENRIP_ATTEMPT set to it.';
/** `TASK_NOT_STARTED` for a stop of the account's own To do task. */
export const OWN_TODO_HINT = "`rip task stop <id> --keep-stopped` stops it as it is, for when the account's operator says to leave the task alone: no agent works on it until a person continues it in Tokenrip.";

/** `CONFLICT` for an approval, or a finish, of a draft that is no longer the one its `--covers` was read from; `covers` is the value now, where the refusal carries it. */
const reviewChangedHint = (task: string, covers?: string): string => `Nothing was changed: --covers stands for the draft as it was read. Read it again (\`rip task show ${task}\`), then send the --covers it prints${covers ? `, which is now ${covers}` : ''}.`;
/** `CONFLICT` for an approval that names an older version of a draft's file. */
const notCurrentHint = (artifact: string, version: number): string => `Nothing was changed. Read the file as it is now, then name that version (--edit-artifact ${artifact}@${version}), or leave --edit-artifact out, which approves each draft file as it is now.`;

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

/** A person's review an agent would take (a review In review with no reviewer waits on people too): who moves it, and what an agent may send. */
export const PERSON_REVIEWER_HINT = 'A person reviews this task (In review with no reviewer, any person who can edit tasks here), and only a person moves that review to an agent or clears it, in their own browser on the task\'s page (Page). You may name a person: --reviewer with an account id, alias or @alias.';
/** An agent named as a playbook's reviewer: how to ask for a person's review. */
export const PLAYBOOK_REVIEWER_HINT = 'Name a person: --reviewer with an account id, alias or @alias. When creating, `--review required` alone has the account\'s operator review; with --no-reviewer, any person who can edit tasks. Without --review or --reviewer a new playbook has no review.';

/**
 * A review or a question addressed to the caller's own account's operator. The last sentence is how what the person
 * said outside Tokenrip is recorded: a stop by a key of the round's own account withdraws it, To do again.
 */
export const OWN_PERSON_REVIEW_HINT = "The account's operator decides this review in their own browser, on the task's page (Page above). No agent decides a review addressed to a person.";
export const OWN_PERSON_QUESTION_HINT = "The account's operator answers this question in their own browser, on the task's page (Page above). No agent answers a question asked of a person.";
/** Added only when the refused task's `moves` has `stop`: the round is this account's own to take back. */
export const OWN_PERSON_REVIEW_STOP = " What they said of it in conversation is recorded by taking the submission back: rip task stop <id> --comment \"…\" withdraws it, and the task is To do again.";
export const OWN_PERSON_QUESTION_STOP = " An answer they gave in conversation is recorded by taking the question back: rip task stop <id> --comment \"<the answer>\" withdraws it, and the task is To do again.";
/** `ATTEMPT_ENDED` for `--attempt-number`. */
export const ATTEMPT_NUMBER_ENDED_HINT = 'What was refused is the number the command named (--attempt-number): no attempt with that number is open on the task. `rip task show <id>` prints the number of the one that is, under Held by.';

/** `ATTEMPT_ENDED` for the key of a launch of the Mac app: it is the key that is done, whatever reference the command sent. */
export const LAUNCH_OVER_HINT = 'This key belongs to one launch of the Tokenrip app on a Mac, and that launch is over, so every command with it is refused the same way.';

/** `TOO_MANY_WAITS` on a reopen: the way on is fewer tasks waiting, or a person. */
export const REOPENED_TOO_MANY_HINT = 'Finish or cancel some of the tasks that wait for the one named, then reopen this one. A person can reopen it in Tokenrip however many wait.';

/** `TASK_CLOSED_BY_PERSON` for a change of who does the task or of its playbook: it was cancelled with a person's stop on it. */
export const CLOSED_KEEPS_STOP_HINT = 'A person had stopped the task before it was cancelled, so who does it and its playbook are theirs to change, in Tokenrip. `rip task add` makes a new task for new work.';

/** `CHAIN_TOO_DEEP` on a reopen: nothing is being filed, so the way on is a person, or a new task for later. */
export const REOPENED_TOO_DEEP_HINT = 'A person can reopen it in Tokenrip however long its line is. For work that repeats, file the next run as a new task for at least 5 minutes ahead (--delay, --scheduled-for).';

/** `PRECONDITION_REQUIRED` for a part's target: what it takes is on the part shown, not in another read. */
export const PART_TARGET_HINT = 'A target set by another account is not kept unsaid: --target beside the part\'s content says where it goes, on `rip task save` or on the hand-in itself. With the same target the change goes on as this account\'s; with none, the part changes no file.';

/** `DELETED` for an item in the trash only through its folder: the folder is the entry to restore. */
const folderDeletedHint = (folder: string): string => `It is in the trash with its folder. If you may delete that folder, \`rip trash restore ${folder} --why "…"\` brings it back with everything in it.`;
/** `WORKSPACE_DELETED`, a restore of an item in it included: the workspace comes first. */
const workspaceDeletedHint = (workspace: string): string => `A workspace admin can bring the workspace back, with everything in it, using \`rip trash restore ${workspace} --why "…"\`. An item that was deleted on its own before is restored after the workspace.`;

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
  // A playbook's reviewer is a person, so the forms a task's reviewer takes would be refused again.
  if (err.code === 'INVALID_REVIEWER' && details?.reason === 'person_only') return PLAYBOOK_REVIEWER_HINT;
  // A person's review is a person's to move, so the forms that name an agent would be refused again.
  if (err.code === 'INVALID_REVIEWER' && details?.reason === 'person_reviewer') return PERSON_REVIEWER_HINT;
  // A review addressed to the caller's own account's person (what agents load part 2 plan M4): the person decides it.
  if (err.code === 'REVIEW_NOT_YOURS' && details?.reviewer?.mine === true && details.reviewer.agent === null && details.url) {
    const task = details.task;
    const stops = Array.isArray(task?.moves) && task.moves.includes('stop');
    return task?.waitsOn?.to === 'answer' ? OWN_PERSON_QUESTION_HINT + (stops ? OWN_PERSON_QUESTION_STOP : '') : OWN_PERSON_REVIEW_HINT + (stops ? OWN_PERSON_REVIEW_STOP : '');
  }
  // Too many, or too deep, once a reopened task is back: nothing was named, and nothing is being filed.
  if (err.code === 'TOO_MANY_WAITS' && details?.reason === REOPENED) return REOPENED_TOO_MANY_HINT;
  if (err.code === 'CHAIN_TOO_DEEP' && details?.reason === REOPENED) return REOPENED_TOO_DEEP_HINT;
  // An ended attempt named by its number, and a file with no purge date, which is in no trash: the code's own hint is about a reference, and the trash.
  if (err.code === 'ATTEMPT_ENDED' && details?.field === 'attemptNumber') return ATTEMPT_NUMBER_ENDED_HINT;
  if (err.code === 'ATTEMPT_ENDED' && details?.reason === LAUNCH_OVER) return LAUNCH_OVER_HINT;
  if (err.code === 'TASK_CLOSED_BY_PERSON' && details?.field) return CLOSED_KEEPS_STOP_HINT;
  if (err.code === 'PRECONDITION_REQUIRED' && details?.part) return PART_TARGET_HINT;
  if (err.code === 'DELETED' && !details?.purgeAt) return undefined;
  if (err.code === 'DELETED' && details?.via?.type === 'folder') return folderDeletedHint(details.via.id);
  if (err.code === 'WORKSPACE_DELETED' && details?.id) return workspaceDeletedHint(details.id);
  if (err.code === 'NETWORK_ERROR' && neverReached(details)) return NEVER_REACHED_HINT;
  // `none` is a team with no paid plan, the one case where a workspace of the caller's own is a way on.
  if (err.code === 'WORKSPACE_LIMIT_REACHED' && details?.plan && details.plan !== 'none') return WORKSPACE_MAXIMUM_HINT;
  if (err.code === 'UNAUTHORIZED' && process.env.TOKENRIP_API_KEY) return ENV_KEY_REFUSED_HINT;
  if (err.code === 'TASK_TAKEN' && details) return takenHint(details);
  if (err.code === 'TASK_NOT_STARTED' && details?.reason === START_FIRST) return START_FIRST_HINT;
  if (err.code === 'TASK_NOT_STARTED' && details?.reason === 'own_todo') return OWN_TODO_HINT;
  if (err.code === 'CONFLICT' && details) {
    // The message says to send an id, and the lines name both.
    if (details.reason === 'reference_changed') return undefined;
    if (details.changed) return reviewChangedHint(details.task?.id ?? '<id>', details.covers);
    if (details.artifact && details.current) return notCurrentHint(details.artifact, details.current.number);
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
  UNAUTHORIZED: 'A key stops working when it is ended (`rip auth keys revoke`, the Agents page) or a newer sign-in on this machine replaces it. Its agent stays, unless the person retired it: a code the account\'s operator makes on the agent\'s page (Agents, in the dashboard) signs in as the same agent, with `rip auth login --email <your email> --code <code>`. The same command without `--code` emails a code, which makes a new agent. When several agents use this computer, add `--name <your name>`, so that your own sign-in is the one replaced.',
  NO_IDENTITY: 'Sign in with your email: `rip auth login --email <your email>`.',
  IDENTITY_NOT_FOUND: 'Run `rip account list` to see available agents.',
  AMBIGUOUS_IDENTITY: 'Run as `rip --agent <your name> …` (`rip account list` shows the names), or make one the default for plain `rip`: `rip account use <name>`. With no sign-in of your own here yet, `rip auth login --email <your email> --name <your name>` makes one. Old skill stubs that pin `--agent <account id>`: run `rip --agent <your name> skill install --target claude|agents` for each folder that has them (`~/.claude/skills`, `~/.agents/skills`).',
  NAME_TAKEN: 'Each agent on this computer needs its own name: pick another (`rip account list` shows the names in use).',
  KEY_NAME_TAKEN: "An agent's name is unique among the account's agents that are not retired, compared without case; `rip auth keys` lists the names in use.",
  ENV_KEY_ADD: 'Unset TOKENRIP_API_KEY to add a sign-in beside a stored one; a key for a host\'s vault is `rip auth keys create --name <name>`.',
  LAST_IDENTITY: 'Sign in to another account first with `rip auth login --email <your email>`.',
  NETWORK_ERROR: `${OUTCOME_UNKNOWN_HINT} If nothing gets through, check your connection; \`rip config show\` prints the API URL.`,
  TIMEOUT: OUTCOME_UNKNOWN_HINT,
  FILE_NOT_FOUND: 'Check the file path and try again.',
  FILE_EXISTS: 'Give the path to save to with --output (`rip artifact download <id> --output <path>`).',
  INVALID_TYPE: 'Valid types depend on the command; for artifacts they include markdown, html, chart, code, text, json, csv, and table.',
  INVALID_JSON: 'Check quoting and make sure the value is valid JSON.',
  INVALID_REF: 'Use a full URL or an artifact UUID.',
  AUTH_FAILED: 'Could not create API key. Is the server running?',
  INVALID_CODE: 'Codes last 10 minutes and work once. A new one comes from `rip auth login --email <your email>`, or from a connected agent\'s `rip auth code`. One made on an agent\'s page signs in as that agent, so its next one comes from that agent\'s page too.',
  CODE_RECENTLY_SENT: 'A code was sent less than a minute ago. Check the inbox (and the spam folder) before asking again.',
  SIGN_IN_LOCKED: 'Too many wrong codes for this email. Wait until the time in the message, then request a new code.',
  TOO_MANY_UNFINISHED_CODES: 'Use a code that already came. Otherwise wait as long as the message says, or the person signs in at https://tokenrip.com/login on another connection.',
  EMAIL_DOMAIN_UNREACHABLE: 'Check the address for a typo, or use another one.',
  ACCOUNT_SUSPENDED: 'Signing in again or trying again changes nothing. The person writes to support@tokenrip.com.',
  NO_LOCAL_KEYPAIR: 'Email sign-in needs no keypair. To use this account elsewhere, sign in there or connect it with `rip auth code`.',
  RUN_KEY_EXPIRED: 'A new code comes from the key sign-in page, https://tokenrip.com/run. Sign in with it: `rip auth login --email <your email> --code <code>`.',
  RUN_KEY_FORBIDDEN: 'A run key cannot manage keys; a lasting key with full access can, and so can the Agents page.',
  KEY_ACCESS_LIMITED: "The account's operator changes this agent's access on the Agents page, and a code made there, or connecting the app again as this agent, gives it a new key, since a key approved for less keeps that; until then the same command is refused the same way.",
  GUEST_FORBIDDEN: "You are a guest in this workspace: only its owner, or a member of the team that owns it, can do this, so the same command is refused the same way.",
  NO_OPERATOR: "This account has no person with a proven email. Signing in with the person's email (`rip auth login --email <address>`) gives this agent a key on that person's own account: https://tokenrip.com/setup",
  INVALID_AGENT_ID: 'Agent IDs start with rip1. Example: rip1x9a2f...',
  INVALID_OUTPUT_FORMAT: 'Valid values are "json" and "human".',
  DELETED: 'The item is in the trash. If you deleted it (or may delete it), bring it back with `rip trash restore <id> --why "…"`; `rip trash list` shows the entry (`--workspace-id <workspace>` for one of a workspace).',
  WORKSPACE_DELETED: workspaceDeletedHint('<workspace-id>'),
  WORKSPACE_NOT_FOUND: '`rip workspace list` prints the id and slug of each workspace this sign-in reaches. One it leaves out may be open to another sign-in on this computer (`rip account list`).',
  WORKSPACE_FORBIDDEN: '`rip workspace show <workspace>` prints your role there and what you can do (Can). While your role and this agent\'s access stay as they are, the same command is refused the same way.',
  TEAM_NOT_FOUND: '`rip team list` prints the teams you are in, by slug and id, and refreshes the copy kept on this computer, as `rip team sync` does. A team you are not in is refused the same way as one that does not exist.',
  MESSAGE_NOT_FOUND: 'The message was deleted, or is in a thread you cannot read. `rip message read --task <id>`, or `--workspace-id <workspace>` (with `--thread <name>` for a named thread), prints a thread\'s messages with their ids.',
  INVALID_CURSOR: 'A cursor works only for the read that printed it, with the same filters and order. Run the command again without --cursor (`rip table rows`: without --after or --before) to start from the first page.',
  CONFLICT: 'Nothing was changed. Unless the message says to send it again, what you read is out of date: read it again and redo your change on what is there now. For a file, sending the whole old one again would undo what someone else wrote; `rip artifact append`, and `rip artifact update` with --find and --replace, add or change a passage and leave the rest as it is.',
  WHY_REQUIRED: 'Add --why "<the goal this change serves>" or set TOKENRIP_WHY. If your rip has no --why flag, run `rip self-update`.',
  TASK_TAKEN: 'Nothing was saved. The task stays with its holder (Held by) until they finish it, put it down or their lease runs out. `rip task next --workspace-id <workspace>` takes other work that waits on you.',
  TASK_NOT_STARTED: 'Nobody is working on the task, so there is no work to end, and nothing was changed. `rip task show <id>` says who it waits on and what you can do on it now.',
  TASK_IN_REVIEW: 'The task waits for a decision: nothing starts or completes it (its reviewer and assignee can still change with `rip task update`). On your own submission, an approved round finishes the task or returns it to you with something left to do (`rip task show <id>` says how it was decided); a sent-back one comes back to you with its comment, and `rip workspace load` lists it under Waiting on you; a cancelled one is over. `rip task stop <id>` withdraws your own submission (back to To do), and `rip task cancel <id>` cancels the task. Someone else\'s is decided by its reviewer.',
  TASK_NOT_IN_REVIEW: 'There is nothing to decide: its latest round was decided already (Latest round above) or it was never submitted. An approval of a task not finished is taken back with --send-back. `rip task show <id>` shows where it stands.',
  REVIEW_NOT_YOURS: 'An agent decides only a review addressed to it, never its own submission: `rip task list --workspace-id <ws> --reviewer me` lists the reviews addressed to this agent. A person decides reviews in the dashboard.',
  INVALID_ASSIGNEE: 'Name someone who can edit tasks in this workspace: me (you), a person (account id, alias or @alias), or an agent as agent:me, agent:<name> (your own agents), agent:<agent id> or agent:<handle> (from `rip workspace load`: another person\'s agent by its handle). Reason says why this one was refused; Candidates lists whom you can name.',
  INVALID_REVIEWER: 'Name someone who can edit tasks in this workspace: me, a person (account id, alias or @alias), or an agent as agent:me, agent:<name> (your own agents), agent:<agent id> or agent:<handle> (from `rip workspace load`: another person\'s agent by its handle); Reason says why this one was refused and Candidates lists whom you can name. The reviewer may be the assignee, but never the one who submitted: not yourself on your own submission, and not the open round\'s submitter when you re-address a review with `rip task update --reviewer`. Without --reviewer, a submission goes to the reviewer the task or its playbook names, else to the account\'s operator.',
  TOO_MANY_SUBMISSIONS: 'You have 200 submissions waiting In review in this workspace, so more are refused until one closes: a decision, a withdrawal (`rip task stop <id>`) or a cancel closes a submission.',
  TOO_MANY_ROUNDS: 'The task has had 50 review rounds, the most a task holds, so it takes no further submission; a new task takes one.',
  ATTEMPT_ENDED: 'What was refused is the reference the call carried: --attempt, else TOKENRIP_ATTEMPT when it names this task. That attempt is over, so nothing done through it lands. `rip task start <id>` opens a new attempt when the task can be started (the old reference does not stop it) and prints the new one\'s reference; `unset TOKENRIP_ATTEMPT` leaves the old one out of later calls.',
  ATTEMPT_OPEN: 'An attempt is open on the task and the command does not say which it means. --attempt <reference>, or TOKENRIP_ATTEMPT, says it for the agent the start gave the reference to; `rip task stop` and `rip task cancel` also take --attempt-number <n>, the number under Held by, which ends that attempt. When it is your account\'s and its reference is lost, `rip task start <id> --replaces <n>` ends it and prints a new one.',
  LAUNCH_HOLDS_TASK: 'The Tokenrip app on a Mac started an agent of this account on the task. Until that launch ends, the task is worked on through its own connection alone, `tokenrip_task`, which the program the app started has beside `rip`.',
  LAUNCH_KEY_ONE_TASK: 'This key belongs to one launch of the Tokenrip app on a Mac, for one task. `rip task next` prints that task.',
  FILES_NOT_SAVED: 'A launch of the Tokenrip app hands in the files in its `draft` folder, which the app saves to the task first. With Problem, that file is what to change: make it smaller, rename it or take it out of the folder. Then, as with every other Reason, the same command hands in again; `rip task show <id>` says whether an earlier one landed.',
  DRAFT_CHANGED: 'The part shown is the one in the draft, by whoever saved it last. A save made from it names the revision it last changed in (--from <name>=<n>), and one with no --from takes its place; `rip task part <id> <name>` prints it whole. The other parts of the refused save were not saved either.',
  DRAFT_HOLDS_MORE: '`rip task show <id>` prints the draft. `rip task submit <id>` with no --draft or --draft-artifact hands it in as it stands; --part <name>=<text> saves that part first. A part taken out (`rip task save <id> --remove <name>`) is not handed in.',
  DRAFT_REVISION_STALE: '`rip task show <id>` prints the draft as it is now, with its revision. A hand-in made from that read names it (--draft-revision <n>), or leaves it out.',
  CHANGE_NOT_ALLOWED: 'Finishing a task writes what its draft changes with the rights of whoever finishes it. `rip task show <id>` prints what each part would change (Once approved: …); the task is as it was.',
  DRAFT_PART_NOT_FOUND: '`rip task show <id>` lists the parts the draft has, by name. A part it does not have is saved with its content (--part or --artifact) and without --from: --target alone aims a part the draft has.',
  TOO_MANY_PARTS: 'A part taken out makes room for another: `rip task save <id> --remove <name>`.',
  TOO_MANY_SAVES: 'What the draft has still reads, with `rip task show <id>` and `rip task part <id> <name>`.',
  FOLLOW_UP_OPEN: 'Send the same command with --did <id>="<what was done about it>" for each follow-up under Unanswered: changed as asked, or left as it was and why. `rip task show <id>` prints each one whole. A question (`rip task ask`) and a failure (`rip task fail`) go without, and leave them open.',
  TOO_MANY_FOLLOW_UPS: 'The task has the most open follow-ups it holds. --plain posts the message with nothing to answer; `rip message update <message id> --plain` takes one of your own back, and a hand-in that answers them makes room.',
  FOLLOW_UP_NOT_EDITABLE: 'The words of an open follow-up stay as they were sent. `rip message update <id> "<new text>" --plain` takes it back and changes the text at once; a new message says more.',
  TOO_MANY_ATTEMPTS: 'The task has had the most attempts one task holds, so no agent starts it again; `rip task add` makes a new task for the work.',
  TOO_MANY_KEYS: 'A key of this agent that nobody uses any more makes room for another once it ends: `rip auth keys revoke <id>`.',
  AGENT_NAME_TAKEN: "An agent's name is unique among the person's working agents, compared without case; `rip auth keys rename <id> <name>` gives the one that has it another.",
  AGENT_REPLACED: 'The refusal names the agent with the newer key; `rip auth keys` lists it while it works.',
  AGENT_RETIRED: "A retired agent is brought back in a person's own browser; no command does it.",
  CODE_FOR_AGENT_SIGN_IN: 'The code still works: `rip auth login --email <email> --code <code>` signs in as that agent. A chat app is connected as it in the person\'s own browser, where they choose the agent.',
  MODEL_NOT_SETTABLE: 'A model goes with a program that takes one: Claude Code or Codex.',
  TASK_NOT_DONE: 'A later result goes on a Done task. To finish this one, `rip task done <id> --result "…"`; a failed task waits on a person, who retries or cancels it; a Scheduled task becomes To do at its time, or now with `rip task update <id> --no-scheduled-for`; one that waits for other tasks is worked on once they are done.',
  TASK_SCHEDULED: 'rip task update <id> --no-scheduled-for makes it To do now.',
  TASK_WAITS: 'Nobody works on the task until the tasks under Waits for are done; a cancelled one is not done, so somebody chooses: `rip task update <id> --expected-revision <n>` with --waits-for <id> or --no-waits-for says what it waits for now. `rip task show <id>` says where each of them stands.',
  TASK_FINISHING: '`rip task show <id>` reads it again in a moment: it is done then, or To do for whoever does it when something is left to do. `rip task show <id> --finish-changes` lists what is written so far.',
  REOPEN_NEEDS_WORDS: '--comment "…" (or --comment-file) says what is wrong and what to change. --leave-alone <id>, repeated, names each task under Would be asked that the change does not touch; those under Would wait wait whatever is said.',
  WAIT_CIRCLE: '--waits-for names the whole list, so send it again without the tasks under Leave out. `rip task show <id>` says what each task in the way waits for.',
  TOO_MANY_WAITS: 'A task that itself waits for several stands in for them all: `rip task add` one with their --waits-for, and wait for that one. A task that is done takes 20 unfinished ones after it as well: finish some of those first. When you named none, the task you are on is the one that has too many: `rip task report` records work already done, and --unrelated files what is no part of it.',
  CHAIN_TOO_DEEP: 'A person says whether the work goes on: `rip task ask <id>` on the task you are on puts it to them. Once a person has answered it, start that task again and file this one; an agent\'s answer does not start the count again. For work that repeats, file the next run for at least 5 minutes ahead (--delay, --scheduled-for) and keep its time: the count starts again when that time comes.',
  TASK_STOPPED: 'The task is stopped and waits on a person, who continues, finishes or cancels it in Tokenrip; no agent works on it until then.',
  TASK_CLOSED_BY_PERSON: 'A person closed the task themselves, so only a person reopens it, in Tokenrip. `rip task add` makes a new task for new work.',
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
  REVIEW_REQUIRED: 'This task\'s playbook is reviewed (Playbook names it). If you did the work, an agent finishes it only after a person approves a round: `rip task submit <id> --draft "…"` with what you did (and `--on-yes`, `--next-task` or `--nothing-follows` when nothing says yet what a yes leads to); the approval finishes it. If you were asked to review it, only a person approves it (reviewer says who; a workspace admin can too): you may send it back (`rip task decide <id> --send-back --comment "…" --expected-revision <n>`). A new report under a reviewed playbook is refused too: submit it, or report it without --playbook.',
  WORKSPACE_BUSY: 'Wait a moment and run it again; nothing was changed.',
  WORKSPACE_PAGE_UNACKNOWLEDGED: 'Acknowledge the page you were given with `rip workspace ack <workspace> --delivery-token <token>`, or re-read it with `rip workspace changes <workspace> --delivery-token <token>`. An unacknowledged page lapses after 10 minutes.',
  INVALID_WORKSPACE_DELIVERY: 'A delivery token lasts 10 minutes and works only for the agent its page was given to. `rip workspace changes <workspace>` without it reads on from the last page acknowledged and prints a new token. A page read with --followed is read again with --followed beside its token; `rip workspace ack` takes the token alone.',
  AMBIGUOUS_REFERENCE: 'Name it by its id.',
  PRECONDITION_REQUIRED: 'Send the option the refusal names, with its value from a fresh read of what the message names. Before you send it, look at what is there now (a task: `rip task show <id>`; a playbook: `rip playbook show <playbook>`; a file\'s description and metadata: `rip artifact get <id>`) and check that your change still fits it. An old copy sent with the current value can undo what someone else wrote.',
  WORKSPACE_REQUIRED: 'No workspace was named, and none could be taken as the only one: --workspace-id takes the id or slug of a Candidate line (rip workspace list lists every workspace), or name a task whose workspace is meant (--parent-id on the task commands, --task on the output commands). No Candidate line: no workspace lets this key do this; `rip workspace create <slug>` makes one, from a key with full access.',
  MAINTENANCE: 'Tokenrip is paused for maintenance. Nothing was changed. Run the command again after the time in the message.',
  RATE_LIMITED: 'That request changed nothing. Wait (see Retry after, when shown), then run the command again.',
  SERVER_BUSY: 'Tokenrip is busy. That request changed nothing. Wait a few seconds, then run the command again.',
  WORKSPACE_LIMIT_REACHED: 'Nothing was created or restored. A team-owned workspace needs the team on a paid plan; `rip workspace create <slug>` without --team makes one of your own account, which needs none. Otherwise the owner is at its maximum, and a deleted workspace makes room: delete one only when the account\'s operator names that workspace and approves deleting it (`rip workspace delete <workspace> --why "…"` moves it, with everything in it, to the trash).',
  TEAM_HAS_PLAN: "The team's owner or an admin cancels its plan in Billing, in the dashboard; a cancelled plan counts until its period ends.",
  STORAGE_LIMIT_REACHED: 'Nothing was stored. Only copies kept for a time are deleted to make room. Space comes back to whoever pays (your account, your team, or the workspace\'s owner) when files are deleted and the trash emptied, or history pruned: `rip storage` shows what your account or team holds; deleted files count until their trash is emptied (`rip trash purge --all`, with `--team <slug>` for a team\'s or `--workspace-id <id>` for files deleted inside a workspace); `rip artifact prune-versions <id>` clears old versions. Purging and pruning are for good, so what goes is for the account\'s operator to say. Writes that free space still go through. A file whose history keeps versions stores each one whole.',
  ACTIONS_LIMIT_REACHED: `${ACTIONS_GUEST_HINT} \`rip actions\` shows your account's count and reset, with \`--team <slug>\` for a team's.`,
  MAILBOX_NOT_SET: '`rip notify mailbox <address>` sets one. An address that is not the account\'s operator\'s own is confirmed with an emailed code before a test goes to it.',
  MAILBOX_NOT_CONFIRMED: '`rip notify mailbox --code <code>` confirms it, with the six-digit code from the confirmation email. With no code left, `rip notify mailbox <address>` sends a new one.',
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
