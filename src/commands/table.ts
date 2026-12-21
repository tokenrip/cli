import fs from 'node:fs';
import path from 'node:path';
import { optionalAuthClient, requireAuthClient } from '../auth-client.js';
import { CliError } from '../errors.js';
import { outputSuccess } from '../output.js';
import { getFrontendUrl } from '../config.js';
import { formatArtifactCreated, formatDryRun, formatTableRows, formatRowsAppended, formatRowUpdated, formatRowsDeleted } from '../formatters.js';
import { parseRevision, parseRevisionMap, problems, readEach } from '../input.js';
import { parseJsonObjectArrayOption, parseJsonObjectOption, parseJsonOption } from '../json.js';
import { parseArtifactId } from '../parse-artifact-id.js';
import { inputFile } from '../text-input.js';
import { addHomeFields, addWorkspaceFields, artifactCreatedPayload, refuseTableOptions } from './publish.js';

/**
 * `rip table create`, and `rip artifact publish --type table`: one `POST /v0/artifacts` with
 * `type: 'table'`. The columns come from `--schema` or `--schema-file`; `--from-csv` sends the file
 * as the table's `content`, which imports its rows (a schema then types the columns). `parent`,
 * `context` and `refs` are publish's lineage flags; `table create` has none. `found` holds what publish
 * found wrong already, refused with what is wrong here.
 */
export async function tableCreate(
  title: string | undefined,
  options: {
    name?: string;
    schema?: string;
    schemaFile?: string;
    fromCsv?: string;
    headers?: boolean;
    strict?: boolean;
    description?: string;
    alias?: string;
    parent?: string;
    context?: string;
    refs?: string;
    team?: string;
    folder?: string;
    visibility?: string;
    workspaceId?: string;
    dryRun?: boolean;
  },
  found = problems(),
): Promise<void> {
  if (options.schema === undefined && options.schemaFile === undefined && options.fromCsv === undefined) {
    found.add(new CliError('INVALID_ARGS', 'A table needs its columns: provide --schema <json>, --schema-file <path> or --from-csv <file>.'));
  }
  if (options.schema !== undefined && options.schemaFile !== undefined) {
    found.add(new CliError('INVALID_ARGS', 'Provide either --schema or --schema-file, not both.'));
  }
  refuseTableOptions(found, {
    csv: options.fromCsv !== undefined, schema: options.schema !== undefined || options.schemaFile !== undefined, headers: options.headers, strict: options.strict,
  });

  let schema: unknown;
  if (options.schema !== undefined) schema = found.run(() => parseJsonOption(options.schema!, '--schema'));
  if (options.schemaFile !== undefined) {
    schema = found.run(() => parseJsonOption(fs.readFileSync(inputFile(options.schemaFile!), 'utf-8'), options.schemaFile!));
  }
  const csvPath = options.fromCsv === undefined ? undefined : found.run(() => inputFile(options.fromCsv!));
  found.throwIfAny();

  // Without --name the server works the name out from the title (file names design § 5.3).
  const body: Record<string, unknown> = { type: 'table', ...(options.name ? { name: options.name } : {}) };
  if (csvPath !== undefined) {
    const content = fs.readFileSync(csvPath, 'utf-8');
    const csvTitle = title || path.basename(csvPath, path.extname(csvPath));
    if (options.dryRun) {
      outputSuccess({ dryRun: true, action: 'would create table from csv', name: options.name, title: csvTitle, rows: content.split('\n').length }, formatDryRun);
      return;
    }
    // A table with CSV content imports its rows (the server's one selector for CSV import).
    body.content = content;
    body.title = csvTitle;
    if (options.headers) body.headers = true;
    if (schema !== undefined) body.schema = schema;
  } else {
    const schemaTitle = title || 'Untitled Table';
    if (options.dryRun) {
      outputSuccess({ dryRun: true, action: 'would create table', name: options.name, title: schemaTitle, schema }, formatDryRun);
      return;
    }
    body.title = schemaTitle;
    body.schema = schema;
  }
  // An empty description is not sent: the server stores a blank one as none anyway.
  if (options.description) body.description = options.description;
  if (options.alias) body.alias = options.alias;
  if (options.parent) body.parentArtifactId = options.parent;
  if (options.context) body.creatorContext = options.context;
  if (options.refs) body.inputReferences = options.refs.split(',').map((r) => r.trim());
  addHomeFields(body, options);
  // No publicAsset or metadata: a table is never a public asset and keeps its schema in metadata.
  if (options.visibility) body.visibility = options.visibility;
  if (options.strict) body.strict = true;
  addWorkspaceFields(body, options);

  const { client, config } = requireAuthClient();
  const { data } = await client.post('/v0/artifacts', body);
  const url = data.data.url || `${getFrontendUrl(config)}/s/${data.data.id}`;
  outputSuccess(artifactCreatedPayload(data.data, url, options.alias), formatArtifactCreated);
}

export async function tableAppend(
  identifier: string,
  options: { data?: string; file?: string; upsert?: boolean; expectedTableRevision?: string },
): Promise<void> {
  const uuid = parseArtifactId(identifier);
  const found = problems();
  const rows = found.run(() => {
    if (options.file && options.data) throw new CliError('INVALID_ARGS', 'Provide --data or --file, not both.');
    if (options.file) return parseJsonObjectArrayOption(fs.readFileSync(inputFile(options.file), 'utf-8'), '--file');
    if (options.data) return parseJsonObjectArrayOption(options.data, '--data');
    throw new CliError('MISSING_FIELD', 'Provide --data or --file');
  });

  const body: Record<string, unknown> = { rows };
  // Upsert matches on the table's key (its unique: true column); a table without one refuses NO_TABLE_KEY.
  if (options.upsert) body.upsert = true;
  if (options.expectedTableRevision !== undefined) body.expectedTableRevision = found.run(() => tableRevisionOption(options.expectedTableRevision!));
  found.throwIfAny();
  const { client } = requireAuthClient();
  const { data } = await client.post(`/v0/artifacts/${uuid}/rows`, body);
  // `data` is the array of rows, so the reply's hints sit beside it; the receipt carries them.
  outputSuccess({ rows: data.data, count: data.data.length, ...(data.hints ? { hints: data.hints } : {}) }, formatRowsAppended);
}

/** `rip table rows --all`: rows a call (the server's most) and where the walk stops. */
export const TABLE_ROWS_ALL_PAGE = 5000;
export const TABLE_ROWS_ALL_CAP = 10_000;

type TableRowsPage = {
  rows: Array<{ id: string }>;
  nextCursor: string | null;
  total?: number;
  missingFields?: string[];
  /** `--all` keeps the first page's: a change mid-read then conflicts when it is sent back (design §8). */
  tableRevision?: number;
};

export async function tableRows(
  identifier: string,
  options: {
    limit?: string;
    after?: string;
    before?: string;
    sortBy?: string;
    sortOrder?: string;
    filter?: string[];
    fields?: string;
    includeTotal?: boolean;
    all?: boolean;
  },
): Promise<void> {
  const found = problems();
  if (options.all && (options.limit || options.before)) {
    found.add(new CliError('INVALID_ARGS', '--all reads every page from the start (or from --after): it does not go with --limit or --before.'));
  }
  const uuid = parseArtifactId(identifier);
  const params: Record<string, string> = {};
  if (options.limit) params.limit = options.limit;
  if (options.after) params.after = options.after;
  if (options.before) params.before = options.before;
  if (options.sortBy) params.sortBy = options.sortBy;
  if (options.sortOrder) params.sortOrder = options.sortOrder;
  if (options.fields) params.fields = options.fields;
  if (options.includeTotal) params.includeTotal = 'true';
  found.run(() => readEach(options.filter ?? [], (f) => {
    // Split on the first '=' so an operator suffix in the key survives:
    // `revenue[gte]=75` → `filters.revenue[gte]=75`. Without a column before it the filter says nothing.
    const eq = f.indexOf('=');
    if (eq <= 0) throw new CliError('INVALID_ARGS', `--filter takes column=value (or column[op]=value, e.g. revenue[gte]=75).`);
    params[`filters.${f.slice(0, eq)}`] = f.slice(eq + 1);
  }));
  found.throwIfAny();
  // A table anyone may read (link or public) reads without signing in, as the route does.
  const { client } = optionalAuthClient();

  if (!options.all) {
    const { data } = await client.get(`/v0/artifacts/${uuid}/rows`, { params });
    outputSuccess(data.data, formatTableRows);
    return;
  }

  // Every page with the same filters, sort and fields, following `nextCursor` (a row id) until it is
  // null or the cap is reached; the total is asked for once. A cursor the server repeats stops the walk.
  const { includeTotal: _total, after: _after, ...walkParams } = params;
  const result: TableRowsPage = { rows: [], nextCursor: null };
  let cursor: string | undefined = options.after;
  let first = true;
  for (;;) {
    const pageParams: Record<string, string> = { ...walkParams, limit: String(TABLE_ROWS_ALL_PAGE) };
    if (cursor) pageParams.after = cursor;
    if (first && options.includeTotal) pageParams.includeTotal = 'true';
    const { data } = await client.get(`/v0/artifacts/${uuid}/rows`, { params: pageParams });
    const page = data.data as TableRowsPage;
    if (first && typeof page.total === 'number') result.total = page.total;
    if (first && Array.isArray(page.missingFields)) result.missingFields = page.missingFields;
    if (first && typeof page.tableRevision === 'number') result.tableRevision = page.tableRevision;
    first = false;
    result.rows.push(...page.rows);
    const next = typeof page.nextCursor === 'string' ? page.nextCursor : null;
    if (result.rows.length >= TABLE_ROWS_ALL_CAP) {
      const more = next !== null || result.rows.length > TABLE_ROWS_ALL_CAP;
      result.rows.length = TABLE_ROWS_ALL_CAP;
      result.nextCursor = more ? result.rows[TABLE_ROWS_ALL_CAP - 1].id : null;
      break;
    }
    if (next === null) break;
    if (next === cursor) {
      throw new CliError('ROWS_CURSOR_REPEATED', `The server answered the cursor it was given, so the read stopped after ${result.rows.length} rows instead of repeating that page.`);
    }
    cursor = next;
  }
  outputSuccess(result as unknown as Record<string, unknown>, formatTableRows);
}

/** `--expected-table-revision`: a whole number of at least 1, refused locally otherwise. */
const tableRevisionOption = (value: string): number => parseRevision(value, 'rip table rows <table> --json', '--expected-table-revision');

/** `PUT /v0/rows/:rowId`: the row id names its table. */
export async function tableUpdate(
  rowId: string,
  options: { data: string; expectedRevision?: string; expectedTableRevision?: string },
): Promise<void> {
  const found = problems();
  const parsed = found.run(() => parseJsonObjectOption(options.data, '--data'));
  const expectedRevision = options.expectedRevision === undefined ? undefined : found.run(() => parseRevision(options.expectedRevision!, 'rip table rows <table> --json'));
  const expectedTableRevision = options.expectedTableRevision === undefined ? undefined : found.run(() => tableRevisionOption(options.expectedTableRevision!));
  found.throwIfAny();
  const { client } = requireAuthClient();
  const { data } = await client.put(`/v0/rows/${encodeURIComponent(rowId)}`, {
    data: parsed,
    expectedRevision,
    expectedTableRevision,
  });
  outputSuccess(data.data, formatRowUpdated);
}

/**
 * `DELETE /v0/rows`: rows of one table by their own ids, named as arguments (each may be a comma
 * list) or with `--row-ids`, one form a call. Both together is also the retired
 * `delete <table> --row-ids …`, so that refusal says the table is not named.
 */
export async function tableDelete(
  rowIds: string[],
  options: { rowIds?: string; expectedRevisions?: string; expectedTableRevision?: string },
): Promise<void> {
  const found = problems();
  if (rowIds.length > 0 && options.rowIds !== undefined) {
    found.add(new CliError('INVALID_ARGS', 'Name the rows as arguments or with --row-ids, not both. A row id names its table, so the table is not named: rip table delete <rowId> <rowId>'));
  }
  const ids = (options.rowIds !== undefined ? [options.rowIds] : rowIds)
    .flatMap((named) => named.split(',')).map((s) => s.trim()).filter((s) => s.length > 0);
  if (ids.length === 0) {
    found.add(new CliError('INVALID_ARGS', 'Name the rows to delete: rip table delete <rowId> <rowId> (or --row-ids <id,id>)'));
  }
  const expectedTableRevision = options.expectedTableRevision === undefined ? undefined : found.run(() => tableRevisionOption(options.expectedTableRevision!));
  const expectedRevisions = options.expectedRevisions === undefined ? undefined : found.run(() => parseRevisionMap(options.expectedRevisions!, '--expected-revisions'));
  found.throwIfAny();
  const { client } = requireAuthClient();
  // The server's count: an id that names no row you can read is skipped, not deleted.
  const { data } = await client.delete('/v0/rows', {
    data: { ids, expectedRevisions, expectedTableRevision },
  });
  // The table's revision is there only when the named rows resolved a table.
  const receipt = (data as { data: { deleted: number; tableRevision?: number } }).data;
  outputSuccess(
    { deleted: receipt.deleted, ...(typeof receipt.tableRevision === 'number' ? { tableRevision: receipt.tableRevision } : {}) },
    formatRowsDeleted,
  );
}
