import type { AxiosInstance } from 'axios';
import { requireAuthClient } from '../auth-client.js';
import { CliError } from '../errors.js';
import { readEach } from '../input.js';
import { outputSuccess } from '../output.js';
import { formatKeyCreated, formatKeyList, formatKeyRenamed, formatKeyRevoked, formatSignInCode, formatSignInLink } from '../formatters.js';

/**
 * `rip auth code` — issue a six-digit code tied to the person's email so their next agent can sign
 * in (`rip auth login --email <e> --code <c>`, or the browser during connector setup) without
 * another email. Mirror: the dashboard Agents page (where an MCP agent sends the person: `whoami`'s
 * `agentsUrl`); no MCP tool.
 */
export async function authCode(): Promise<void> {
  const { client } = requireAuthClient();
  const { data } = await client.post('/v0/auth/sign-in-codes');
  outputSuccess(data.data, formatSignInCode);
}

/**
 * `rip auth link [--to <page>]` — a one-time sign-in link for the person's browser (10 minutes),
 * optionally opening a Tokenrip page after sign-in. No MCP tool and no dashboard mirror (a signed-in
 * browser needs no link).
 */
export async function authLink(options: { to?: string }): Promise<void> {
  const { client } = requireAuthClient();
  try {
    const { data } = await client.post('/v0/auth/sign-in-links', options.to === undefined ? undefined : { destination: options.to });
    outputSuccess(data.data, formatSignInLink);
  } catch (err) {
    // None of these refusals is turned into a link from this account by anything the agent does: an
    // account made with a keypair is never the person's main one, and a run key never makes links.
    if (err instanceof CliError && LINK_REFUSALS.has(err.code)) err.hint = LINK_REFUSED_HINT;
    throw err;
  }
}

/** Refusals of `rip auth link` that no change by the agent or the person turns into a link. */
const LINK_REFUSALS = new Set(['NO_OPERATOR', 'NOT_PRIMARY_ACCOUNT', 'RUN_KEY_FORBIDDEN']);

/** A refused `rip auth link`: the plain address is the way. */
export const LINK_REFUSED_HINT = 'No link was made. The plain page address opens the page once the person signs in with their email.';

/** `rip auth keys` — every key on the account: agents, keys made for hosts, connector grants. */
export async function authKeysList(): Promise<void> {
  const { client } = requireAuthClient();
  const { data } = await client.get('/v0/auth/keys');
  outputSuccess(data.data, formatKeyList);
}

const KEY_ACCESS_LEVELS = new Set(['read', 'write']);

/**
 * Repeatable `--workspace <slug-or-id>:read|write` as the create body's `access`. No flag omits
 * `access` (every workspace). A bad level is a usage error before any request.
 */
function keyCreateAccess(flags: readonly string[] | undefined): { access?: { mode: 'limited'; workspaces: Array<{ workspace: string; level: 'read' | 'write' }> } } {
  if (!flags || flags.length === 0) return {};
  const workspaces = readEach(flags, (flag) => {
    const split = flag.lastIndexOf(':');
    const workspace = split > 0 ? flag.slice(0, split) : '';
    const level = split > 0 ? flag.slice(split + 1) : '';
    if (!workspace || !KEY_ACCESS_LEVELS.has(level)) {
      throw new CliError('INVALID_ARGUMENT', `--workspace must be <slug-or-id>:read or <slug-or-id>:write.`);
    }
    return { workspace, level: level as 'read' | 'write' };
  });
  return { access: { mode: 'limited', workspaces } };
}

/** `rip auth keys create [--name <n>] [--workspace <ref>:read|write]` — a key for a host that takes a pasted key (a vault, settings). */
export async function authKeysCreate(options: { name?: string; workspace?: string[] }): Promise<void> {
  const access = keyCreateAccess(options.workspace);
  const { client } = requireAuthClient();
  const body: Record<string, unknown> = {};
  if (options.name !== undefined) body.name = options.name;
  Object.assign(body, access);
  const { data } = await client.post('/v0/auth/keys', body);
  outputSuccess(data.data, formatKeyCreated);
}

/**
 * `rip auth keys rename <id> <name>` — give a key on the account another name. The server trims it
 * and refuses a name another live key holds, compared without case (`KEY_NAME_TAKEN`). No MCP twin.
 */
export async function authKeysRename(id: string, name: string): Promise<void> {
  const { client } = requireAuthClient();
  const { data } = await client.patch(`/v0/auth/keys/${encodeURIComponent(id)}`, { name });
  outputSuccess(data.data, formatKeyRenamed);
}

/**
 * `rip auth keys revoke <id>` — disconnect the agent holding that key. When the key is the one this
 * CLI is using, say so: every later command will be refused until it signs in again.
 */
export async function authKeysRevoke(id: string): Promise<void> {
  const { client } = requireAuthClient();
  const ownId = await currentKeyId(client);
  const { data } = await client.delete(`/v0/auth/keys/${encodeURIComponent(id)}`);
  outputSuccess({ ...data.data, ...(ownId === id ? { own_key: true } : {}) }, formatKeyRevoked);
}

/** The id of the key this CLI is using, best-effort: a failed lookup must not block a revoke. */
async function currentKeyId(client: AxiosInstance): Promise<string | undefined> {
  try {
    const { data } = await client.get('/v0/auth/keys');
    return (data.data.keys as Array<{ id: string; current: boolean }>).find((k) => k.current)?.id;
  } catch {
    return undefined;
  }
}
