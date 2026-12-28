import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { requireAuthClient } from '../auth-client.js';
import { isJsonMode, outputSuccess } from '../output.js';
import { CliError } from '../errors.js';
import { problems } from '../input.js';
import { formatDraftPartWritten, formatTaskSaved, draftPartKind, terminalText } from '../formatters.js';
import { taskPath, type TaskAttemptOption } from './task.js';
import { draftParts, type DraftPartOptions } from './task-parts.js';

/*
 * The work saved to a task (attempts and drafts plan M6): `rip task save` sends named parts, `rip task part` reads one
 * back. `rip task show` and `rip task start` print the draft whole.
 */

/** The most bytes one read of a part answers (the server's `DRAFT_PIECE_BYTES_MAX`). */
const PIECE_BYTES = 1_000_000;

export interface TaskSaveOptions extends TaskAttemptOption, DraftPartOptions {}

const invalid = (message: string): CliError => new CliError('INVALID_ARGUMENT', message);

/** Save work to the task it is for: the parts given, all of them or none; a part not given stays as it is. */
export async function taskSave(id: string, options: TaskSaveOptions): Promise<void> {
  const found = problems();
  const parts = draftParts(found, options);
  if (![options.part, options.artifact, options.remove, options.target].some((given) => given?.length)) {
    found.add(invalid('Nothing to save: name at least one part with --part, --artifact or --remove, or one the draft has with --target.'));
  }
  found.throwIfAny();
  const { client } = requireAuthClient();
  const { data } = await client.put(taskPath(id, 'draft'), { ...(options.attempt !== undefined ? { attempt: options.attempt } : {}), parts });
  outputSuccess(data.data, formatTaskSaved);
}

/** One piece of a part, as the server answers it. */
interface Piece {
  taskId: string;
  name: string;
  changedIn: number;
  kind: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  encoding: 'utf8' | 'base64';
  content: string;
  offset: number;
  nextOffset: number | null;
}

/**
 * One part whole: with `--out`, written to that file byte for byte; else printed, a text as it is and in `--json` with
 * its facts. It is read in pieces and checked against the hash the server gives, so a part saved over meanwhile is never
 * a mix of two.
 */
export async function taskPart(id: string, name: string, options: { out?: string } = {}): Promise<void> {
  const { client } = requireAuthClient();
  const read = async (offset: number): Promise<Piece> => {
    const { data } = await client.get(taskPath(id), { params: { part: name, limit: PIECE_BYTES, ...(offset > 0 ? { offset } : {}) } });
    return data.data as Piece;
  };
  const first = await read(0);
  const pieces = [Buffer.from(first.content, first.encoding)];
  for (let last = first; last.nextOffset !== null;) {
    const next = await read(last.nextOffset);
    if (next.sha256 !== first.sha256 || next.changedIn !== first.changedIn) {
      throw new CliError('CHANGED_DURING_READ', 'The part changed while it was read, so nothing was printed or written. The same command reads it as it is now.');
    }
    if (next.nextOffset !== null && next.nextOffset <= last.nextOffset) throw new CliError('INVALID_RESPONSE', 'The server answered a piece that leads nowhere, so nothing was printed or written.');
    pieces.push(Buffer.from(next.content, next.encoding));
    last = next;
  }
  const { content: _piece, offset: _from, nextOffset: _next, ...part } = first;
  const bytes = Buffer.concat(pieces);
  if (createHash('sha256').update(bytes).digest('hex') !== part.sha256) {
    throw new CliError('CHANGED_DURING_READ', 'What was read is not what the server says it is, by its hash, so nothing was printed or written. The same command reads it again.');
  }
  if (options.out !== undefined) {
    const file = path.resolve(options.out);
    fs.writeFileSync(file, bytes);
    outputSuccess({ file, ...part }, formatDraftPartWritten);
  } else if (!isJsonMode() && !process.stdout.isTTY) {
    process.stdout.write(bytes);
  } else if (!isJsonMode() && part.encoding !== 'utf8') {
    throw invalid(`The part is not text (${draftPartKind({ ...part })}): --out <path> writes it to a file.`);
  } else {
    // Another account's words, on a terminal: none of their control characters reach it.
    outputSuccess({ ...part, content: bytes.toString(part.encoding) }, ({ content }) => terminalText(String(content), true));
  }
}
