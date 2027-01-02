import { requireAuthClient } from '../auth-client.js';
import { outputSuccess } from '../output.js';
import { formatTrashed, formatWorkspace, formatWorkspaceAdopted, formatWorkspaceGuide, formatWorkspaceList, formatWorkspaceChanges, formatWorkspaceLoad, formatWorkspaceMemberAdded, formatWorkspaceMemberList, formatWorkspaceSessions, formatWorkspaceViewContext, formatWorkspaceViewReceipt } from '../formatters.js';
import { historyField, parseNonNegativeInteger, problems } from '../input.js';
import { CliError } from '../errors.js';
import { parseArtifactId } from '../parse-artifact-id.js';
import { resolveTeam } from '../teams.js';

export interface WorkspaceSummary {
  id: string; slug: string; name: string; description: string | null;
  ownerAccountId: string | null; teamId: string | null;
  role: string; guest: boolean;
  mutationSequence: number; accessGeneration: number;
}

function ref(workspace: string): string { return encodeURIComponent(workspace); }
const workspacePath = (workspace: string) => `/v0/workspaces/${ref(workspace)}`;

/** `WORKSPACE_FORBIDDEN` on a create for a team: there is no workspace yet to have a role in. */
export const TEAM_WORKSPACE_FORBIDDEN_HINT = "Nothing was created. `rip team show <team>` prints who owns the team. `rip workspace create <slug>` without --team makes one of your own account.";
/** `WORKSPACE_FORBIDDEN` on an adopt of a folder: the folder may be the reason, whatever the role in the workspace. */
export const ADOPT_FOLDER_FORBIDDEN_HINT = "Nothing was moved in. --folder takes a personal folder of your own, never a team's, and the workspace has to let you add files: writeContent, under Can in `rip workspace show <workspace>`.";

/** Rethrows a refused request, a `WORKSPACE_FORBIDDEN` with `hint` when the command has its own. */
const forbiddenHint = (hint: string | undefined) => (err: unknown): never => {
  if (hint && err instanceof CliError && err.code === 'WORKSPACE_FORBIDDEN') err.hint = hint;
  throw err;
};

/** `name` defaults to the slug on the server; `team` (slug or id) makes it a team workspace. */
export async function workspaceCreate(slug: string, options: { name?: string; description?: string; team?: string }): Promise<void> {
  const { client } = requireAuthClient();
  const { data } = await client.post('/v0/workspaces', { slug, name: options.name, description: options.description, team: options.team === undefined ? undefined : resolveTeam(options.team) })
    .catch(forbiddenHint(options.team === undefined ? undefined : TEAM_WORKSPACE_FORBIDDEN_HINT));
  outputSuccess(data.data, formatWorkspace);
}
export async function workspaceList(): Promise<void> { const { client } = requireAuthClient(); const { data } = await client.get('/v0/workspaces'); outputSuccess(data.data, formatWorkspaceList); }
export async function workspaceShow(workspace: string): Promise<void> { const { client } = requireAuthClient(); const { data } = await client.get(workspacePath(workspace)); outputSuccess(data.data, formatWorkspace); }
/** `rip workspace update`: name, description and `--history` (`inherit` clears it). */
export async function workspaceUpdate(workspace: string, options: { name?: string; description?: string | null; history?: string }): Promise<void> {
  const body = { name: options.name, description: options.description, ...historyField(options.history) };
  const { client } = requireAuthClient();
  const { data } = await client.patch(workspacePath(workspace), body);
  outputSuccess(data.data, formatWorkspace);
}
export async function workspaceDelete(workspace: string): Promise<void> { const { client } = requireAuthClient(); const { data } = await client.delete(workspacePath(workspace)); outputSuccess(data.data, formatTrashed); }

/** Add or invite by email, alias or account id, as a collaborator (the default) or a viewer. The role is sent as typed; the server checks it. `note` goes with the invite. */
export async function workspaceMemberAdd(workspace: string, member: string, options: { role?: string; note?: string }): Promise<void> { const { client } = requireAuthClient(); const { data } = await client.post(`${workspacePath(workspace)}/members`, { member, role: options.role, note: options.note }); outputSuccess(data.data, formatWorkspaceMemberAdded); }
/** A member row id stands alone; an account id, alias or email names a member in `--workspace-id`. */
interface MemberTarget { workspaceId?: string }
const memberPath = (member: string) => `/v0/workspace-members/${encodeURIComponent(member)}`;
/** Change the role: collaborator or viewer, sent as typed; the server checks it. */
export async function workspaceMemberSetRole(member: string, options: { role?: string } & MemberTarget = {}): Promise<void> {
  if (options.role === undefined) throw new CliError('INVALID_ARGUMENT', 'Pass --role viewer or --role collaborator');
  const { client } = requireAuthClient();
  const { data } = await client.patch(memberPath(member), { workspaceId: options.workspaceId, role: options.role });
  outputSuccess(data.data);
}
export async function workspaceMemberRemove(member: string, options: MemberTarget = {}): Promise<void> {
  const { client } = requireAuthClient();
  await client.delete(memberPath(member), options.workspaceId !== undefined ? { data: { workspaceId: options.workspaceId } } : undefined);
  outputSuccess({ ok: true });
}
/** Leave a workspace this account is a guest of; the server answers 204, so the receipt is local. */
export async function workspaceLeave(workspace: string): Promise<void> {
  const { client } = requireAuthClient();
  await client.post(`${workspacePath(workspace)}/leave`, {});
  outputSuccess({ left: true, workspace });
}
export async function workspaceMemberList(workspace: string): Promise<void> { const { client } = requireAuthClient(); const { data } = await client.get(`${workspacePath(workspace)}/members`); outputSuccess(data.data, formatWorkspaceMemberList); }

/** Standalone artifacts (one or more, ids, aliases or URLs) or one personal folder (`--folder`, id or slug) move in. */
export async function workspaceAdopt(workspace: string, artifacts: string[], options: { folder?: string; destinationFolderId?: string }): Promise<void> {
  const found = problems();
  if ((artifacts.length === 0) === (options.folder === undefined)) found.add(new CliError('INVALID_ARGUMENT', 'Name the artifacts to move in, or --folder, one of them'));
  if (options.folder !== undefined && options.destinationFolderId !== undefined) found.add(new CliError('INVALID_ARGUMENT', '--destination-folder-id goes with artifacts; a folder moves in as it is'));
  found.throwIfAny();
  const { client } = requireAuthClient();
  const { data } = await client.post(`${workspacePath(workspace)}/adopt`, {
    ...(options.folder !== undefined ? { folder: options.folder } : { artifactIds: artifacts.map(parseArtifactId) }),
    destinationFolderId: options.destinationFolderId,
  }).catch(forbiddenHint(options.folder === undefined ? undefined : ADOPT_FOLDER_FORBIDDEN_HINT));
  outputSuccess(data.data, formatWorkspaceAdopted);
}
/** `rip workspace guide set`: the file (id, alias or URL) becomes its own workspace's guide (`POST /v0/guide`). */
export async function workspaceGuideSet(artifact: string): Promise<void> { const { client } = requireAuthClient(); const { data } = await client.post('/v0/guide', { artifactId: parseArtifactId(artifact) }); outputSuccess(data.data, formatWorkspaceGuide); }
/** `rip workspace guide clear`: the workspace (id or slug) alone clears its guide. */
export async function workspaceGuideClear(workspace: string): Promise<void> { const { client } = requireAuthClient(); const { data } = await client.post('/v0/guide', { workspaceId: workspace }); outputSuccess(data.data, formatWorkspaceGuide); }
/** Bounded workspace context. Load takes the workspace alone: no selector, no paging. */
export async function workspaceLoad(workspace: string): Promise<void> {
  const { client } = requireAuthClient();
  const { data } = await client.post(`${workspacePath(workspace)}/load`, {});
  outputSuccess(data.data, formatWorkspaceLoad);
}
/** The browser tab paired to this agent in the workspace. */
export async function workspaceViewContext(workspace: string): Promise<void> {
  const { client } = requireAuthClient();
  const { data } = await client.get(`${workspacePath(workspace)}/view`);
  outputSuccess(data.data, formatWorkspaceViewContext);
}
/**
 * Ask the tab paired to this agent in the artifact's workspace to open it (`POST /v0/views/open`).
 * `--operation-id` is an optional idempotency key: without one the server makes one.
 */
export async function workspaceViewOpen(artifact: string, options: { expectedContextGeneration: string; operationId?: string }): Promise<void> {
  const generation = parseNonNegativeInteger(options.expectedContextGeneration, '--expected-context-generation');
  const { client } = requireAuthClient();
  const { data } = await client.post('/v0/views/open', { artifactId: parseArtifactId(artifact), expectedContextGeneration: generation, ...(options.operationId !== undefined ? { operationId: options.operationId } : {}) });
  outputSuccess(data.data, formatWorkspaceViewReceipt);
}
/** The sessions read's filters as the CLI takes them: `--by-agent <handle>` (`--agent` is the identity switch) and `--by people|agents`. */
export interface WorkspaceSessionsOptions {
  cursor?: string;
  byAgent?: string;
  by?: string;
}

/**
 * Recent computed sessions (`GET /v0/workspaces/:id/sessions`), newest first; `--cursor` continues,
 * with the same filters: `--by-agent` (the server's `agent`) and `--by`.
 */
export async function workspaceSessions(workspace: string, options: WorkspaceSessionsOptions = {}): Promise<void> {
  const { client } = requireAuthClient();
  const filters = { ...(options.byAgent ? { agent: options.byAgent } : {}), ...(options.by ? { by: options.by } : {}) };
  const { data } = await client.get(`${workspacePath(workspace)}/sessions`, { params: { ...(options.cursor ? { cursor: options.cursor } : {}), ...filters } });
  outputSuccess(data.data, page => formatWorkspaceSessions(page, workspace, { byAgent: options.byAgent, by: options.by }));
}
/** `rip workspace changes`: the next page of the change feed; `--followed` reads only the changes the agent follows there (wake and follows plan M6). */
export async function workspaceChanges(workspace: string, options: { limit?: string; deliveryToken?: string; followed?: boolean }): Promise<void> { const { client } = requireAuthClient(); const params = new URLSearchParams(); if (options.limit) params.set('limit', options.limit); if (options.deliveryToken) params.set('deliveryToken', options.deliveryToken); if (options.followed) params.set('followed', 'true'); const { data } = await client.get(`${workspacePath(workspace)}/changes${params.size ? `?${params}` : ''}`); outputSuccess(data.data, (page) => formatWorkspaceChanges(page, workspace, options.followed === true)); }
export async function workspaceChangesAck(workspace: string, deliveryToken: string): Promise<void> { const { client } = requireAuthClient(); const { data } = await client.post(`${workspacePath(workspace)}/changes/ack`, { deliveryToken }); outputSuccess(data.data); }
