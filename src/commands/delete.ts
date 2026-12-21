import { requireAuthClient } from '../auth-client.js';
import { outputSuccess } from '../output.js';
import { formatDryRun, formatTrashed } from '../formatters.js';
import { parseArtifactId } from '../parse-artifact-id.js';
import { parseNonNegativeInteger } from '../input.js';

/** The delete's inputs, in the JSON body (the server reads a delete's inputs from the body only). */
export function deleteBody(options: { expectedWorkspaceRevision?: string }): Record<string, unknown> {
  return options.expectedWorkspaceRevision !== undefined
    ? { expectedWorkspaceRevision: parseNonNegativeInteger(options.expectedWorkspaceRevision, '--expected-workspace-revision') }
    : {};
}

/** Move an artifact to the trash; it stays restorable for 30 days. */
export async function deleteArtifact(identifier: string, options: { dryRun?: boolean; expectedWorkspaceRevision?: string } = {}): Promise<void> {
  const id = parseArtifactId(identifier);
  const body = deleteBody(options);
  if (options.dryRun) {
    outputSuccess({ dryRun: true, action: 'would move to trash', id }, formatDryRun);
    return;
  }

  const { client } = requireAuthClient();
  const { data } = await client.delete(`/v0/artifacts/${id}`, Object.keys(body).length ? { data: body } : {});

  outputSuccess(data.data, formatTrashed);
}
