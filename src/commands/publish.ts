import { problems, type Problems } from '../input.js';
import fs from 'node:fs';
import { requireAuthClient } from '../auth-client.js';
import { CliError } from '../errors.js';
import { outputSuccess } from '../output.js';
import { formatArtifactCreated, formatDryRun } from '../formatters.js';
import { parseJsonObjectOption, parseJsonOption } from '../json.js';
import { getFrontendUrl } from '../config.js';
import { resolveTeam, resolveTeams } from '../teams.js';
import { defaultFileName } from '../file-name.js';
import { inputFile } from '../text-input.js';

const VALID_TYPES = ['markdown', 'html', 'chart', 'code', 'text', 'json', 'table', 'csv'] as const;
type ContentType = (typeof VALID_TYPES)[number];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Where the new artifact is filed and who it is shared with: `--team` lists the teams to share it
 * with (`teams`); its first team also scopes a `--folder` slug (`team`), and is sent only then (a
 * folder id needs no scope, and with no folder the server has nothing to scope).
 */
export function addHomeFields(body: Record<string, unknown>, options: { team?: string; folder?: string }): void {
  if (options.team) body.teams = resolveTeams(options.team.split(',').map((t) => t.trim()));
  if (options.folder) {
    body.folder = options.folder;
    if (options.team && !UUID.test(options.folder)) body.team = resolveTeam(options.team.split(',')[0]!.trim());
  }
}

export function addWorkspaceFields(body: Record<string, unknown>, options: { workspaceId?: string }): void {
  if (options.workspaceId) body.workspaceId = options.workspaceId;
}

/** A create receipt's description as the server sent it (its first line, `descriptionCut`), when it sent one. */
export function describedFields(data: { description?: string | null; descriptionCut?: boolean }): Record<string, unknown> {
  return data.description === undefined ? {} : { description: data.description, descriptionCut: data.descriptionCut ?? false };
}

/** A receipt's name as the server sent it, and `numbered` when Tokenrip numbered it; nothing from an older server. */
export function namedFields(data: { name?: string | null; numbered?: unknown }): Record<string, unknown> {
  return {
    ...(data.name === undefined ? {} : { name: data.name }),
    ...(data.numbered === undefined ? {} : { numbered: data.numbered }),
  };
}

/**
 * Standard create-response payload: the artifact's one `id` (agent call friction design G0: the CLI
 * reads and prints `id`) and the `alias` the caller set, so scripts don't print `None` looking for a
 * field publish never returned (Moa debrief §3.6). `aliasFallback` is the `--alias` we sent, used
 * when the backend response doesn't echo it. Its `name`, and `numbered` when Tokenrip numbered the name
 * because the folder held it (file names plan M5). The server's write hints (`add-description` on a
 * workspace file created with no description) ride along, so `outputSuccess` prints them.
 */
export function artifactCreatedPayload(
  data: {
    id: string; url?: string; name?: string | null; numbered?: unknown; title?: string | null; type?: string; currentVersionId?: string; alias?: string; rawUrl?: string | null; publicUrl?: string;
    workspaceId?: string; workspaceRevision?: number; description?: string | null; descriptionCut?: boolean; hints?: unknown[];
    contentLinks?: unknown; linksMatched?: unknown;
  },
  url: string,
  aliasFallback: string | undefined,
): Record<string, unknown> {
  const alias = data.alias ?? aliasFallback ?? null;
  return {
    id: data.id,
    ...(alias ? { alias } : {}),
    url,
    rawUrl: data.rawUrl ?? null,
    ...namedFields(data),
    title: data.title,
    ...describedFields(data),
    type: data.type,
    currentVersionId: data.currentVersionId,
    publicUrl: data.publicUrl ?? null,
    ...(data.workspaceId ? { workspaceId: data.workspaceId, workspaceRevision: data.workspaceRevision } : {}),
    ...(data.hints ? { hints: data.hints } : {}),
    ...linkFields(data),
  };
}

/** A write's links (links plan L6) as the server sent them: the save's receipt (`contentLinks`) and what its name matched (`linksMatched`), each only when sent. */
export function linkFields(data: { contentLinks?: unknown; linksMatched?: unknown }): Record<string, unknown> {
  return {
    ...(data.contentLinks === undefined ? {} : { contentLinks: data.contentLinks }),
    ...(data.linksMatched === undefined ? {} : { linksMatched: data.linksMatched }),
  };
}

/** What does not go together on a table, its rows imported from CSV (`csv`: a file or inline) or none yet. */
export function refuseTableOptions(found: Problems, options: { csv: boolean; schema: boolean; headers?: boolean; strict?: boolean }): void {
  const refuse = (message: string): void => found.add(new CliError('INVALID_ARGS', message));
  if (options.csv && options.strict) refuse('A table imported from CSV is not strict: --strict applies to a table created from --schema.');
  if (options.headers && !options.csv) refuse('--headers applies to CSV imported into a table (--from-csv).');
  // The server refuses the pair (SCHEMA_AND_HEADERS_CONFLICT): with a schema every CSV line is data.
  if (options.headers && options.csv && options.schema) refuse('Name the columns of a CSV one way: --headers (the first line names them) or a schema, --schema or --schema-file (every line is a row).');
}

export async function publish(
  filePath: string | undefined,
  options: {
    type: string;
    name?: string;
    title?: string;
    description?: string;
    content?: string;
    parent?: string;
    context?: string;
    refs?: string;
    schema?: string;
    alias?: string;
    headers?: boolean;
    fromCsv?: boolean;
    dryRun?: boolean;
    team?: string;
    folder?: string;
    metadata?: string;
    publicAsset?: boolean;
    visibility?: string;
    strict?: boolean;
    workspaceId?: string;
  },
): Promise<void> {
  const found = problems();
  const refuse = (message: string): void => found.add(new CliError('INVALID_ARGS', message));
  if (!VALID_TYPES.includes(options.type as ContentType)) {
    found.add(new CliError('INVALID_TYPE', `Type must be one of: ${VALID_TYPES.join(', ')}`));
  }
  const isTable = options.type === 'table';
  if (isTable) {
    // What a table does not store is refused here rather than sent (the server refuses it too).
    if (options.metadata) refuse('A table keeps its schema in metadata: use --schema (and --strict) instead of --metadata.');
    if (options.publicAsset) refuse('A table cannot be a public asset.');
  } else {
    const given = [options.schema !== undefined && '--schema', options.strict && '--strict', options.fromCsv && '--from-csv', options.headers && '--headers'].filter(Boolean);
    if (given.length) refuse(`${given.join(', ').replace(/, ([^,]+)$/, ' and $1')} ${given.length === 1 ? 'goes' : 'go'} with --type table only.`);
  }
  const parsedMetadata = options.metadata ? found.run(() => parseJsonObjectOption(options.metadata!, '--metadata')) : undefined;
  const schema = isTable && options.schema ? found.run(() => parseJsonOption(options.schema!, '--schema')) : undefined;

  // Validate: exactly one of {filePath, --content}. We treat empty string the
  // same as missing so `publish('', ...)` behaves like the no-arg case.
  const hasFile = filePath !== undefined && filePath !== '';
  const hasContent = options.content !== undefined;
  const isSchemaOnlyTable = isTable && options.schema && !options.fromCsv;
  if (hasFile && hasContent) refuse('Provide either a file or --content, not both.');
  if (!hasFile && !hasContent && !isSchemaOnlyTable) {
    refuse('Provide either a file or --content.');
    found.throwIfAny();
  }

  // A table from a file or a schema alone is created by the one function `rip table create` runs: the
  // positional file is the CSV with --from-csv, else the schema file. Its problems join these.
  if (isTable && !hasContent) {
    if (hasFile && isSchemaOnlyTable) refuse('Give the columns once: the file or --schema. When the file holds rows, add --from-csv.');
    const { tableCreate } = await import('./table.js');
    const { name, description, alias, parent, context, refs, team, folder, visibility, strict, workspaceId, headers, dryRun } = options;
    await tableCreate(options.title, {
      name, description, alias, parent, context, refs, team, folder, visibility, strict, workspaceId, headers, dryRun,
      ...(options.schema ? { schema: options.schema } : {}),
      ...(options.fromCsv ? { fromCsv: filePath! } : options.schema ? {} : { schemaFile: filePath! }),
    }, found);
    return;
  }

  // A table's inline content is CSV, its rows.
  if (isTable) refuseTableOptions(found, { csv: true, schema: !!options.schema, headers: options.headers, strict: options.strict });
  const absPath = hasFile ? found.run(() => inputFile(filePath!)) : undefined;
  found.throwIfAny();

  // The file's own name, cleaned as the server cleans one, is its name in lists and lookups, unless
  // --name gives another; the title is only the headline --title sets (file names design § 5.4). When
  // nothing of the base name survives the cleanup, no name is sent (JSON drops undefined).
  const name = options.name || (absPath && defaultFileName(absPath));

  if (options.dryRun) {
    const { title, type } = options;
    outputSuccess(absPath
      ? { dryRun: true, action: 'would publish', file: absPath, name, title, type, size: fs.statSync(absPath).size }
      : { dryRun: true, action: 'would publish inline', name, title, type, size: options.content!.length }, formatDryRun);
    return;
  }

  const { client, config } = requireAuthClient();
  const body: Record<string, unknown> = { type: options.type, content: absPath ? fs.readFileSync(absPath, 'utf-8') : options.content };
  if (name) body.name = name;
  if (options.title) body.title = options.title;
  // An empty description is not sent: it would store nothing.
  if (options.description) body.description = options.description;
  if (options.alias) body.alias = options.alias;
  if (options.parent) body.parentArtifactId = options.parent;
  if (options.context) body.creatorContext = options.context;
  if (options.refs) body.inputReferences = options.refs.split(',').map((r) => r.trim());
  addHomeFields(body, options);
  if (parsedMetadata) body.metadata = parsedMetadata;
  if (options.headers) body.headers = true;
  if (schema !== undefined) body.schema = schema;
  if (options.publicAsset) body.publicAsset = true;
  if (options.visibility) body.visibility = options.visibility;
  addWorkspaceFields(body, options);

  const { data } = await client.post('/v0/artifacts', body);

  const url = data.data.url || `${getFrontendUrl(config)}/s/${data.data.id}`;
  outputSuccess(artifactCreatedPayload(data.data, url, options.alias), formatArtifactCreated);
}
