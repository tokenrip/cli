import { CliError } from './errors.js';
import { readEach } from './input.js';

/* Links and draft files as flags name them, for every command that takes one. */

/** A link as the API takes it (task rounds plan D19): an artifact (optionally at a version) or a URL. */
export type TaskLinkBody = { artifact: string; version?: number | string } | { url: string };

/** A version id: `artifact:<id>@<version id>` names a version by its own id. */
export const VERSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * `--link artifact:<id>[@<version>]` or `--link url:<https://…>` (repeatable), as the API's
 * `{ artifact, version? }` or `{ url }`. A version is a number or a version id. With
 * `withVersion: false` (`--remove-link`) a version is refused: a link is removed by its target.
 */
export function parseLinkFlags(raw: string[] | undefined, flag = '--link', withVersion = true): TaskLinkBody[] {
  return readEach(raw ?? [], (item) => {
    const colon = item.indexOf(':');
    if (colon < 1) throw new CliError('INVALID_LINKS', `${flag} expects artifact:<id> or url:<address>.`);
    const type = item.slice(0, colon);
    const value = item.slice(colon + 1);
    if (type === 'url') return { url: value };
    if (type !== 'artifact') throw new CliError('INVALID_LINKS', `${flag} type must be artifact or url.`);
    // A page URL holds no "@"; a version follows the last one.
    const at = value.lastIndexOf('@');
    if (at <= 0) return { artifact: value };
    if (!withVersion) throw new CliError('INVALID_LINKS', `${flag} names a link by its target only, without a version.`);
    const raw = value.slice(at + 1);
    const artifact = value.slice(0, at);
    if (VERSION_ID.test(raw)) return { artifact, version: raw };
    const version = /^[1-9][0-9]*$/.test(raw) ? Number(raw) : NaN;
    if (!Number.isSafeInteger(version)) throw new CliError('INVALID_LINKS', `${flag} has a bad version: a number of at least 1, or a version id.`);
    return { artifact, version };
  });
}

/**
 * `--draft-artifact <id>[@version]` (repeatable): an artifact as `--link artifact:…` names it,
 * at a version number or id (else its current one), as the API's `draftArtifacts` entry.
 */
export function parseDraftArtifacts(raw: string[] | undefined, flag = '--draft-artifact'): { artifact: string; version?: number | string }[] {
  return parseLinkFlags((raw ?? []).map((item) => `artifact:${item}`), flag) as { artifact: string; version?: number | string }[];
}
