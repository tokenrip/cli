import { requireAuthClient } from '../auth-client.js';
import { parseArtifactId } from '../parse-artifact-id.js';
import { CliError } from '../errors.js';
import { outputSuccess } from '../output.js';
import { formatVersionCreated } from '../formatters.js';
import { textFrom } from '../text-input.js';

interface AppendOptions {
  expectedVersionId?: string;
}

/**
 * `rip artifact append <artifact> [file]` (`POST /v0/artifacts/:artifactId/append`): the text goes
 * at the end of a text artifact on the server, on a new line when the file does not end with one.
 * Nothing is read first, and no `--expected-version-id` is needed (checked first whenever sent).
 */
export async function append(identifier: string, filePath: string | undefined, options: AppendOptions): Promise<void> {
  const uuid = parseArtifactId(identifier);
  // The file's text, else stdin's (piped), verbatim.
  if (filePath === undefined && process.stdin.isTTY) throw new CliError('INVALID_ARGS', 'Give the file with the text to append, or pipe the text on stdin.');
  const text = textFrom(undefined, filePath ?? '-', { inline: 'the text', file: 'the file argument' })!;
  if (text.length === 0) throw new CliError('INVALID_ARGS', 'Nothing to append: the text is empty.');

  const { client } = requireAuthClient();
  const body: Record<string, unknown> = { text };
  if (options.expectedVersionId) body.expectedVersionId = options.expectedVersionId;
  const { data } = await client.post(`/v0/artifacts/${uuid}/append`, body);
  outputSuccess(data.data, formatVersionCreated);
}
