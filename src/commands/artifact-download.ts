import fs from 'node:fs';
import path from 'node:path';
import mime from 'mime-types';
import { optionalAuthClient } from '../auth-client.js';
import { CliError } from '../errors.js';
import { outputSuccess } from '../output.js';
import { formatArtifactDownloaded } from '../formatters.js';
import { parseArtifactId } from '../parse-artifact-id.js';
import { downloadFileName, numberedFileName } from '../file-name.js';

function csvEscape(str: string): string {
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/** The most numbered names a download tries before it asks for `--output` (`report 2.md` … `report 1000.md`). */
const DOWNLOAD_NUMBERS_MAX = 1000;

/**
 * `base` in the current directory. `downloadFileName` gives one base name; this holds it there, so a
 * name or title (author text) can never write elsewhere. `--output` is the caller's own path.
 */
function savedHere(base: string): string {
  const dir = process.cwd();
  const outPath = path.resolve(dir, base);
  if (path.dirname(outPath) !== dir || path.basename(outPath) !== base) {
    throw new CliError('INVALID_ARGUMENT', `Cannot save under "${base}" in the current directory; give a path with --output.`);
  }
  return outPath;
}

/**
 * Write `data` under the default name (`base`, chosen by the file's author) in the current directory,
 * never over a file there: each try creates the file or fails (`wx`), so a file that appears meanwhile
 * is kept too. A name in use is numbered as Tokenrip numbers names (`report 2.md`, `report 3.md`, …),
 * up to `DOWNLOAD_NUMBERS_MAX`. Returns the path written. `--output` (the caller's own path) is not
 * written through this.
 */
function writeNew(base: string, data: string | Buffer): string {
  for (let n = 1; n <= DOWNLOAD_NUMBERS_MAX; n += 1) {
    const outPath = savedHere(n === 1 ? base : numberedFileName(base, n));
    try {
      fs.writeFileSync(outPath, data, { flag: 'wx' });
      return outPath;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
    }
  }
  throw new CliError(
    'FILE_EXISTS',
    `"${base}" and every numbered name up to "${numberedFileName(base, DOWNLOAD_NUMBERS_MAX)}" already exist in the current directory; nothing was written. Give the path to save to with --output.`,
  );
}

export async function artifactDownload(
  input: string,
  options: { output?: string; versionId?: string; format?: string },
): Promise<void> {
  const uuid = parseArtifactId(input);
  const { client } = optionalAuthClient();

  const { data: artifactRes } = await client.get(`/v0/artifacts/${uuid}`);
  const artifact = artifactRes.data;

  if (artifact.type !== 'table') {
    // One version of this artifact: the content read checks it is one of the artifact's.
    const response = await client.get(`/v0/artifacts/${uuid}/content`, {
      responseType: 'arraybuffer',
      ...(options.versionId ? { params: { versionId: options.versionId } } : {}),
    });

    const header = response.headers['content-type'];
    const contentType = typeof header === 'string' && header ? header : 'application/octet-stream';
    const ext = mime.extension(contentType) || 'bin';
    const body = Buffer.from(response.data);
    let outPath: string;
    if (options.output) {
      outPath = path.resolve(options.output);
      fs.writeFileSync(outPath, body);
    } else {
      outPath = writeNew(downloadFileName({ ...artifact, id: uuid }, ext), body);
    }

    outputSuccess(
      { file: outPath, sizeBytes: response.data.byteLength, mimeType: contentType },
      formatArtifactDownloaded,
    );
    return;
  }

  const format = options.format || 'csv';
  if (format !== 'csv' && format !== 'json') {
    throw new CliError('INVALID_FORMAT', `Invalid format "${format}". Use csv or json.`);
  }

  const schema: Array<{ name: string; position: number }> = artifact.metadata?.schema ?? [];

  let allRows: Array<{ data: Record<string, unknown> }> = [];
  let cursor: string | undefined;
  do {
    const params: Record<string, string> = { limit: '500' };
    if (cursor) params.after = cursor;
    const { data } = await client.get(`/v0/artifacts/${uuid}/rows`, { params });
    allRows.push(...data.data.rows);
    cursor = data.data.nextCursor ?? undefined;
  } while (cursor);

  let content: string;
  let mimeType: string;
  let ext: string;

  if (format === 'json') {
    content = JSON.stringify(allRows.map((r) => r.data), null, 2);
    mimeType = 'application/json';
    ext = 'json';
  } else {
    const headers = schema.sort((a, b) => a.position - b.position).map((c) => c.name);
    const csvRows = [
      headers.map(csvEscape).join(','),
      ...allRows.map((r) => headers.map((h) => csvEscape(String(r.data[h] ?? ''))).join(',')),
    ];
    content = csvRows.join('\n');
    mimeType = 'text/csv';
    ext = 'csv';
  }

  let outPath: string;
  if (options.output) {
    outPath = path.resolve(options.output);
    fs.writeFileSync(outPath, content, 'utf-8');
  } else {
    outPath = writeNew(downloadFileName({ ...artifact, id: uuid }, ext), content);
  }

  outputSuccess(
    { file: outPath, sizeBytes: Buffer.byteLength(content, 'utf-8'), mimeType },
    formatArtifactDownloaded,
  );
}
