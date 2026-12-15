import path from 'node:path';
import mime from 'mime-types';

/**
 * A file's name as the server holds it (file names plan M5): the server's `ARTIFACT_NAME_MAX`
 * (apps/backend/src/db/models/artifact-limits.ts), in code points.
 */
export const FILE_NAME_MAX = 64;

/**
 * An extension kept when a name is shortened: the characters after the last `.`, 1 to 16 of them, no
 * whitespace and not all digits (the server's `MAX_KEPT_EXTENSION` and `EXTENSION`).
 */
const EXTENSION = /^(?!\d+$)[^\s.]{1,16}$/u;

const isSpace = (char: string): boolean => char.trim() === '';

/** The name's extension with its dot (`.md`), or '' (the server's `nameExtension`). */
function nameExtension(name: string): string {
  const dot = name.lastIndexOf('.');
  if (dot <= 0) return '';
  return EXTENSION.test(name.slice(dot + 1)) ? name.slice(dot) : '';
}

/** What the server's cleanup turns into one space: tabs and other spacing controls, U+0085 and line breaks (`SPACING`). */
const SPACING = /[\u0009\u000B\u000C\u0085\u000A\u000D\u2028\u2029]+/g;
/** What it drops: every other control character and every bidirectional control (`DROPPED`). */
const DROPPED = /[\u0000\u0001-\u001F\u007F-\u009F\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;
/** What storage cannot hold, each made U+FFFD (`toStorableText` in apps/backend/src/api/validation/storable-text.ts). */
const UNSTORABLE = /\u0000|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

/**
 * `text` as the server cleans a name it works out from a file name (`cleaned` and `fitted` with
 * `isFileName` in apps/backend/src/db/models/artifact-name.ts), or undefined when nothing of it remains:
 * NFC; `/` becomes `-`; tabs and line breaks become a space; other control characters and bidirectional
 * controls go; a lone surrogate becomes U+FFFD; NFC again and trimmed; and past `FILE_NAME_MAX` code
 * points cut at the last word break that keeps at least half of the room (else on characters), keeping
 * its extension. `tests/unit/cli-file-name.test.ts` holds it equal to the server's `cleanName`.
 */
export function cleanFileName(candidate: string): string | undefined {
  const text = candidate
    .normalize('NFC')
    .replace(/\//g, '-')
    .replace(SPACING, ' ')
    .replace(DROPPED, '')
    .replace(UNSTORABLE, '\uFFFD')
    .normalize('NFC')
    .trim();
  if (text === '') return undefined;
  const chars = Array.from(text);
  if (chars.length <= FILE_NAME_MAX) return text;
  const extension = nameExtension(text);
  const extensionLength = Array.from(extension).length;
  const stem = chars.slice(0, chars.length - extensionLength);
  const room = FILE_NAME_MAX - extensionLength;
  let head = stem.slice(0, room);
  if (!isSpace(stem[room]!)) {
    let lastBreak = head.length - 1;
    while (lastBreak >= 0 && !isSpace(head[lastBreak]!)) lastBreak--;
    if (lastBreak >= room / 2) head = head.slice(0, lastBreak);
  }
  return head.join('').trimEnd() + extension;
}

/**
 * Whether `name` is a name the server stores (its `nameProblem` finds none): well formed, not blank, at
 * most `FILE_NAME_MAX` code points, no space at either end, one line, no `/`, no control character
 * (C0 and C1, ESC and NUL included) and no bidirectional control, in NFC. Exactly the names the cleanup
 * leaves as they are. A name a server reply carries is shown only when it passes (`safeErrorDetails`).
 */
export function isFileName(name: string): boolean {
  return cleanFileName(name) === name;
}

/**
 * The name `rip artifact publish <file>` and `rip artifact upload <file>` send when no `--name` is given:
 * the file's base name cleaned as the server cleans one ({@link cleanFileName}), so a file name that
 * would be refused is never sent. Undefined when nothing of it remains: the CLI then sends no `name`,
 * and the server works one out. A `--name` the caller typed is sent as given, and the server holds it
 * to the rules.
 */
export function defaultFileName(filePath: string): string | undefined {
  return cleanFileName(path.basename(filePath));
}

/** What a saved file's base name drops: control characters and bidirectional controls (which could disguise its extension). */
const UNSAVABLE = /[\p{Cc}\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/gu;
/** A saved base name's most UTF-8 bytes before its extension: within a file system's 255 with room for one. */
const SAVED_NAME_BYTES_MAX = 200;
/** A Windows device name, which no file may have, with or without an extension (`CON`, `con.txt`, `LPT9.tar.gz`). */
const DEVICE_NAME = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

/** `text` as one base name to save under, or undefined when nothing of it remains. */
function savedBaseName(text: string | null | undefined): string | undefined {
  if (!text) return undefined;
  let base = text
    .normalize('NFC')
    .replace(/[/\\:]/g, '-')
    .replace(UNSAVABLE, '')
    .replace(/\.{2,}/g, '.')
    .trim()
    .replace(/^\.+/, '')
    .trim();
  if (Buffer.byteLength(base, 'utf8') > SAVED_NAME_BYTES_MAX) {
    const kept: string[] = [];
    let bytes = 0;
    for (const char of base) {
      bytes += Buffer.byteLength(char, 'utf8');
      if (bytes > SAVED_NAME_BYTES_MAX) break;
      kept.push(char);
    }
    base = kept.join('').trimEnd();
  }
  return base === '' ? undefined : base;
}

/**
 * The file `rip artifact download` saves to when no `--output` is given (file names design § 5.4): the
 * file's name, else its title, else its id, as one safe base name in the current directory (no `/`,
 * `\`, `:`, `..`, leading dot, control or bidirectional control; at most `SAVED_NAME_BYTES_MAX` bytes),
 * with `.<extension>` added only when the name does not already end in it or another extension of its
 * type (`Photo.JPG` stays for `jpeg`), and `_` before a Windows device name (`_CON.txt`). A title is
 * author text, so it never names a path outside the directory. The command never overwrites with it:
 * a name in use is numbered ({@link numberedFileName}).
 */
export function downloadFileName(file: { id: string; name?: string | null; title?: string | null }, extension: string): string {
  const base = savedBaseName(file.name) ?? savedBaseName(file.title) ?? file.id;
  const suffix = `.${extension}`;
  const typed = mime.lookup(base);
  const hasExtension = base.toLowerCase().endsWith(suffix.toLowerCase()) || (typed !== false && typed === mime.lookup(suffix));
  const named = hasExtension ? base : `${base}${suffix}`;
  return DEVICE_NAME.test(named) ? `_${named}` : named;
}

/**
 * `base` numbered `n` (from 2), as Tokenrip numbers a name a folder already holds (`numberedName` in
 * apps/backend/src/db/models/artifact-name.ts): ` n` before its extension (`report.md` → `report 2.md`),
 * else at the end. For a download whose name is in use in the current directory.
 */
export function numberedFileName(base: string, n: number): string {
  const extension = nameExtension(base);
  return `${base.slice(0, base.length - extension.length)} ${n}${extension}`;
}
