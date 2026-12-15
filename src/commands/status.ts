import { requireAuthClient } from '../auth-client.js';
import { outputSuccess } from '../output.js';
import { formatArtifactList } from '../formatters.js';
import { resolveTeam } from '../teams.js';

/**
 * `rip artifact list` over `GET /v0/artifacts/status`. `--importance` and `--name` (the find by name) are sent as written: the server's
 * contract checks the levels and that a workspace is named, and its refusal names the field. The reply's
 * `note`, beside the rows (an empty importance-filtered page in a workspace with no assessment), is
 * printed under the list and kept beside `data` in `--json`.
 */
export async function status(options: { since?: string; limit?: string; type?: string; folder?: string; unfiled?: boolean; team?: string; workspaceId?: string; importance?: string; name?: string }): Promise<void> {
  const { client } = requireAuthClient();

  const params: Record<string, string> = {};
  if (options.since) params.since = options.since;
  if (options.limit) params.limit = options.limit;
  if (options.type) params.type = options.type;
  if (options.folder) params.folder = options.folder;
  if (options.unfiled) params.unfiled = 'true';
  if (options.team) params.team = resolveTeam(options.team);
  if (options.workspaceId) params.workspaceId = options.workspaceId;
  if (options.importance !== undefined) params.importance = options.importance;
  if (options.name !== undefined) params.name = options.name;

  const { data } = await client.get('/v0/artifacts/status', { params });

  const note = data.note && typeof data.note === 'object' ? data.note as Record<string, unknown> : undefined;
  outputSuccess(data.data, (rows) => formatArtifactList(rows, note), note ? { note } : undefined);
}
