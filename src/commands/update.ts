import fs from 'node:fs';
import FormData from 'form-data';
import { requireAuthClient } from '../auth-client.js';
import { parseArtifactId } from '../parse-artifact-id.js';
import { CliError, toCliError } from '../errors.js';
import { parseExpectedVersionId, problems } from '../input.js';
import { ERROR_HINTS, outputSuccess } from '../output.js';
import { formatDryRun, formatVersionCreated } from '../formatters.js';
import { inputFile } from '../text-input.js';

interface UpdateOptions {
  description?: string;
  context?: string;
  name?: string;
  title?: string;
  alias?: string;
  expectedVersionId?: string;
  keepPrevious?: boolean;
  find?: string[];
  replace?: string[];
  dryRun?: boolean;
}

/**
 * The edits `--find` / `--replace` name, paired in order (the first find with the first replace).
 * Unequal counts are a usage error, before any request.
 */
export function pairEdits(find: readonly string[] = [], replace: readonly string[] = []): Array<{ find: string; replace: string }> {
  if (find.length !== replace.length) {
    throw new CliError('INVALID_ARGS', `Each --find needs a --replace (they pair in order): got ${find.length} --find and ${replace.length} --replace.`);
  }
  return find.map((text, index) => ({ find: text, replace: replace[index]! }));
}

/** `NAME_TAKEN` on update's follow-up rename: the version stands, so the retry is a patch, never another update. */
export const UPDATE_NAME_TAKEN_HINT = "A file's name is unique in its folder, ignoring capitals. The content is in place: retry the rename with `rip artifact patch` and another name, not with update.";

/** Any other refusal of the follow-up patch: a code's own hint speaks of a command that changed nothing, and may say to run it again. */
export const UPDATE_FOLLOW_UP_HINT = 'The new version stands. What is left is the `rip artifact patch` above: send it alone, once what refused it has passed or been put right. Another update would publish the content again.';

/** `value` as one shell word: in single quotes, each `'` closed, escaped and reopened. */
function shellWord(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

/**
 * The follow-up patch's failure, after the new version was published, or was not needed (`unchanged`:
 * the content was there already): its own error (code, details, hint), saying the content stands and
 * only the metadata failed, with the `rip artifact patch` that retries it, so an agent does not rerun
 * the update and publish the same content twice. `--json` carries the version that holds the content
 * as `partial` (`artifactId`, `version`, `versionId`, and `unchanged` where the update made none).
 */
function followUpError(err: unknown, id: string, version: Record<string, unknown>, options: UpdateOptions): CliError {
  const error = toCliError(err);
  const asked = [
    ...(options.name !== undefined ? [{ what: 'rename', flag: `--name ${shellWord(options.name)}` }] : []),
    ...(options.title !== undefined ? [{ what: 'new title', flag: `--title ${shellWord(options.title)}` }] : []),
    ...(options.alias !== undefined ? [{ what: 'new alias', flag: `--alias ${shellWord(options.alias)}` }] : []),
  ];
  const what = asked.map((a) => a.what);
  const words = what.length === 1 ? `the ${what[0]} was` : `the ${what.slice(0, -1).join(', ')} and ${what[what.length - 1]} were`;
  const unchanged = version.unchanged === true;
  const held = typeof version.version === 'number' ? `Version ${version.version}` : unchanged ? 'The current version' : 'The new version';
  const stands = unchanged ? `${held} already held this content` : `${held} was published`;
  // The heading of several problems speaks of the patch alone, after a version was published.
  const refused = error.errors ? error.message.replace(/^Nothing was changed\./, `${stands}; nothing else was changed.`) : error.message;
  error.message = `${refused}\n${stands}; only ${words} refused, so do not run update again. `
    + `Retry ${asked.length === 1 ? 'it' : 'them'} with \`rip artifact patch ${id} ${asked.map((a) => a.flag).join(' ')}\`.`;
  // The file hint's "choose another name with --name" would send an agent back to update; the patch retry stands.
  error.hints = { NAME_TAKEN: UPDATE_NAME_TAKEN_HINT };
  if (error.code !== 'NAME_TAKEN' && ERROR_HINTS[error.code]) error.hint = UPDATE_FOLLOW_UP_HINT;
  error.partial = {
    artifactId: id,
    ...(typeof version.version === 'number' ? { version: version.version } : {}),
    ...(typeof version.id === 'string' ? { versionId: version.id } : {}),
    ...(unchanged ? { unchanged } : {}),
  };
  return error;
}

/**
 * A new version of the artifact's own type (AR-1: no `--type`), from a file or from edits (exactly
 * one). With a file, a text artifact (markdown, html, csv, …) takes the file's text as `content`;
 * a file artifact takes the file as an upload; the artifact is read first to tell which. Edits
 * (`--find` / `--replace` pairs) apply on the server to the current text, sent as JSON with no
 * read first.
 */
export async function update(identifier: string, filePath: string | undefined, options: UpdateOptions): Promise<void> {
  const uuid = parseArtifactId(identifier);
  const found = problems();
  const edits = found.run(() => pairEdits(options.find, options.replace)) ?? [];
  const edited = !!(options.find?.length || options.replace?.length);
  if (filePath !== undefined && edited) found.add(new CliError('INVALID_ARGS', 'Give a file or --find/--replace edits, not both.'));
  if (filePath === undefined && !edited) found.add(new CliError('INVALID_ARGS', 'Give the file with the new content, or --find/--replace edits.'));
  const absPath = filePath === undefined ? undefined : found.run(() => inputFile(filePath));
  const expectedVersionId = options.expectedVersionId === undefined ? undefined : found.run(() => parseExpectedVersionId(options.expectedVersionId!));
  found.throwIfAny();

  if (options.dryRun) {
    outputSuccess({ dryRun: true, action: 'would update', artifactId: uuid, ...(absPath ? { file: absPath } : { edits: edits.length }) }, formatDryRun);
    return;
  }

  const { client } = requireAuthClient();
  const fields: Record<string, unknown> = {};
  if (options.description) fields.description = options.description;
  if (options.context) fields.creatorContext = options.context;
  if (expectedVersionId !== undefined) fields.expectedVersionId = expectedVersionId;
  if (options.keepPrevious) fields.keepPrevious = true;

  let result: Record<string, unknown>;
  if (absPath === undefined) {
    // Edits: the server applies them to the current text, so nothing is read first.
    const { data } = await client.post(`/v0/artifacts/${uuid}/versions`, { edits, ...fields });
    result = data.data;
  } else {
    const { data: current } = await client.get(`/v0/artifacts/${uuid}`);
    if (current?.data?.type !== 'file') {
      // A text artifact: the version is the file's text, of the artifact's own type.
      const { data } = await client.post(`/v0/artifacts/${uuid}/versions`, { content: fs.readFileSync(absPath, 'utf-8'), ...fields });
      result = data.data;
    } else {
      // A file artifact: upload the file as it is (a multipart field is text).
      const form = new FormData();
      form.append('file', fs.createReadStream(absPath));
      for (const [key, value] of Object.entries(fields)) form.append(key, String(value));
      const { data } = await client.post(`/v0/artifacts/${uuid}/versions`, form, {
        headers: form.getHeaders(),
        maxContentLength: Infinity,
        maxBodyLength: Infinity,
      });
      result = data.data;
    }
  }

  // Name / title / alias are artifact-level metadata, not version content — apply them
  // with a follow-up PATCH so a republish-and-rename is one command (Moa
  // debrief §3.3). The new version is already created above; if the PATCH
  // fails, the error says the version stands, so the update is not run again.
  if (options.name !== undefined || options.title !== undefined || options.alias !== undefined) {
    const patchBody: Record<string, unknown> = {};
    if (options.name !== undefined) patchBody.name = options.name;
    // An empty --title clears the headline: null, as `rip artifact patch --title ''` sends.
    if (options.title !== undefined) patchBody.title = options.title === '' ? null : options.title;
    if (options.alias !== undefined) patchBody.alias = options.alias;
    if (typeof result.workspaceRevision === 'number') patchBody.expectedWorkspaceRevision = result.workspaceRevision;
    let patched: { data: Record<string, unknown> };
    try {
      ({ data: patched } = await client.patch(`/v0/artifacts/${uuid}`, patchBody));
    } catch (err) {
      throw followUpError(err, uuid, result, options);
    }
    result = { ...result, name: patched.data.name ?? result.name, title: options.title === '' ? null : patched.data.title ?? result.title, alias: patched.data.alias };
    // The rename made the new name findable: the waiting links it matched (links plan L6), as the patch sent them.
    if (patched.data.linksMatched !== undefined) result.linksMatched = patched.data.linksMatched;
  }

  outputSuccess(result, formatVersionCreated);
}
