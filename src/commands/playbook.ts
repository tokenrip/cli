import fs from 'node:fs';
import { resolve } from 'node:path';
import { requireAuthClient } from '../auth-client.js';
import { outputSuccess } from '../output.js';
import { CliError } from '../errors.js';
import { formatPlaybook, formatPlaybookList, formatPlaybookVersions } from '../formatters.js';
import { parseRevision, pathSegment, problems, type Problems } from '../input.js';

/**
 * `rip playbook list|show|create|update|versions` over `/v0/playbooks` (playbooks plan P4; it was
 * `rip definition` over `/v0/definitions`, task definitions plan M2): a playbook is a named kind of work
 * in a workspace, with a stable id and an editable name, what it is for (its description), how it is done
 * (instructions saved whole as numbered versions), who does it and whether a person reviews it. Every
 * member reads them; the workspace's owner or a member of the team that owns it writes them (a guest is
 * `GUEST_FORBIDDEN`); turning review off is a workspace admin's, in their own browser
 * (`REVIEW_OFF_FORBIDDEN` names the page).
 *
 * A playbook is named by its id, its name or its shorthand; `--workspace-id` is optional wherever the
 * server can infer the workspace (`WORKSPACE_REQUIRED` says when it cannot, with the candidates). `show`
 * prints its corrections in force and an instructions update that waits, and with `--numbers` its last
 * eight weeks; `update --includes <id>` works corrections into new instructions. `update --max-importance`,
 * `--unread-days` and `--unchanged-days` change a cleanup playbook's limits, sent as `cleanup` with only
 * the flags given.
 */

interface PlaybookFields {
  description?: string | false;
  instructionsFile?: string;
  doer?: string | false;
  reviewer?: string | false;
  review?: string;
}

export interface PlaybookCreateOptions extends PlaybookFields {
  workspaceId?: string;
}

export interface PlaybookUpdateOptions extends PlaybookFields {
  workspaceId?: string;
  /** Needed to rename it or replace the description or the instructions; the server says so when it is missing. */
  expectedRevision?: string;
  /** `--name`: the new name (a rename). */
  name?: string;
  archive?: boolean;
  restore?: boolean;
  /** `--includes <id>`, repeatable: the corrections in force the new instructions work in, retired into the new version; sent as `includesCorrections`. */
  includes?: string[];
  /** A cleanup playbook's limits: the highest importance considered, sent as given (the server refuses a level outside the four). */
  maxImportance?: string;
  /** Whole days a file must have gone unread, and unchanged: each a whole number, sent as one (the server holds the bounds). */
  unreadDays?: string;
  unchangedDays?: string;
}

export interface PlaybookListOptions {
  workspaceId?: string;
  search?: string;
  /** `--archived` alone (true) lists the archived ones; `--archived any|live|archived` says which. */
  archived?: boolean | string;
  cursor?: string;
  limit?: string;
}

function invalid(message: string): CliError {
  return new CliError('INVALID_ARGUMENT', message);
}

/**
 * `--instructions-file`: the file's text, sent whole as it is (an empty file is empty instructions), or
 * `-` for stdin. A missing file is `FILE_NOT_FOUND`; a directory or a file that cannot be read is
 * `INVALID_ARGUMENT`, and so is `-` with nothing piped or nothing but whitespace read from the pipe (empty instructions are saved
 * on purpose from an empty file by its path).
 */
function instructionsInto(found: Problems, file: string, body: Record<string, unknown>): void {
  if (file !== '-') {
    found.run(() => { body.instructions = instructionsOf(file); });
    return;
  }
  if (process.stdin.isTTY) return found.add(invalid('--instructions-file - reads stdin, and nothing is piped to it: pipe the text, or give a path.'));
  found.last(() => {
    const text = fs.readFileSync(0, 'utf8');
    // Nothing on stdin, or only whitespace (`echo "$EMPTY" | …` sends a newline), is far more often a failed pipe
    // (`cat missing.md | …`) than a wish to empty the instructions.
    if (text.trim() === '') throw invalid('--instructions-file - read nothing: nothing came on stdin, so nothing was sent. To save empty instructions on purpose, give an empty file by its path.');
    body.instructions = text;
  });
}

function instructionsOf(file: string): string {
  const absPath = resolve(file);
  if (!fs.existsSync(absPath)) throw new CliError('FILE_NOT_FOUND', `File not found: ${absPath}`);
  if (fs.statSync(absPath).isDirectory()) throw invalid(`--instructions-file names a file of markdown, and ${absPath} is a directory.`);
  try {
    return fs.readFileSync(absPath, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw invalid(`--instructions-file could not be read${code ? ` (${code})` : ''}: ${absPath}. Check that the file is readable.`);
  }
}

/** `--review`: required or none, as the API takes it. */
function reviewFlag(value: string): string {
  if (value !== 'required' && value !== 'none') throw invalid(`--review takes required or none.`);
  return value;
}

/** A day limit flag as the API takes it: a whole number of days (0 or more), else `INVALID_ARGUMENT` before any request. */
function dayCount(flag: string, value: string): number {
  if (!/^[0-9]+$/.test(value)) throw invalid(`${flag} takes a whole number of days, 0 or more (0: no limit on it).`);
  return Number(value);
}

/** `cleanup`, the limits a cleanup playbook's update sends: only the flags given, or none at all. */
function cleanupOf(options: PlaybookUpdateOptions): Record<string, unknown> | undefined {
  const found = problems();
  const cleanup: Record<string, unknown> = {};
  if (options.maxImportance !== undefined) cleanup.maxImportance = options.maxImportance;
  if (options.unreadDays !== undefined) cleanup.unreadDays = found.run(() => dayCount('--unread-days', options.unreadDays!));
  if (options.unchangedDays !== undefined) cleanup.unchangedDays = found.run(() => dayCount('--unchanged-days', options.unchangedDays!));
  found.throwIfAny();
  return Object.keys(cleanup).length ? cleanup : undefined;
}

/** The fields both writes send, put in `body`, each only when given; `false` (`--no-<flag>`) sends null. */
function fieldsInto(found: Problems, options: PlaybookFields, body: Record<string, unknown>): void {
  if (options.description !== undefined) body.description = options.description === false ? null : options.description;
  if (options.instructionsFile !== undefined) instructionsInto(found, options.instructionsFile, body);
  if (options.doer !== undefined) body.doer = options.doer === false ? null : options.doer;
  if (options.reviewer !== undefined) body.reviewer = options.reviewer === false ? null : options.reviewer;
  if (options.review !== undefined) body.review = found.run(() => reviewFlag(options.review!));
}

/**
 * A playbook's path: its id, name or shorthand, encoded once (a slash in a name stays one segment). Refused before any
 * request: an empty or blank reference (the path would be the list's), and `.` or `..`, which a URL folds away as a
 * path segment (`GET /v0/playbooks/..` is `GET /v0/`); such a playbook is named by its id.
 */
export function playbookSegment(playbook: string): string {
  return pathSegment(playbook, {
    none: 'The playbook argument names no playbook: give its id, its name or its shorthand (rip playbook list shows them).',
    dots: (text) => `"${text}" cannot be sent as a playbook's name in a URL path: name the playbook by its id (rip playbook list shows it).`,
  });
}
const playbookPath = (playbook?: string, rest = '') => (playbook !== undefined ? `/v0/playbooks/${playbookSegment(playbook)}${rest}` : '/v0/playbooks');

/** The query naming the workspace, when given, and the read's other parameters. */
function scoped(options: { workspaceId?: string }, extra: Record<string, string> = {}): string {
  const q = new URLSearchParams({ ...(options.workspaceId ? { workspaceId: options.workspaceId } : {}), ...extra });
  const text = q.toString();
  return text ? `?${text}` : '';
}

export async function playbookCreate(name: string, options: PlaybookCreateOptions): Promise<void> {
  const found = problems();
  const body: Record<string, unknown> = { ...(options.workspaceId ? { workspaceId: options.workspaceId } : {}), name };
  fieldsInto(found, options, body);
  found.throwIfAny();
  const { client } = requireAuthClient();
  const { data } = await client.post(playbookPath(), body);
  outputSuccess(data.data, formatPlaybook);
}

export async function playbookUpdate(playbook: string, options: PlaybookUpdateOptions): Promise<void> {
  const found = problems();
  const path = found.run(() => playbookPath(playbook));
  if (options.archive && options.restore) found.add(invalid('Give --archive or --restore, not both.'));
  const body: Record<string, unknown> = {
    ...(options.workspaceId ? { workspaceId: options.workspaceId } : {}),
    ...(options.expectedRevision !== undefined ? { expectedRevision: found.run(() => parseRevision(options.expectedRevision!, 'rip playbook show <playbook>')) } : {}),
    ...(options.name !== undefined ? { name: options.name } : {}),
  };
  fieldsInto(found, options, body);
  if (options.archive) body.archived = true;
  if (options.restore) body.archived = false;
  if (options.includes?.length) body.includesCorrections = options.includes;
  const cleanup = found.run(() => cleanupOf(options));
  if (cleanup) body.cleanup = cleanup;
  found.throwIfAny();
  const { client } = requireAuthClient();
  const { data } = await client.patch(path!, body);
  outputSuccess(data.data, formatPlaybook);
}

export async function playbookShow(playbook: string, options: { workspaceId?: string; instructionsVersion?: string; numbers?: boolean; workflow?: boolean; direction?: string; cursor?: string }): Promise<void> {
  const found = problems();
  const path = found.run(() => playbookPath(playbook));
  const extra: Record<string, string> = {};
  if (options.instructionsVersion !== undefined) {
    if (!/^[1-9][0-9]*$/.test(options.instructionsVersion)) found.add(invalid(`--instructions-version must be a whole number of at least 1 (rip playbook versions lists them).`));
    extra.version = options.instructionsVersion;
  }
  if (options.numbers) extra.numbers = 'true';
  if (options.direction !== undefined && options.direction !== 'incoming' && options.direction !== 'outgoing') {
    found.add(invalid(`--direction takes incoming or outgoing.`));
  }
  if (options.cursor !== undefined && options.direction === undefined) found.add(invalid('--cursor goes with --direction: give the direction the cursor was printed with.'));
  if (options.workflow && options.direction !== undefined) found.add(invalid('Give --workflow (the map) or --direction (a page of one playbook\'s connections), not both.'));
  found.throwIfAny();
  if (options.workflow) extra.workflow = 'true';
  if (options.direction !== undefined) extra.direction = options.direction;
  if (options.cursor !== undefined) extra.cursor = options.cursor;
  const { client } = requireAuthClient();
  const { data } = await client.get(`${path}${scoped(options, extra)}`);
  outputSuccess(data.data, formatPlaybook);
}

export async function playbookVersions(playbook: string, options: { workspaceId?: string; cursor?: string }): Promise<void> {
  const { client } = requireAuthClient();
  const { data } = await client.get(`${playbookPath(playbook, '/versions')}${scoped(options, options.cursor ? { cursor: options.cursor } : {})}`);
  outputSuccess(data.data, (page: Record<string, unknown>) => formatPlaybookVersions(page, { playbook, workspaceId: options.workspaceId }));
}

/** `--archived` as the list takes it: alone, the archived ones; else live, archived or any. */
function archivedOf(value: boolean | string | undefined): string | undefined {
  if (value === undefined || value === false) return undefined;
  if (value === true) return 'archived';
  if (value !== 'live' && value !== 'archived' && value !== 'any') throw invalid(`--archived takes live, archived or any (alone: archived).`);
  return value;
}

export async function playbookList(options: PlaybookListOptions): Promise<void> {
  const archived = archivedOf(options.archived);
  const q = new URLSearchParams();
  if (options.workspaceId) q.set('workspaceId', options.workspaceId);
  if (options.search !== undefined) q.set('q', options.search);
  if (archived) q.set('archived', archived);
  if (options.cursor) q.set('cursor', options.cursor);
  if (options.limit) q.set('limit', options.limit);
  const { client } = requireAuthClient();
  const query = q.toString();
  const { data } = await client.get(`${playbookPath()}${query ? `?${query}` : ''}`);
  outputSuccess(data.data, (page: Record<string, unknown>) => formatPlaybookList(page, { search: options.search, archived, limit: options.limit }));
}
