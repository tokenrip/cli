import { requireAuthClient } from '../auth-client.js';
import { outputSuccess } from '../output.js';
import { formatDryRun, formatVersionDeleted } from '../formatters.js';
import { parseNonNegativeInteger } from '../input.js';

/** `DELETE /v0/versions/:versionId`: the version id names its artifact; inputs in the body. */
export async function deleteVersion(
  versionId: string,
  options: { dryRun?: boolean; expectedWorkspaceRevision?: string } = {},
): Promise<void> {
  const expectedWorkspaceRevision = options.expectedWorkspaceRevision === undefined
    ? undefined
    : parseNonNegativeInteger(options.expectedWorkspaceRevision, '--expected-workspace-revision');
  if (options.dryRun) {
    outputSuccess({ dryRun: true, action: 'would delete version', versionId }, formatDryRun);
    return;
  }

  const { client } = requireAuthClient();
  await client.delete(`/v0/versions/${encodeURIComponent(versionId)}`,
    expectedWorkspaceRevision !== undefined ? { data: { expectedWorkspaceRevision } } : {});

  outputSuccess({ versionId, deleted: true }, formatVersionDeleted);
}
