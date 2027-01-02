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

/** `rip auth keys` — every agent on the account that is not retired (connected agents, hosts, chat apps, and those with no key), and each of its working keys. */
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
 * `rip auth keys rename <id> <name>` — give an agent on the account another name, by its id. The server trims it
 * and refuses a name another working agent holds, compared without case (`KEY_NAME_TAKEN`). No MCP twin.
 */
export async function authKeysRename(id: string, name: string): Promise<void> {
  const { client } = requireAuthClient();
  const { data } = await client.patch(`/v0/auth/keys/${encodeURIComponent(id)}`, { name });
  outputSuccess(data.data, formatKeyRenamed);
}

/**
 * `rip auth keys revoke <id>` — end that key alone: what used it is disconnected, and its agent stays, with its
 * tasks and its other keys. When the key is the one this CLI is using, say so: every later command will be refused
 * until it signs in again.
 *
 * An agent's first key has the agent's own id, and the server takes that id from the agent itself for the key its call comes through (a
 * released CLI signs out by it). So where this CLI is on a later key and the first still works, the id is refused here, with nothing ended.
 */
export async function authKeysRevoke(id: string): Promise<void> {
  const { client } = requireAuthClient();
  const agent = await callingAgent(client);
  const own = agent?.keys ? agent.keys.find((key) => key.current)?.id : agent?.id;
  const typed = id.toLowerCase();
  if (own && typed === agent!.id && typed !== own && agent!.keys?.some((key) => key.id === typed)) {
    throw new CliError(
      'KEY_ID_SHARED',
      `Nothing was revoked. ${typed} is this agent's id and also its first key's, and sent from here it would end this CLI's own key. To end this CLI's key: \`rip auth keys revoke ${own}\`. The first key is revoked on the Agents page, or from the program that uses it.`,
    );
  }
  const { data } = await client.delete(`/v0/auth/keys/${encodeURIComponent(id)}`);
  // Where the key that ended has not the id typed, the server says what became of that one (`asked`). It still works only when this
  // agent's own id was taken for the key of this very call, which is known so where the list could not be read.
  const ownEnded = data.data.asked?.stillWorks === true || (own !== undefined && own === data.data.id);
  outputSuccess({ ...data.data, ...(ownEnded ? { own_key: true } : {}) }, formatKeyRevoked);
}

/**
 * The agent this CLI acts as and its working keys, best-effort: a failed lookup must not block a revoke. A server that names no keys
 * gives the agent and its key one id.
 */
async function callingAgent(client: AxiosInstance): Promise<{ id: string; keys?: Array<{ id: string; current: boolean }> } | undefined> {
  try {
    const { data } = await client.get('/v0/auth/keys');
    return (data.data.keys as Array<{ id: string; current: boolean; keys?: Array<{ id: string; current: boolean }> }>).find((agent) => agent.current);
  } catch {
    return undefined;
  }
}
