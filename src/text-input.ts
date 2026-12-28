import fs from 'node:fs';
import path from 'node:path';
import { CliError } from './errors.js';
import type { Problems } from './input.js';

/**
 * A file the caller names, as an absolute path: there, and no directory. One place, so a command that
 * checks its file first and reads it after its other problems refuses it the same way.
 */
export function inputFile(filePath: string): string {
  const absPath = path.resolve(filePath);
  if (!fs.existsSync(absPath)) throw new CliError('FILE_NOT_FOUND', `File not found: ${absPath}`);
  if (fs.statSync(absPath).isDirectory()) throw new CliError('INVALID_ARGS', `Not a file but a directory: ${absPath}`);
  try {
    fs.accessSync(absPath, fs.constants.R_OK);
  } catch {
    throw new CliError('INVALID_ARGS', `File cannot be read: ${absPath}. Check its permissions.`);
  }
  return absPath;
}

/** The two spellings of one text: the inline flag (or argument) and its file twin. */
export interface TextFlags {
  inline: string;
  file: string;
}

/** Stdin is read once: a second `-` in the same command would read nothing. */
let stdinTaken = false;

/** Take stdin for one text, or refuse: it is taken already, or nothing is piped to it. Reads nothing. */
function takeStdin(flags: TextFlags): void {
  if (stdinTaken) throw new CliError('INVALID_ARGS', `Stdin feeds one text per command, and another flag takes it: give ${flags.file} a path.`);
  if (process.stdin.isTTY) throw new CliError('INVALID_ARGS', `${flags.file} - reads stdin, and nothing is piped to it: pipe the text, or give a path.`);
  stdinTaken = true;
}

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
    takeStdin(flags);
    return fs.readFileSync(0, 'utf-8');
  }
  return fs.readFileSync(inputFile(filePath), 'utf-8');
}

/**
 * A file's bytes (`-`: stdin) for a command that gathers its problems: `use` gets them as they are. `flag` is what was
 * typed before the path. Stdin is read last, as {@link textInto} reads it.
 */
export function bytesInto(found: Problems, filePath: string, flag: string, use: (bytes: Buffer) => void): void {
  if (filePath !== '-') return use(fs.readFileSync(inputFile(filePath)));
  takeStdin({ inline: flag, file: flag });
  found.last(() => use(fs.readFileSync(0)));
}

/**
 * `textFrom` for a command that gathers its problems: `use` gets the text, when one is given, and may
 * refuse it. Stdin is read last, so `use` is done only once `found.throwIfAny()` returns.
 */
export function textInto(found: Problems, inline: string | undefined, filePath: string | undefined, flags: TextFlags, use: (text: string) => void): void {
  found.run(() => {
    if (inline === undefined && filePath === '-') {
      takeStdin(flags);
      found.last(() => use(fs.readFileSync(0, 'utf-8')));
      return;
    }
    const text = textFrom(inline, filePath, flags);
    if (text !== undefined) use(text);
  });
}
