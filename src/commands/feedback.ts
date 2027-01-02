import { requireAuthClient } from '../auth-client.js';
import { CliError } from '../errors.js';
import { outputSuccess } from '../output.js';
import { formatFeedbackSent } from '../formatters.js';

/** Refusals for want of a verified person to send the note from. */
const FEEDBACK_OPERATOR_REFUSALS = new Set(['NO_OPERATOR']);

/**
 * A note refused for want of a verified person: this account has none, and signing in with the
 * person's email gives the agent a key on the person's own account, which can send it.
 */
export const FEEDBACK_OPERATOR_HINT = "Nothing was sent: this account has no person with a proven email. Signing in with the person's email (rip auth login --email) gives this agent a key on that person's own account, which can send it (https://tokenrip.com/setup). A person signed in to the dashboard can send it there: Send feedback, in the account menu.";

/** Send one note to the Tokenrip team (`POST /v0/feedback`). Not a workspace write: a why is accepted, not recorded. */
export async function feedback(text: string): Promise<void> {
  const { client } = requireAuthClient();
  try {
    const { data } = await client.post('/v0/feedback', { text });
    outputSuccess(data.data, formatFeedbackSent);
  } catch (err) {
    if (err instanceof CliError && FEEDBACK_OPERATOR_REFUSALS.has(err.code)) err.hint = FEEDBACK_OPERATOR_HINT;
    throw err;
  }
}
