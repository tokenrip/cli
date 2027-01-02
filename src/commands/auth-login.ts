import { loadConfig, getApiUrl } from '../config.js';
import { createHttpClient } from '../client.js';
import { CliError } from '../errors.js';
import { outputSuccess } from '../output.js';
import { formatSignInRequested, formatSignedIn } from '../formatters.js';
import { heldSignIn, isCalled, isDefaultKeyName, keptBecause, keyAsker, READS_401, refusesKey, RUN_KEY_PREFIX, whoseKey } from '../sign-in-held.js';
import {
  assertSignInNameUsable,
  commitSignIn,
  loadIdentities,
  resolveSignIn,
  signInKey,
  signInSelector,
  signInsForAccount,
  type SignInCommit,
  type StoredIdentity,
} from '../identities.js';

/** What happened to the key a repeat sign-in replaced on this machine (and its id when it is still live). */
export type PreviousKey = { status: 'revoked' | 'already_invalid' | 'not_revoked'; id?: string };

/**
 * `POST /v0/auth/sign-in` 201: a lasting key of `agent` (`joined` when that agent was there already; an older server says neither), or
 * (outcome `run`) a run key for its lasting key.
 */
type SignedIn = { api_key: string; account_id: string; email: string } & (
  | { outcome: 'registered' | 'existing_account'; agent?: { id: string; name: string }; joined?: true; note?: string }
  | {
      outcome: 'run';
      agent: { key_id: string; name: string };
      ends_by: string;
      idle_timeout_seconds: number;
      renew_url: string;
    }
);

/**
 * `rip auth login` — sign in with the person's email. Without `code`, Tokenrip emails a six-digit
 * code; with it (emailed, or issued by a connected agent or the dashboard), the CLI gets a key of
 * its own on the person's account and stores it as a keypair-less sign-in. That sign-in becomes
 * the computer's default (what plain `rip` acts as) only when there was none, or when it replaces
 * the default: a login never moves a live default (design 2026-11-20 §5.3). The receipt says
 * which sign-in is the default (`is_default`, `default_sign_in`), and which agent the key is of.
 *
 * **Which agent** is the server's to say (persistent agents plan M10): the one the code was made for on
 * its page; else the one of the key this sign-in is about to replace here, which goes with the code
 * (`currentKey`, chosen by `heldSignIn`), so signing in again keeps the agent, its name and its tasks; else
 * a new one. The old key is ended afterwards, by its own id.
 *
 * **A stored sign-in whose key may still work is replaced, and its key ended, only by a key of the same agent**
 * (`keptBecause` has every case), by the agent's id as the server gives it for each key and never by a name here. A code
 * may be for another agent than the one this computer is signed in as, and that one's key may be all it has. So where the
 * stored key is another agent's, or whose it is could not be read, its sign-in stays as it was (`kept`, `kept_because`),
 * and this one is saved beside it under its own agent's name. One whose key the server refuses is dead: this one takes its
 * place, whatever agent it is, and nothing is ended.
 *
 * Several agents can keep sign-ins on one account here, each under its own name (design
 * 2026-11-13-shared-computer-sign-ins §5). The target is `--name`; else the account's only sign-in
 * here; else a new sign-in named after the agent, with a `-2`, `-3`… suffix when that name is taken.
 * A key is revoked (best-effort) only when the sign-in it belonged to is replaced.
 * When a named sign-in is
 * added beside an unnamed one of the account (stored before names), the unnamed one is first named
 * after its own key's server name; if that read fails it stays unnamed. With `--name n`, though,
 * an unnamed sign-in of the account whose key the server calls `n` (slugged, any case), unless `n`
 * is a server-default name (`DEFAULT_KEY_NAMES`), stands for the sign-in named `n`: replaced where
 * it is the same agent's, as that one is. Server names become
 * slugs (`Claude Code` → `claude-code`); a `--name` is kept as given but may hold no spaces.
 *
 * A `--name` no sign-in could have here is refused before anything is sent (`NAME_TAKEN`, the code still
 * works). One found taken only once the server has answered, by a sign-in of another account or by
 * another agent meanwhile, is saved under the next free name (`n-2`) and the receipt says so
 * (`name_taken`): the server has made the agent by then, only its person can retire one, and a key
 * ended here would leave it behind with none.
 *
 * Several agents may sign in at once, so every network read happens first and the store is then
 * read and written once (`commitSignIn`): a sign-in that appeared meanwhile is never replaced or
 * revoked.
 *
 * A run code (from the key sign-in page, issued with the agent's lasting key) returns a run key
 * instead (`outcome: 'run'`): a short-lived key that acts as that lasting key, ends after
 * `idle_timeout_seconds` without use and by `ends_by` at the latest, and cannot manage keys. It is
 * stored like any key, but it revokes nothing: the key this machine held may be the lasting key it
 * stands for. Nor is a previously held run key ever retired, or sent with a sign-in; it ends on its own.
 */
export async function authLogin(options: {
  email: string;
  code?: string;
  name?: string;
  /** One line on what led to this setup, from what the agent already knows (signup source design §5.3). */
  foundVia?: string;
  /** The `utm_source` of the setup address the agent read, if it had one. */
  sourceTag?: string;
}): Promise<void> {
  const config = loadConfig();
  const apiUrl = getApiUrl(config);
  const client = createHttpClient({ baseUrl: apiUrl });
  const email = options.email.trim();

  // --found-via and --source-tag mean nothing to the code request: they are sent only with --code.
  if (options.code === undefined) {
    await client.post('/v0/auth/sign-in/request', { email });
    outputSuccess({ sent: true, email, next: `rip auth login --email ${email} --code <code>` }, formatSignInRequested);
    return;
  }

  // Without --name the server names the key after this harness (X-Tokenrip-Surface), as for any agent.
  const name = options.name;
  const before = loadIdentities();
  if (name !== undefined) assertSignInNameUsable(before, name);
  // Every network read but the sign-in's own is of a key stored when the login began.
  const ask = keyAsker(apiUrl);
  const held = await heldSignIn(before, { email, name }, ask);
  const whose = (apiKey: string) => whoseKey(createHttpClient({ baseUrl: apiUrl, apiKey }));
  // Asked before it is sent: of an agent at ten keys the server ends it as it makes the new one.
  const heldWhose = held && await whose(held.apiKey);
  // Advisory: the server cleans both and never refuses a sign-in over them (a run code ignores them).
  const { foundVia, sourceTag } = options;
  const { data } = await client.post('/v0/auth/sign-in', {
    email,
    code: options.code,
    ...(name === undefined ? {} : { name }),
    ...(held === undefined ? {} : { currentKey: held.apiKey }),
    ...(foundVia === undefined ? {} : { foundVia }),
    ...(sourceTag === undefined ? {} : { sourceTag }),
  });
  const signedIn = data.data as SignedIn;
  if (!signedIn?.api_key || !signedIn.account_id) {
    throw new CliError('SIGN_IN_INVALID_RESPONSE', 'Unexpected sign-in response from the server.');
  }
  const accountId = signedIn.account_id;
  const run = signedIn.outcome === 'run';

  const madeAgent = signedIn.outcome === 'run' ? signedIn.agent.key_id : signedIn.agent?.id;

  // The rest of the network reads, from what was stored when the login began; then one write.
  const mine = signInsForAccount(before, accountId);
  /** The server's name for an unnamed sign-in; undefined for a named one, and where its key cannot be read: that proves nothing. */
  const calledOf = async ({ name: here, apiKey }: StoredIdentity) => (here === undefined && apiKey ? (await ask(apiKey))?.name : undefined);

  // The sign-in whose place this one would take: the one named n; else an unnamed one (from before names; one at most) whose key
  // the server calls n, unless every agent signed in without --name shares that name (design §8); with no --name, the only one.
  const lower = name?.toLowerCase();
  let takes = lower === undefined ? (mine.length === 1 ? mine[0] : undefined) : mine.find((entry) => entry.name?.toLowerCase() === lower);
  for (const entry of lower === undefined || takes ? [] : mine) {
    const called = await calledOf(entry);
    if (called !== undefined && !isDefaultKeyName(called) && isCalled(called, name!)) takes = entry;
  }
  // What the server says of its key: as read before the sign-in, else asked now. One with no key (signed out, its keypair kept) is no agent's.
  let stored = takes && takes.apiKey === held?.apiKey ? heldWhose : undefined;
  if (takes?.apiKey && (!stored || stored.state === 'not_read')) stored = await whose(takes.apiKey);
  const stays = stored && keptBecause({ made: madeAgent, stored });
  const replaces = stays ? undefined : takes;

  // A sign-in joining the account's others names each unnamed one from its own key, or leaves it "(no name)".
  const nameSiblings: NonNullable<SignInCommit['nameSiblings']> = [];
  for (const entry of mine) {
    const serverName = entry === replaces ? undefined : await calledOf(entry);
    if (serverName !== undefined) nameSiblings.push({ key: signInKey(entry), apiKey: entry.apiKey, serverName });
  }
  // A --name that stands for the sign-in that stays is taken, so this one goes by its agent's name.
  const saveAs = stays ? undefined : name;
  const serverName = saveAs !== undefined ? undefined : signedIn.agent?.name ?? (await ask(signedIn.api_key))?.name;

  const committed = commitSignIn({
    accountId,
    apiKey: signedIn.api_key,
    ...(saveAs === undefined ? {} : { name: saveAs }),
    ...(serverName === undefined ? {} : { serverName }),
    ...(replaces ? { replaces: { key: signInKey(replaces), apiKey: replaces.apiKey } } : {}),
    nameSiblings,
  });
  // As it is called now that the unnamed ones have names; gone when another agent signed in over it meanwhile.
  const kept = stays && signInsForAccount(loadIdentities(), accountId).find(({ apiKey }) => apiKey === takes!.apiKey);

  // Only the key of the sign-in replaced, which was stored before this login began. A refused one is dead: there is nothing to end.
  const oldKey = committed.replaced?.apiKey;
  const retired = !run && oldKey && oldKey !== signedIn.api_key && !oldKey.startsWith(RUN_KEY_PREFIX) ? oldKey : undefined;
  const previousKey: PreviousKey | undefined = !retired ? undefined
    : stored?.state === 'refused' ? { status: 'already_invalid' } : await retireKey(apiUrl, retired);
  const overriddenBy = envOverride(committed.key);
  const targetName = committed.name;
  const siblings = committed.siblings;

  outputSuccess(
    {
      account_id: accountId,
      email: signedIn.email,
      outcome: signedIn.outcome,
      ...(signedIn.outcome === 'run'
        ? {
            name: signedIn.agent.name,
            agent: { id: signedIn.agent.key_id, name: signedIn.agent.name },
            ends_by: signedIn.ends_by,
            idle_timeout_seconds: signedIn.idle_timeout_seconds,
            renew_url: signedIn.renew_url,
          }
        : {
            ...(name === undefined ? {} : { name }),
            ...(signedIn.agent ? { agent: signedIn.agent } : {}),
            // The server's sentence for a new agent, how to be one the person has. Of an agent joined it says that its keys still
            // work, which this machine's is about not to.
            ...(signedIn.joined ? { joined: true } : signedIn.note ? { note: signedIn.note } : {}),
          }),
      ...(targetName === undefined ? {} : { signed_in_as: targetName }),
      ...(committed.nameTaken || (stays && name !== undefined) ? { name_taken: name } : {}),
      ...(kept ? { kept: signInSelector(kept), kept_because: stays } : {}),
      siblings,
      is_default: committed.isDefault,
      default_sign_in: committed.defaultLabel,
      ...(previousKey ? { previous_key: previousKey.status } : {}),
      ...(previousKey?.id ? { previous_key_id: previousKey.id } : {}),
      ...(overriddenBy ? { overridden_by: overriddenBy } : {}),
    },
    formatSignedIn,
  );
}

/**
 * The environment variable that will keep later commands off this sign-in: TOKENRIP_API_KEY wins
 * over every stored identity; TOKENRIP_AGENT does unless it names the sign-in just made.
 */
function envOverride(targetKey: string): 'TOKENRIP_API_KEY' | 'TOKENRIP_AGENT' | undefined {
  if (process.env.TOKENRIP_API_KEY) return 'TOKENRIP_API_KEY';
  const agent = process.env.TOKENRIP_AGENT;
  if (!agent) return undefined;
  const store = loadIdentities();
  try {
    const key = resolveSignIn(store, agent);
    if (key !== targetKey) return 'TOKENRIP_AGENT';
  } catch {
    return 'TOKENRIP_AGENT'; // it names several sign-ins, so later commands refuse instead
  }
  return undefined;
}

/** End a key with that key: find it in the list and delete it by its own id. By the agent's, another machine's would end. */
export async function retireKey(apiUrl: string, oldKey: string): Promise<PreviousKey> {
  const client = createHttpClient({ baseUrl: apiUrl, apiKey: oldKey });
  const whose = await whoseKey(client);
  if (whose.state === 'refused') return { status: 'already_invalid' };
  if (whose.state === 'not_read' || !whose.keyId) return { status: 'not_revoked' };
  try {
    const { status, data } = await client.delete(`/v0/auth/keys/${whose.keyId}`, READS_401);
    if (status !== 401) return { status: 'revoked' };
    return refusesKey(data) ? { status: 'already_invalid' } : { status: 'not_revoked', id: whose.keyId };
  } catch {
    return { status: 'not_revoked', id: whose.keyId };
  }
}
