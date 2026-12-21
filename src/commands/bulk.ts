import { requireAuthClient } from '../auth-client.js';
import { CliError } from '../errors.js';
import { parseRevisionMap, problems } from '../input.js';
import { outputSuccess } from '../output.js';
import { formatBulkResult } from '../formatters.js';
import { parseArtifactId } from '../parse-artifact-id.js';
import { resolveTeam } from '../teams.js';

const VALID_ACTIONS = ['move', 'delete'] as const;
type BulkAction = (typeof VALID_ACTIONS)[number];

export async function artifactBulk(
  action: string,
  options: { ids?: string; folder?: string; team?: string; unfiled?: boolean; expectedWorkspaceRevisions?: string },
): Promise<void> {
  const found = problems();
  const refuse = (code: string, message: string): void => found.add(new CliError(code, message));
  if (!VALID_ACTIONS.includes(action as BulkAction)) refuse('INVALID_TYPE', `Invalid action "${action}". Must be one of: ${VALID_ACTIONS.join(', ')}`);

  const artifactIds = (options.ids ?? '')
    .split(',')
    .map((s) => parseArtifactId(s.trim()))
    .filter((s) => s.length > 0);
  if (!options.ids) refuse('MISSING_FIELD', 'Provide --ids <csv> with comma-separated artifact identifiers');
  else if (artifactIds.length === 0) refuse('MISSING_FIELD', 'No artifact identifiers provided in --ids');

  const body: { action: BulkAction; ids: string[]; folder?: string | null; team?: string; expectedWorkspaceRevisions?: Record<string, number> } = {
    action: action as BulkAction,
    ids: artifactIds,
  };
  if (options.expectedWorkspaceRevisions !== undefined) {
    const revisions = found.run(() => parseRevisionMap(options.expectedWorkspaceRevisions!, '--expected-workspace-revisions'));
    // Keyed as --ids names them: a URL key becomes its id, as the id itself does.
    body.expectedWorkspaceRevisions = Object.fromEntries(Object.entries(revisions ?? {}).map(([key, value]) => [parseArtifactId(key.trim()), value]));
  }

  if (action === 'move') {
    if (options.unfiled && options.folder) refuse('INVALID_ARGS', 'For "move", provide --folder or --unfiled, not both');
    if (options.unfiled) {
      if (options.team) refuse('INVALID_ARGS', '--team scopes a folder slug: leave it out with --unfiled');
      body.folder = null;
    } else if (options.folder) {
      body.folder = options.folder;
      if (options.team) body.team = resolveTeam(options.team);
    } else {
      refuse('MISSING_FIELD', 'For "move", provide --folder <id-or-slug> or --unfiled');
    }
  } else if (action === 'delete' && (options.folder || options.team || options.unfiled)) {
    refuse('INVALID_ARGS', 'A delete has no destination: leave out --folder, --team and --unfiled');
  }
  found.throwIfAny();
  const { client } = requireAuthClient();

  const { data } = await client.post('/v0/artifacts/bulk', body);
  const result = data.data as {
    succeeded: number;
    failed: { id: string; error: string }[];
    deleted?: { type: string; id: string; deletedAt: string; purgeAt: string }[];
    numbered?: { id: string; name: string; asked: string; heldBy: string }[];
  };

  outputSuccess(
    {
      action,
      requested: artifactIds.length,
      succeeded: result.succeeded,
      failed: result.failed,
      failed_count: result.failed.length,
      ...(result.deleted ? { deleted: result.deleted } : {}),
      // A move numbers a file when its destination holds the name (file names plan M5).
      ...(result.numbered ? { numbered: result.numbered } : {}),
    },
    formatBulkResult,
  );
}
