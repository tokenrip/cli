import fs from 'node:fs';
import path from 'node:path';
import { requireAuthClient } from '../auth-client.js';
import { outputSuccess } from '../output.js';
import { CliError } from '../errors.js';
import { formatDefinition, formatDefinitionList, formatDefinitionVersions } from '../formatters.js';
import { parseRevision } from '../input.js';

/**
 * `rip definition create|update|show|versions|list` over `/v0/definitions` (task definitions plan
 * M2): a task definition says, for one task type in a workspace, what it is for, how it is done
 * (instructions saved whole as numbered versions), who does it and whether a person reviews it.
 * Every member reads them; the workspace's owner or a member of the team that owns it writes them (a
 * guest is `GUEST_FORBIDDEN`); turning review off is a workspace admin's, in their own browser
 * (`REVIEW_OFF_FORBIDDEN` names the page).
 *
 * A definition is named by its id, or by its type with `--workspace-id`. `show` prints its corrections
 * in force and a fold that waits, and with `--numbers` its last eight weeks; `update --includes <id>` folds
 * corrections into new instructions (corrections and outcomes plan M12). `update --max-importance`,
 * `--unread-days` and `--unchanged-days` change a cleanup definition's limits (file assessments and
 * cleanup plan M15b), sent as `cleanup` with only the flags given.
 */

interface DefinitionFields {
  purpose?: string | false;
  instructionsFile?: string;
  doer?: string | false;
  reviewer?: string | false;
  review?: string;
}

export interface DefinitionCreateOptions extends DefinitionFields {
  workspaceId: string;
}

export interface DefinitionUpdateOptions extends DefinitionFields {
  workspaceId?: string;
  /** Needed to replace the purpose or the instructions; the server says so when it is missing. */
  expectedRevision?: string;
  archive?: boolean;
  restore?: boolean;
  /** `--includes <id>`, repeatable: the corrections in force the new instructions work in, retired into the new version (corrections and outcomes plan M12); sent as `includesCorrections`. */
  includes?: string[];
  /** A cleanup definition's limits (plan M15b): the highest importance considered, sent as given (the server refuses a level outside the four). */
  maxImportance?: string;
  /** Whole days a file must have gone unread, and unchanged: each a whole number, sent as one (the server holds the bounds). */
  unreadDays?: string;
  unchangedDays?: string;
}

function invalid(message: string): CliError {
  return new CliError('INVALID_ARGUMENT', message);
}

/**
 * `--instructions-file`: the file's text, sent whole as it is (an empty file is empty instructions).
 * A missing file is `FILE_NOT_FOUND`; a directory or a file that cannot be read is `INVALID_ARGUMENT`.
 */
function instructionsFrom(file: string): string {
  const absPath = path.resolve(file);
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
  if (value !== 'required' && value !== 'none') throw invalid(`--review takes required or none, got "${value}".`);
  return value;
}

/** A day limit flag as the API takes it: a whole number of days (0 or more), else `INVALID_ARGUMENT` before any request. */
function dayCount(flag: string, value: string): number {
  if (!/^[0-9]+$/.test(value)) throw invalid(`${flag} takes a whole number of days, 0 or more (0: no limit on it), got "${value}".`);
  return Number(value);
}

/** `cleanup`, the limits a cleanup definition's update sends: only the flags given, or none at all. */
function cleanupOf(options: DefinitionUpdateOptions): Record<string, unknown> | undefined {
  const cleanup: Record<string, unknown> = {};
  if (options.maxImportance !== undefined) cleanup.maxImportance = options.maxImportance;
  if (options.unreadDays !== undefined) cleanup.unreadDays = dayCount('--unread-days', options.unreadDays);
  if (options.unchangedDays !== undefined) cleanup.unchangedDays = dayCount('--unchanged-days', options.unchangedDays);
  return Object.keys(cleanup).length ? cleanup : undefined;
}

/** The fields both writes send, each only when given; `false` (`--no-<flag>`) sends null. */
function fieldsOf(options: DefinitionFields): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  if (options.purpose !== undefined) body.purpose = options.purpose === false ? null : options.purpose;
  if (options.instructionsFile !== undefined) body.instructions = instructionsFrom(options.instructionsFile);
  if (options.doer !== undefined) body.doer = options.doer === false ? null : options.doer;
  if (options.reviewer !== undefined) body.reviewer = options.reviewer === false ? null : options.reviewer;
  if (options.review !== undefined) body.review = reviewFlag(options.review);
  return body;
}

const definitionPath = (definition?: string, rest = '') => (definition ? `/v0/definitions/${encodeURIComponent(definition)}${rest}` : '/v0/definitions');

/** The query naming a definition's workspace, when it is named by its type. */
function scoped(options: { workspaceId?: string }, extra: Record<string, string> = {}): string {
  const q = new URLSearchParams({ ...(options.workspaceId ? { workspaceId: options.workspaceId } : {}), ...extra });
  const text = q.toString();
  return text ? `?${text}` : '';
}

export async function definitionCreate(type: string, options: DefinitionCreateOptions): Promise<void> {
  const body = { workspaceId: options.workspaceId, type, ...fieldsOf(options) };
  const { client } = requireAuthClient();
  const { data } = await client.post(definitionPath(), body);
  outputSuccess(data.data, formatDefinition);
}

export async function definitionUpdate(definition: string, options: DefinitionUpdateOptions): Promise<void> {
  if (options.archive && options.restore) throw invalid('Give --archive or --restore, not both.');
  const body: Record<string, unknown> = {
    ...(options.workspaceId ? { workspaceId: options.workspaceId } : {}),
    ...(options.expectedRevision !== undefined ? { expectedRevision: parseRevision(options.expectedRevision, 'rip definition show <definition>') } : {}),
    ...fieldsOf(options),
  };
  if (options.archive) body.archived = true;
  if (options.restore) body.archived = false;
  if (options.includes?.length) body.includesCorrections = options.includes;
  const cleanup = cleanupOf(options);
  if (cleanup) body.cleanup = cleanup;
  const { client } = requireAuthClient();
  const { data } = await client.patch(definitionPath(definition), body);
  outputSuccess(data.data, formatDefinition);
}

export async function definitionShow(definition: string, options: { workspaceId?: string; instructionsVersion?: string; numbers?: boolean }): Promise<void> {
  const extra: Record<string, string> = {};
  if (options.numbers) extra.numbers = 'true';
  if (options.instructionsVersion !== undefined) {
    if (!/^[1-9][0-9]*$/.test(options.instructionsVersion)) throw invalid(`--instructions-version must be a whole number of at least 1 (rip definition versions lists them), got "${options.instructionsVersion}".`);
    extra.version = options.instructionsVersion;
  }
  const { client } = requireAuthClient();
  const { data } = await client.get(`${definitionPath(definition)}${scoped(options, extra)}`);
  outputSuccess(data.data, formatDefinition);
}

export async function definitionVersions(definition: string, options: { workspaceId?: string; cursor?: string }): Promise<void> {
  const { client } = requireAuthClient();
  const { data } = await client.get(`${definitionPath(definition, '/versions')}${scoped(options, options.cursor ? { cursor: options.cursor } : {})}`);
  outputSuccess(data.data, formatDefinitionVersions);
}

export async function definitionList(options: { workspaceId: string; archived?: boolean; cursor?: string; limit?: string }): Promise<void> {
  const q = new URLSearchParams({ workspaceId: options.workspaceId });
  if (options.archived) q.set('archived', 'true');
  if (options.cursor) q.set('cursor', options.cursor);
  if (options.limit) q.set('limit', options.limit);
  const { client } = requireAuthClient();
  const { data } = await client.get(`${definitionPath()}?${q}`);
  outputSuccess(data.data, formatDefinitionList);
}
