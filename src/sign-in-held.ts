import { loadConfig } from './config.js';
import { createHttpClient } from './client.js';
import { defaultSignInKey, signInKey, slugSignInName, type IdentityStore, type StoredIdentity } from './identities.js';

/** A run key (from the key sign-in page) and a lasting key both start `tr_`; only a run key goes on so. */
export const RUN_KEY_PREFIX = 'tr_run_';

/**
 * Key names the server gives a key signed in without `--name`: the harness surface the CLI sends
 * (`claude-code`, `codex`, `cli`; `resolveSurface` in client.ts) or the server's fallback `agent`
 * (`parseKeyName`). Every agent that signed in without `--name` under that harness shares one, so
 * an unnamed sign-in whose key carries one is never taken for the agent now signing in with
 * `--name <that name>`: replacing it would revoke another live agent's key.
 */
export const DEFAULT_KEY_NAMES: readonly string[] = ['cli', 'claude-code', 'codex', 'agent'];

/** Whether `name` is a server-default key name: one of `DEFAULT_KEY_NAMES`, or this process's `TOKENRIP_SURFACE` slugged. */
export function isDefaultKeyName(name: string): boolean {
  const slug = slugSignInName(name);
  const surface = process.env.TOKENRIP_SURFACE ? slugSignInName(process.env.TOKENRIP_SURFACE) : undefined;
  return DEFAULT_KEY_NAMES.includes(slug) || slug === surface;
}

/** Whether the server calls a key's agent `name`, as `--name` was typed: slugged or as it is, in any case. */
export function isCalled(serverName: string, name: string): boolean {
  const lower = name.toLowerCase();
  return slugSignInName(serverName) === lower || serverName.toLowerCase() === lower;
}

/** What the server says of a key, asked with it: its agent's name and the account's contact address. */
export interface KeySays { name?: string; email?: string }

/** `GET /v0/accounts/me` with this key; undefined when it cannot be read (it ended, or any other failure). */
export async function askKey(apiUrl: string, apiKey: string): Promise<KeySays | undefined> {
  try {
    const { data } = await createHttpClient({ baseUrl: apiUrl, apiKey }).get('/v0/accounts/me');
    const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : undefined);
    return { name: text(data?.data?.key?.name), email: text(data?.data?.email) };
  } catch {
    return undefined;
  }
}

/**
 * What the server says of a key, asked with that key: whose it is, that it is no working key, or nothing to go by. `keyId` is the
 * key's own id (the agent's first key alone has the agent's); without one there is nothing to end.
 */
export type WhoseKey = { state: 'read'; agentId: string; keyId: string | undefined } | { state: 'refused' } | { state: 'not_read' };

/** The codes a 401 refuses a stored key with: it is unknown, ended or a retired agent's, or it is a run's whose time is over. None comes back. */
const REFUSED_KEY: readonly unknown[] = ['UNAUTHORIZED', 'RUN_KEY_EXPIRED'];
/** Whether the body of a 401 refuses the key. One with no code, a proxy's, says nothing of it. */
export const refusesKey = (body: unknown): boolean => REFUSED_KEY.includes((body as { error?: unknown } | undefined | null)?.error);
/** For a call with a key that is to learn whether it works: a 401 is an answer to read ({@link refusesKey}), where the client would call any an `UNAUTHORIZED`. */
export const READS_401 = { validateStatus: (code: number): boolean => code === 401 || (code >= 200 && code < 300) };

/**
 * Whose key `client` calls with, by the ids the server lists: the `current` row of `GET /v0/auth/keys`, and the `current` key in it.
 * The agent's id is the same through every key it has and every name it gets, and no other agent's on any account. (An older server
 * lists no keys in a row: there the row is the key.) `GET /v0/accounts/me` gives the agent's name, and no id of it.
 *
 * **Refused** is a 401 whose body has one of the server's two codes for it, and nothing else. A 401 with no code (a proxy's; the client
 * itself calls that `UNAUTHORIZED` too, so the answer is read here), any other status, no answer in time, no network, and an answer
 * that names no calling key are all **not read**: the key may work.
 */
export async function whoseKey(client: ReturnType<typeof createHttpClient>): Promise<WhoseKey> {
  try {
    const { status, data } = await client.get('/v0/auth/keys', READS_401);
    if (status === 401) return { state: refusesKey(data) ? 'refused' : 'not_read' };
    const row = (data.data.keys as Array<{ id: string; current: boolean; keys?: Array<{ id: string; current: boolean }> }>).find(({ current }) => current);
    if (!row) return { state: 'not_read' };
    return { state: 'read', agentId: row.id, keyId: row.keys ? row.keys.find(({ current }) => current)?.id : row.id };
  } catch {
    return { state: 'not_read' };
  }
}

/** Why a stored sign-in stays beside a new one that would have had its place: its key is another agent's, or whose it is could not be read. */
export type KeptBecause = 'another_agent' | 'key_unreadable';

/**
 * Whether a stored sign-in stays, or the new one takes its place (undefined). **Its key is ended, and it is dropped while its key may
 * still work, only where the server has said that the key is of the same agent as the new one.** `made` is the agent the new key is of
 * and `stored` what the server says of the stored key ({@link whoseKey}), both by the agent's id:
 *
 * | The stored key is | The stored sign-in | Its key |
 * | --- | --- | --- |
 * | read, the same agent's | replaced | ended |
 * | read, another agent's | kept, `another_agent` | left |
 * | refused | replaced | dead already: nothing to end |
 * | not read | kept, `key_unreadable` | left |
 * | any of these, and `made` unknown | replaced | ended |
 *
 * It is the same whether the sign-in joined an agent, made one or started a run (a run ends no key at all), and a name decides
 * nothing: with a code its person made for an agent, a computer signed in as another is where that code is most often used, and the
 * key it holds may be all the other agent has. `made` is unknown from an older server alone, where a key is the agent.
 */
export function keptBecause({ made, stored }: { made: string | undefined; stored: WhoseKey }): KeptBecause | undefined {
  if (made === undefined || stored.state === 'refused') return undefined;
  if (stored.state === 'not_read') return 'key_unreadable';
  return stored.agentId === made ? undefined : 'another_agent';
}

/** One `askKey` for each key, however often it is asked for. */
export function keyAsker(apiUrl: string): (apiKey: string) => Promise<KeySays | undefined> {
  const asked = new Map<string, Promise<KeySays | undefined>>();
  return (apiKey) => {
    const known = asked.get(apiKey) ?? askKey(apiUrl, apiKey);
    asked.set(apiKey, known);
    return known;
  };
}

/**
 * The stored sign-in whose key goes with a sign-in that is about to be made, so the server makes the new key another one of the same
 * agent (`currentKey`, persistent agents plan M10). It is the one the sign-in is to replace here, chosen before anything is sent, and
 * so before the account is known:
 *
 * - with `--name`, the one of that name; else an unnamed one, from before names, whose key the server calls that, unless the name is
 *   one every agent of a harness shares (`DEFAULT_KEY_NAMES`);
 * - with none, an account's only sign-in here. An account with several keeps them all.
 *
 * Of several, the one whose account has this email for its contact, and of those the computer's default. None when that leaves more
 * than one, or none: the sign-in then makes a new agent. A run key is never sent: it stands for a key that is not here.
 *
 * It need not be right about whose the key is: the server takes a key only where it works and is the same person's, and answers the
 * same for any it does not take.
 */
export async function heldSignIn(
  store: IdentityStore,
  { email, name }: { email: string; name?: string },
  ask: (apiKey: string) => Promise<KeySays | undefined>,
): Promise<StoredIdentity | undefined> {
  const held = Object.values(store).filter(({ apiKey }) => apiKey && !apiKey.startsWith(RUN_KEY_PREFIX));
  if (name === undefined) {
    const alone = held.filter((entry) => Object.values(store).filter(({ accountId }) => accountId === entry.accountId).length === 1);
    return ofPerson(store, alone, email, ask);
  }
  const named = held.find((entry) => entry.name?.toLowerCase() === name.toLowerCase());
  if (named || isDefaultKeyName(name)) return named;
  const unnamed: StoredIdentity[] = [];
  for (const entry of held) {
    const called = entry.name === undefined ? (await ask(entry.apiKey))?.name : undefined;
    if (called !== undefined && isCalled(called, name)) unnamed.push(entry);
  }
  return ofPerson(store, unnamed, email, ask);
}

async function ofPerson(
  store: IdentityStore,
  entries: StoredIdentity[],
  email: string,
  ask: (apiKey: string) => Promise<KeySays | undefined>,
): Promise<StoredIdentity | undefined> {
  if (entries.length < 2) return entries[0];
  const said = await Promise.all(entries.map(({ apiKey }) => ask(apiKey)));
  const theirs = entries.filter((_, index) => said[index]?.email?.toLowerCase() === email.toLowerCase());
  if (theirs.length < 2) return theirs[0];
  const current = defaultSignInKey(store, loadConfig());
  return theirs.find((entry) => signInKey(entry) === current);
}
