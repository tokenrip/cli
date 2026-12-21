import { requireAuthClient } from '../auth-client.js';
import { CliError } from '../errors.js';
import { outputSuccess } from '../output.js';
import { formatArtifactPatched } from '../formatters.js';
import { parseJsonObjectOption } from '../json.js';
import { getFrontendUrl } from '../config.js';
import { parseArtifactId } from '../parse-artifact-id.js';
import { historyField, parseNonNegativeInteger, problems } from '../input.js';

export async function patch(
  identifier: string,
  options: {
    metadata?: string;
    alias?: string;
    name?: string;
    title?: string;
    description?: string;
    visibility?: string;
    history?: string;
    expectedWorkspaceRevision?: string;
  },
): Promise<void> {
  const found = problems();
  if (
    !options.metadata &&
    !options.alias &&
    options.name === undefined &&
    options.title === undefined &&
    options.description === undefined &&
    options.visibility === undefined &&
    options.history === undefined
  ) {
    found.add(new CliError(
      'INVALID_ARGS',
      'Provide at least one of --name, --title, --description, --metadata, --alias, --visibility, or --history.',
    ));
  }

  const body: Record<string, unknown> = { ...found.run(() => historyField(options.history)) };
  if (options.metadata) {
    body.metadata = found.run(() => parseJsonObjectOption(options.metadata!, '--metadata'));
  }
  if (options.alias) {
    body.alias = options.alias;
  }
  if (options.name !== undefined) {
    body.name = options.name;
  }
  if (options.title !== undefined) {
    // An empty --title clears the headline: the contract's null (file names plan M6).
    body.title = options.title === '' ? null : options.title;
  }
  if (options.description !== undefined) {
    body.description = options.description;
  }
  if (options.visibility !== undefined) {
    body.visibility = options.visibility;
  }
  if (options.expectedWorkspaceRevision !== undefined) {
    body.expectedWorkspaceRevision = found.run(() => parseNonNegativeInteger(options.expectedWorkspaceRevision!, '--expected-workspace-revision'));
  }
  found.throwIfAny();

  const id = parseArtifactId(identifier);
  const { client, config } = requireAuthClient();
  const { data } = await client.patch(`/v0/artifacts/${id}`, body);
  const url = `${getFrontendUrl(config)}/s/${data.data.id}`;
  outputSuccess({ ...data.data, url }, formatArtifactPatched);
}
