import fs from 'node:fs';
import { requireAuthClient } from '../auth-client.js';
import { outputSuccess } from '../output.js';
import { CliError } from '../errors.js';
import { problems } from '../input.js';
import { resolveTeam } from '../teams.js';
import { formatCredential, formatCredentialList } from '../formatters.js';
import { resolveSecret, secretsGiven, type ConnectionSecretOptions } from './connection.js';

/** Where a credential's material comes from: a literal, an env var, stdin, or a key file (Google). */
export interface CredentialMaterialOptions extends ConnectionSecretOptions {
  keyFile?: string;
}

export interface CredentialCreateOptions extends CredentialMaterialOptions {
  team?: string;
  name: string;
  kind?: string;
  scope?: string[];
}

export interface CredentialUpdateOptions {
  team?: string;
  name?: string;
  scope?: string[];
  restrict?: boolean;
  unrestrict?: boolean;
  user?: string[];
}

/** `team` for a team's credentials (a list or a create), or to scope a credential name. Local aliases resolve to the slug. */
function teamField(team?: string): { team?: string } {
  return team ? { team: resolveTeam(team) } : {};
}

/** One credential: its id (personal, or a team's you belong to), or its name (in `--team` when given). */
function credentialPath(credential: string): string {
  return `/v0/credentials/${encodeURIComponent(credential)}`;
}

/**
 * The material sent as `secret`: a key file's text verbatim (a Google service-account key is sent
 * as its JSON text), else `--secret` / `--secret-env` / `--secret-stdin`. Exactly one source.
 */
function resolveMaterial(o: CredentialMaterialOptions): string {
  const sources = [o.secret, o.secretEnv, o.secretStdin, o.keyFile].filter((v) => v !== undefined && v !== false);
  if (sources.length === 0) {
    throw new CliError(
      'MISSING_SECRET',
      'Provide the key with --secret <value>, --secret-env <VAR>, --secret-stdin, or --key-file <path>.',
    );
  }
  if (sources.length > 1) {
    throw new CliError('INVALID_ARGS', 'Give the key one way: --secret, --secret-env, --secret-stdin or --key-file.');
  }
  if (o.keyFile === undefined) return resolveSecret(o);
  // The path is not printed: it may be the key itself, given to the wrong option.
  let text: string;
  try {
    text = fs.readFileSync(o.keyFile, 'utf8');
  } catch {
    throw new CliError('MISSING_SECRET', 'The file --key-file names cannot be read.');
  }
  if (!text.trim()) throw new CliError('MISSING_SECRET', 'The file --key-file names is empty.');
  return text;
}

/**
 * The client and the material, in the order of every command that takes a secret: the material's
 * own problems first, then the sign-in, then stdin when the key comes there (it may be typed).
 */
function signedInWithMaterial(o: CredentialMaterialOptions): { client: ReturnType<typeof requireAuthClient>['client']; secret: string } {
  const found = problems();
  const onStdin = !!o.secretStdin && o.keyFile === undefined && secretsGiven(o) === 1;
  const secret = onStdin ? undefined : found.run(() => resolveMaterial(o));
  found.throwIfAny();
  const { client } = requireAuthClient();
  return { client, secret: secret ?? resolveMaterial(o) };
}

const nonEmpty = (list?: string[]): string[] | undefined => (list && list.length ? list : undefined);

export async function credentialCreate(options: CredentialCreateOptions): Promise<void> {
  const { client, secret } = signedInWithMaterial(options);
  const body: Record<string, unknown> = { name: options.name };
  if (options.kind) body.kind = options.kind;
  body.secret = secret;
  const scopes = nonEmpty(options.scope);
  if (scopes) body.scopes = scopes;
  const { data } = await client.post('/v0/credentials', { ...teamField(options.team), ...body });
  outputSuccess(data.data, formatCredential);
}

export async function credentialList(options: { team?: string }): Promise<void> {
  const { client } = requireAuthClient();
  const { data } = await client.get('/v0/credentials', { params: teamField(options.team) });
  outputSuccess(data.data, formatCredentialList);
}

export async function credentialGet(credential: string, options: { team?: string }): Promise<void> {
  const { client } = requireAuthClient();
  const { data } = await client.get(credentialPath(credential), { params: teamField(options.team) });
  outputSuccess(data.data, formatCredential);
}

/** Rename, set Google scopes, or name who may use a team credential. Never changes the key (rotate does). */
export async function credentialUpdate(credential: string, options: CredentialUpdateOptions): Promise<void> {
  if (options.restrict && options.unrestrict) {
    throw new CliError('INVALID_ARGS', 'Give --restrict or --unrestrict, not both.');
  }
  const body: Record<string, unknown> = {};
  if (options.name !== undefined) body.name = options.name;
  const scopes = nonEmpty(options.scope);
  if (scopes) body.scopes = scopes;
  if (options.restrict) body.restricted = true;
  if (options.unrestrict) body.restricted = false;
  const users = nonEmpty(options.user);
  if (users) body.users = users;
  if (Object.keys(body).length === 0) {
    throw new CliError('MISSING_OPTION', 'Provide at least one option to update (--name, --scope, --restrict, --unrestrict, --user).');
  }
  const { client } = requireAuthClient();
  const { data } = await client.patch(credentialPath(credential), { ...teamField(options.team), ...body });
  outputSuccess(data.data, formatCredential);
}

/** New material of the same kind; every connection using the credential sends it from the next call. */
export async function credentialRotate(credential: string, options: CredentialMaterialOptions & { team?: string }): Promise<void> {
  const { client, secret } = signedInWithMaterial(options);
  const { data } = await client.post(`${credentialPath(credential)}/rotate`, { ...teamField(options.team), secret });
  outputSuccess(data.data, formatCredential);
}

/** Refused (`CREDENTIAL_IN_USE`) while any connection still uses it. */
export async function credentialRemove(credential: string, options: { team?: string }): Promise<void> {
  const { client } = requireAuthClient();
  const body = teamField(options.team);
  await client.delete(credentialPath(credential), Object.keys(body).length ? { data: body } : {});
  // The reference as given (an id or a name), under its own key: a name never reads as an id.
  outputSuccess({ credential, message: `Credential ${credential} removed` });
}
