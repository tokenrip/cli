import mime from 'mime-types';
import { CliError } from '../errors.js';
import { parseRevision, readEach, type Problems } from '../input.js';
import { parseDraftArtifacts, VERSION_ID } from '../link-flags.js';
import { bytesInto } from '../text-input.js';

/*
 * The named parts of a task's draft, as the flags of a command give them (attempts and drafts plans M6, M8): `rip task
 * save` saves them, and `rip task submit`, `ask` and `done` save them and hand the draft in.
 */

/** The most characters a part's text holds (the server's `LONG_TEXT_MAX`); a longer one goes as the content of a file. */
const PART_TEXT_MAX = 64_000;

/** The parts a command sends: all of them are saved or none is, and a part not given stays as it is. */
export interface DraftPartOptions {
  /** `<name>=<text>`, or `<name>=@<file>` (`@-`: stdin); `@@` starts a text that begins with an @. */
  part?: string[];
  /** `<name>=<id>[@version]`: the part is a file already in the workspace. */
  artifact?: string[];
  /** Parts taken out of the draft, by name. */
  remove?: string[];
  /** `<name>=<n>`: the revision a part the draft has last changed in, as it was read. */
  from?: string[];
  /** `<name>=replace:<file>@<version>`, `<name>=create:<type>:<path>` or `<name>=none`. Of a part no other flag sends, it is all that is sent: the part keeps what the draft holds. */
  target?: string[];
  /** `<name>=<type>`: the content's media type, where the file's name does not say it. */
  mimeType?: string[];
}

/** A command that may hand the draft in: the parts it saves first, and the draft as it was read. */
export interface HandInOptions extends DraftPartOptions {
  /** `--draft-revision <n>`: the draft's revision, as `rip task show` prints it. */
  draftRevision?: string;
}

export type PartBody = { name: string } & Record<string, unknown>;

const invalid = (message: string): CliError => new CliError('INVALID_ARGUMENT', message);

/** `<name>=<value>`, parted at the first `=`. Nothing typed is repeated: it may be a secret. */
function named(item: string, takes: string): [name: string, value: string] {
  const at = item.indexOf('=');
  if (at < 1) throw invalid(`${takes}.`);
  return [item.slice(0, at), item.slice(at + 1)];
}

/**
 * A file's bytes as a part holds them: text when they are UTF-8 a text part can hold, else the content of a file. The
 * type is the one the file's name says, unless it says sound, video or a font of what is text (`.ts` is video/mp2t to
 * that table).
 */
export function partContent(bytes: Buffer, filePath?: string): Record<string, string> {
  const text = bytes.toString('utf8');
  const isText = !text.includes('\u0000') && Buffer.from(text, 'utf8').equals(bytes);
  const said = (filePath !== undefined && mime.lookup(filePath)) || undefined;
  const type = isText && said && /^(?:(?:audio|font|video)\/|application\/octet-stream$)/.test(said) ? undefined : said;
  if (isText && (text.length <= PART_TEXT_MAX || (text.length <= 2 * PART_TEXT_MAX && [...text].length <= PART_TEXT_MAX))) {
    return { text, ...(type ? { mimeType: type } : {}) };
  }
  return { base64Content: bytes.toString('base64'), mimeType: type ?? (isText ? 'text/plain' : 'application/octet-stream') };
}

const TARGET_FORMS = '--target takes <name>=replace:<file id>@<version>, <name>=create:<type>:<name> (or <folder>/<name>), or <name>=none';

/** What approving a part would change in the workspace, as the API's `target`. */
function targetBody(value: string): Record<string, unknown> | null {
  if (value === 'none') return null;
  if (value.startsWith('replace:')) {
    const at = value.lastIndexOf('@');
    const artifact = value.slice('replace:'.length, Math.max(at, 0));
    const version = at < 0 ? '' : value.slice(at + 1);
    if (artifact && VERSION_ID.test(version)) return { replace: { artifact, fromVersion: version } };
    if (artifact && /^[1-9][0-9]*$/.test(version) && Number.isSafeInteger(Number(version))) return { replace: { artifact, fromVersion: Number(version) } };
    throw invalid(`${TARGET_FORMS}: replace names the version the work was made from, a number of at least 1 or a version id.`);
  }
  const create = /^create:([^:]+):(?:(.*)\/)?([^/]+)$/s.exec(value);
  if (!create) throw invalid(`${TARGET_FORMS}.`);
  const [, type, folder, name] = create;
  return { create: { type, name, ...(folder ? { folder } : {}) } };
}

/** Each `--target`, `--from` and `--mime-type` value on the part it names. `partOf`: that part as the call sends it, undefined where it sends none. `sentBy`: the flags that send one this flag may name. */
function onParts(found: Problems, partOf: (name: string) => PartBody | undefined, values: string[] | undefined, flag: string, takes: string, field: string, read: (value: string) => unknown, sentBy = '--part, --artifact or --remove, or --target alone'): void {
  const said = new Set<string>();
  found.run(() => readEach(values ?? [], (item) => {
    const [name, value] = named(item, takes);
    if (said.has(name)) throw invalid(`${flag} names one part twice.`);
    said.add(name);
    const part = partOf(name);
    if (!part) throw invalid(`${flag} names a part this call does not send (${sentBy}).`);
    part[field] = read(value);
  }));
}

/**
 * The parts the flags give, in the order `--part`, `--artifact`, `--remove`, each as it was typed: a part new to the
 * draft takes that place in it. Then those only `--target` names, which the draft has already. A part read from stdin holds what it holds once `found.throwIfAny()` returns.
 */
export function draftParts(found: Problems, options: DraftPartOptions): PartBody[] {
  const parts = new Map<string, PartBody>();
  const add = (name: string, body: Record<string, unknown> = {}): PartBody => {
    if (parts.has(name)) throw invalid('A part is in this call twice: name each part once, with --part, --artifact or --remove.');
    const part: PartBody = { name, ...body };
    parts.set(name, part);
    return part;
  };
  found.run(() => readEach(options.part ?? [], (item) => {
    const [name, value] = named(item, '--part takes <name>=<text>, or <name>=@<path> for a file (@- for stdin)');
    const part = add(name);
    if (!value.startsWith('@')) part.text = value;
    else if (value.startsWith('@@')) part.text = value.slice(1);
    else {
      const filePath = value.slice(1);
      bytesInto(found, filePath, '--part <name>=@', (bytes) => {
        // A type given with --mime-type is on the part already when stdin is read, last of all.
        Object.assign(part, { ...partContent(bytes, filePath === '-' ? undefined : filePath), ...(part.mimeType !== undefined ? { mimeType: part.mimeType } : {}) });
      });
    }
  }));
  found.run(() => readEach(options.artifact ?? [], (item) => {
    const [name, value] = named(item, '--artifact takes <name>=<id>[@version]');
    add(name, parseDraftArtifacts([value], '--artifact')[0]);
  }));
  found.run(() => readEach(options.remove ?? [], (name) => { add(name, { removed: true }); }));
  // A media type is of content this call sends, so a part it only aims takes none.
  const withContent = new Map(parts);
  onParts(found, (name) => parts.get(name) ?? add(name), options.target, '--target', TARGET_FORMS, 'target', targetBody);
  onParts(found, (name) => parts.get(name), options.from, '--from', '--from takes <name>=<n>', 'from', (value) => {
    if (!/^[1-9][0-9]*$/.test(value) || !Number.isSafeInteger(Number(value))) throw invalid('--from takes <name>=<n>, n the revision the part last changed in when you read it (rip task show).');
    return Number(value);
  });
  onParts(found, (name) => withContent.get(name), options.mimeType, '--mime-type', '--mime-type takes <name>=<type>', 'mimeType', (value) => value, '--part, --artifact or --remove; a part --target alone names keeps its content and its type');
  return [...parts.values()];
}

/** What a hand-in says of the draft, put on its `body`: the parts to save first and the revision read, each when given. */
export function handInOf(found: Problems, options: HandInOptions, body: Record<string, unknown>): void {
  const parts = draftParts(found, options);
  if (parts.length) body.parts = parts;
  if (options.draftRevision !== undefined) {
    body.draftRevision = found.run(() => parseRevision(options.draftRevision!, "the draft's revision, rip task show <id>", '--draft-revision'));
  }
}
