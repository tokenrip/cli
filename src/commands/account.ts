import fs from 'node:fs';
import {
  loadIdentities,
  addIdentity,
  removeIdentity,
  clearCurrentAccount,
  defaultSignInKey,
  resolveSignIn,
  resolveCurrentIdentity,
  settleDefault,
  signInKey,
  requireLocalKeypair,
  type StoredIdentity,
} from '../identities.js';
import { loadConfig, saveConfig } from '../config.js';
import { outputSuccess } from '../output.js';
import { CliError } from '../errors.js';
import { encryptIdentityForAgent, decryptIdentityFromAgent } from '../agent-crypto.js';

/**
 * The sign-ins here. `current` marks the default, the one plain `rip` acts as; `defaultMissing`
 * says there are several and none is the default, so plain `rip` refuses.
 */
export function accountList(): {
  accounts: Array<{ name?: string; accountId: string; alias?: string; current: boolean }>;
  defaultMissing?: true;
} {
  const store = loadIdentities();
  const current = defaultSignInKey(store);
  const accounts = Object.entries(store).map(([key, id]) => ({
    name: id.name,
    accountId: id.accountId,
    alias: id.alias,
    current: key === current,
  }));
  return { accounts, ...(current === null && accounts.length > 1 ? { defaultMissing: true as const } : {}) };
}

/** The store key `target` (a name, account id or alias) names, or `IDENTITY_NOT_FOUND`. */
function requireSignIn(store: Record<string, StoredIdentity>, target: string, listHint = true): string {
  const key = resolveSignIn(store, target);
  if (!key) {
    throw new CliError(
      'IDENTITY_NOT_FOUND',
      listHint
        ? `No local identity matching "${target}". Run \`rip account list\` to see available accounts.`
        : `No local identity matching "${target}".`,
    );
  }
  return key;
}

export function accountUse(target: string): void {
  const store = loadIdentities();
  const key = requireSignIn(store, target);
  const config = loadConfig();
  config.currentAccount = key;
  saveConfig(config);
  const identity = store[key];
  const label = identity.name || identity.alias || identity.accountId;
  outputSuccess({
    accountId: identity.accountId,
    alias: identity.alias ?? null,
    ...(identity.name ? { name: identity.name } : {}),
    message: `Switched to ${label}: plain \`rip\` now acts as ${label}.`,
  });
}

export async function accountExport(target: string, options: { to: string }): Promise<void> {
  const store = loadIdentities();
  const identity = store[requireSignIn(store, target, false)];
  requireLocalKeypair(identity, 'Sign in on the other machine instead: rip auth login --email <your email>, or connect it with rip auth code.');
  const blob = encryptIdentityForAgent(identity, options.to, identity.secretKey);
  outputSuccess({
    blob,
    fromAgentId: identity.accountId,
    toAgentId: options.to,
    message: 'Identity exported. Send the blob value to the recipient.',
  });
}

export async function accountImport(file: string): Promise<void> {
  const current = resolveCurrentIdentity();
  requireLocalKeypair(current, 'Importing decrypts with the current sign-in\'s keypair; switch to a sign-in that has one (rip account use <name>) first.');
  let blob: string;
  if (file === '-') {
    const chunks: Buffer[] = [];
    for await (const chunk of process.stdin) {
      chunks.push(chunk);
    }
    blob = Buffer.concat(chunks).toString('utf-8').trim();
  } else {
    blob = fs.readFileSync(file, 'utf-8').trim();
  }

  const identity = decryptIdentityFromAgent(blob, current.secretKey);
  const config = loadConfig();
  const storeBefore = loadIdentities();
  const before = defaultSignInKey(storeBefore, config);
  addIdentity(identity);
  // The imported sign-in becomes the default only on an empty store (`settleDefault`).
  settleDefault(config, { storeWasEmpty: Object.keys(storeBefore).length === 0, before, key: signInKey(identity) });
  saveConfig(config);
  outputSuccess({
    accountId: identity.accountId,
    alias: identity.alias ?? null,
    message: `Imported agent ${identity.alias || identity.accountId}`,
  });
}

export function accountRemove(target: string): void {
  const store = loadIdentities();
  // An exact store key first: an unnamed sign-in (keyed by its account id) beside named ones of the
  // same account is otherwise unreachable, since the account id matches them all.
  const key = Object.hasOwn(store, target) ? target : requireSignIn(store, target, false);
  const identity = store[key];
  removeIdentity(key);
  clearCurrentAccount(key);
  outputSuccess({
    agentId: identity.accountId,
    ...(identity.name ? { name: identity.name } : {}),
    message: `Removed ${target} from local identities (agent still exists on server)`,
  });
}
