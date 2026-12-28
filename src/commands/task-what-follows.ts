import { CliError } from '../errors.js';
import { readEach } from '../input.js';

/** `--next-task` and `--after` (tasks that wait plan M10): what a submission says comes next, and what a yes changes of it. */

const invalid = (message: string): CliError => new CliError('INVALID_ARGUMENT', message);

const SHAPES = {
  '--next-task': {
    keys: ['title', 'body', 'playbook', 'assignee', 'delay', 'scheduledFor'],
    example: '{"title":"…","body":"…","playbook":"…","assignee":"…","delay":"3d"}',
  },
  '--after': {
    keys: ['task', 'trigger', 'onYes', 'skip', 'assignee', 'scheduledFor', 'delay'],
    example: '{"task":"<id>","skip":true}, {"task":"<id>","assignee":"…","delay":"3d"}, the same with "trigger":"<id>", or {"onYes":true,"skip":true}',
  },
} as const;

/** Each value of a repeatable flag, one JSON object the server reads whole; undefined when the flag was not given. */
export function jsonEach(flag: keyof typeof SHAPES, values: string[] | undefined): Record<string, unknown>[] | undefined {
  if (!values?.length) return undefined;
  const { keys, example } = SHAPES[flag];
  return readEach(values, (value) => {
    let parsed: unknown;
    try { parsed = JSON.parse(value); } catch { throw invalid(`${flag} is not valid JSON: it takes ${example}.`); }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw invalid(`${flag} takes one JSON object, ${example}; repeat it for more.`);
    const extra = Object.keys(parsed).filter((key) => !(keys as readonly string[]).includes(key));
    if (extra.length) throw invalid(`${flag} takes ${keys.join(', ')} only, not ${extra.join(', ')}.`);
    return parsed as Record<string, unknown>;
  });
}
