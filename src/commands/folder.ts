import { requireAuthClient } from '../auth-client.js';
import { outputSuccess } from '../output.js';
import { formatFolder, formatFolderList, formatTrashed, formatWithLinksMatched } from '../formatters.js';
import { historyField, parseNonNegativeInteger, problems } from '../input.js';
import { CliError } from '../errors.js';
import { resolveTeam } from '../teams.js';
import { parseArtifactId } from '../parse-artifact-id.js';
import { namedFields } from './publish.js';

/**
 * Where a folder slug lives: `--team` (a local alias or a slug) or `--workspace-id`; neither means a
 * personal folder. A folder id needs neither; a `--team` beside one is sent, and the server takes the
 * folder's own team and refuses another. Plan M8: one set of routes, `/v0/folders`, for every kind.
 */
type FolderScope = { team?: string; workspaceId?: string };

function scopeOf(options: FolderScope): FolderScope {
  return {
    ...(options.team !== undefined ? { team: resolveTeam(options.team) } : {}),
    ...(options.workspaceId !== undefined ? { workspaceId: options.workspaceId } : {}),
  };
}

/** The folder's revision when the caller sent one; it is opt-in (refused only when stale). */
function optionalRevision(value: string | undefined): { expectedWorkspaceRevision?: number } {
  return value === undefined ? {} : { expectedWorkspaceRevision: parseNonNegativeInteger(value, '--expected-workspace-revision') };
}

const folderPath = (folder: string) => `/v0/folders/${encodeURIComponent(folder)}`;

/**
 * `rip folder create`: a personal folder, a team's (`--team`) or a workspace's (`--workspace-id`),
 * with `--description` saying what it holds.
 */
export async function folderCreate(slug: string, options: FolderScope & { description?: string }): Promise<void> {
  const { client } = requireAuthClient();
  const { data } = await client.post('/v0/folders', {
    slug, ...(options.description !== undefined ? { description: options.description } : {}), ...scopeOf(options),
  });
  outputSuccess(data.data, formatFolder);
}

/** `rip folder list`: your personal folders, a team's, or the ones you can see in a workspace. */
export async function folderList(options: FolderScope): Promise<void> {
  const { client } = requireAuthClient();
  const { data } = await client.get('/v0/folders', { params: scopeOf(options) });
  outputSuccess(data.data, formatFolderList);
}

/** `rip folder show <folder>`: by id (any kind), or by slug in its scope. */
export async function folderShow(folder: string, options: FolderScope): Promise<void> {
  const { client } = requireAuthClient();
  const { data } = await client.get(folderPath(folder), { params: scopeOf(options) });
  outputSuccess(data.data, formatFolder);
}

/** Move a folder, and the artifacts in it, to the trash; restorable for 30 days. Inputs go in the body. */
export async function folderDelete(
  folder: string,
  options: FolderScope & { expectedWorkspaceRevision?: string },
): Promise<void> {
  const body = { ...scopeOf(options), ...optionalRevision(options.expectedWorkspaceRevision) };
  const { client } = requireAuthClient();
  const { data } = await client.delete(folderPath(folder), Object.keys(body).length ? { data: body } : {});
  outputSuccess(data.data, formatTrashed);
}

/** `rip folder rename <folder> <new-slug>`: any kind (`PATCH { newSlug }`). */
export async function folderRename(
  folder: string,
  newSlug: string,
  options: FolderScope & { expectedWorkspaceRevision?: string },
): Promise<void> {
  const { client } = requireAuthClient();
  const { data } = await client.patch(folderPath(folder), {
    newSlug, ...scopeOf(options), ...optionalRevision(options.expectedWorkspaceRevision),
  });
  outputSuccess(data.data, formatFolder);
}

/**
 * `rip folder update <folder>`: any folder's `--history` (`inherit` clears it) or `--description`
 * (`--no-description` clears it, sent as null), one per call.
 */
export async function folderUpdate(
  folder: string,
  options: FolderScope & { history?: string; description?: string | false; expectedWorkspaceRevision?: string },
): Promise<void> {
  const found = problems();
  if (options.history === undefined && options.description === undefined) {
    found.add(new CliError('INVALID_ARGS', 'Provide --history, --description or --no-description.'));
  }
  if (options.history !== undefined && options.description !== undefined) {
    found.add(new CliError('INVALID_ARGS', 'Change one thing per call: --history or --description.'));
  }
  const body = {
    ...found.run(() => historyField(options.history)),
    ...(options.description !== undefined ? { description: options.description === false ? null : options.description } : {}),
    ...scopeOf(options), ...found.run(() => optionalRevision(options.expectedWorkspaceRevision)),
  };
  found.throwIfAny();
  const { client } = requireAuthClient();
  const { data } = await client.patch(folderPath(folder), body);
  outputSuccess(data.data, formatFolder);
}

/** `rip folder empty <folder>`: the live files in a workspace folder to the trash. The folder stays. */
export async function folderEmpty(
  folder: string,
  options: { workspaceId?: string; expectedWorkspaceRevision?: string },
): Promise<void> {
  const { client } = requireAuthClient();
  const { data } = await client.post(`${folderPath(folder)}/empty`, {
    ...scopeOf(options), ...optionalRevision(options.expectedWorkspaceRevision),
  });
  outputSuccess(data.data);
}

/**
 * `rip artifact move`: file the artifact into `--folder` (an id, or a slug: in its workspace, else
 * in `--team`, else your personal folders) or unfile it (`--unfiled`, `folder: null`). The server
 * resolves the folder; a move always names its destination.
 */
export async function artifactMove(identifier: string, options: { folder?: string; team?: string; unfiled?: boolean; expectedWorkspaceRevision?: string }): Promise<void> {
  const found = problems();
  if (options.unfiled && options.folder) found.add(new CliError('INVALID_ARGS', 'Provide --folder or --unfiled, not both'));
  if (!options.unfiled && !options.folder) found.add(new CliError('MISSING_FIELD', 'Provide --folder <id-or-slug> or --unfiled'));
  if (options.unfiled && options.team) found.add(new CliError('INVALID_ARGS', '--team scopes a folder slug: leave it out with --unfiled'));
  const id = parseArtifactId(identifier);
  const body = {
    folder: options.unfiled ? null : options.folder!,
    ...(options.team ? { team: resolveTeam(options.team) } : {}),
    ...found.run(() => optionalRevision(options.expectedWorkspaceRevision)),
  };
  found.throwIfAny();
  const { client } = requireAuthClient();
  const { data } = await client.patch(`/v0/artifacts/${id}`, body);
  // An unfiled file keeps its name, and says so when Tokenrip numbered it (file names plan M5); either move
  // says what a waited name it made findable matched (`linksMatched`), printed cleaned for the terminal.
  const shown = options.unfiled
    ? { id: data.data.id ?? id, folder_id: null, ...namedFields(data.data), ...(data.data.hints ? { hints: data.data.hints } : {}), ...(data.data.linksMatched ? { linksMatched: data.data.linksMatched } : {}) }
    : data.data;
  outputSuccess(shown, formatWithLinksMatched);
}
