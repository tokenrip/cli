import fs from 'node:fs';
import path from 'node:path';
import { CliError } from './errors.js';

/** The two spellings of one text: the inline flag (or argument) and its file twin. */
export interface TextFlags {
  inline: string;
  file: string;
}

/** Stdin is read once: a second `-` in the same command would read nothing. */
let stdinRead = false;

/**
 * A long text, given inline or read from a file (call friction sweep plan M12): every flag that takes
 * long text has a `-file` twin naming a path, or `-` for stdin. A file is read verbatim, as the exact
 * text. Both forms at once are refused before anything is read; neither is undefined.
 */
export function textFrom(inline: string | undefined, filePath: string | undefined, flags: TextFlags): string | undefined {
  if (inline !== undefined && filePath !== undefined) {
    throw new CliError('INVALID_ARGS', `Give ${flags.inline} or ${flags.file}, not both: they are one text.`);
  }
  if (filePath === undefined) return inline;
  if (filePath === '-') {
    if (stdinRead) throw new CliError('INVALID_ARGS', `Stdin feeds one text per command, and another flag already read it: give ${flags.file} a path.`);
    if (process.stdin.isTTY) throw new CliError('INVALID_ARGS', `${flags.file} - reads stdin, and nothing is piped to it: pipe the text, or give a path.`);
    stdinRead = true;
    return fs.readFileSync(0, 'utf-8');
  }
  const absPath = path.resolve(filePath);
  if (!fs.existsSync(absPath)) throw new CliError('FILE_NOT_FOUND', `File not found: ${absPath}`);
  return fs.readFileSync(absPath, 'utf-8');
}
