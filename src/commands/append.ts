import { requireAuthClient } from '../auth-client.js';
import { parseArtifactId } from '../parse-artifact-id.js';
import { CliError } from '../errors.js';
import { parseExpectedVersionId, problems } from '../input.js';
import { outputSuccess } from '../output.js';
import { formatVersionCreated } from '../formatters.js';
import { textInto } from '../text-input.js';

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
  const found = problems();
  const body: Record<string, unknown> = {};
  if (filePath === undefined && process.stdin.isTTY) found.add(new CliError('INVALID_ARGS', 'Give the file with the text to append, or pipe the text on stdin.'));
  else textInto(found, undefined, filePath ?? '-', { inline: 'the text', file: 'the file argument' }, (text) => {
    if (text.length === 0) throw new CliError('INVALID_ARGS', 'Nothing to append: the text is empty.');
    body.text = text;
  });
  if (options.expectedVersionId !== undefined) body.expectedVersionId = found.run(() => parseExpectedVersionId(options.expectedVersionId!));
  found.throwIfAny();

  const { client } = requireAuthClient();
  const { data } = await client.post(`/v0/artifacts/${uuid}/append`, body);
  outputSuccess(data.data, formatVersionCreated);
}
