import { Command } from 'commander';

type ErrorOptions = Parameters<Command['error']>[1];

/**
 * An unknown subcommand names the group's real commands: commander's `error: unknown command 'x'`
 * (with its "Did you mean …?" when it has one) gains `<group> commands: a, b, c (rip <group> --help)`.
 *
 * Each group (the root included) gets its own `error`, keyed on commander's public
 * `commander.unknownCommand` code, which commander raises on the group the user reached. A group with
 * a default subcommand (`auth keys`, `notify`) never raises it: commander hands the unknown word to the
 * default as an argument, so that subcommand's `commander.excessArguments` gains the group's line too.
 * Only the message changes; the root's exit handler (`exitThroughEnvelope` in `cli.ts`) prints it through
 * `outputError` and exits 1. Per-group `configureOutput` cannot do this: commander shares one output
 * configuration object across the whole tree.
 */
export function listCommandsOnUnknown(program: Command): void {
  for (const group of groups(program)) {
    const names = group.createHelp().visibleCommands(group).map((cmd) => cmd.name()).filter((name) => name !== 'help');
    const path = commandPath(group);
    const label = path.length > 1 ? path.slice(1).join(' ') : path[0];
    const hint = `${label} commands: ${names.join(', ')} (${[...path, '--help'].join(' ')})`;
    appendOn(group, 'commander.unknownCommand', hint);
    const fallback = group.commands.find((cmd) => cmd.name() === defaultCommandName(group));
    if (fallback) appendOn(fallback, 'commander.excessArguments', hint);
  }
}

/**
 * A renamed option whose new form means something else stays unknown, and its refusal names the
 * replacement: commander's `error: unknown option '--skip'` gains `--skip is now rip task cancel <id> [--reason <text>].` on its
 * own line. Only the message changes; it prints through `outputError` like every option error. Where both
 * mean the same, the old spelling works, with a note (`RipCommand.was`, `usage.ts`); two older ones work
 * as hidden options with none (`--result-text`, `--task-id`: call friction sweep plan P7).
 */
export function nameRenamedOptions(cmd: Command, renamed: Readonly<Record<string, string>>): void {
  onUnknownOption(cmd, (option, message) => {
    const replacement = renamed[option];
    return replacement ? `${message}\n${option} is now ${replacement}.` : message;
  });
}

/**
 * A renamed command whose new form does something else stays unknown, and its refusal names the replacement:
 * commander's `error: unknown command 'pin'` gains `pin is now rip workspace guide set <file>.` on the line under
 * it (above the group's command list from `listCommandsOnUnknown`). Only the message changes; it prints through
 * `outputError` like every option error. Where both do the same, the old name works (`RipCommand.oldCommand`, `usage.ts`).
 */
export function nameRenamedCommands(group: Command, renamed: Readonly<Record<string, string>>): void {
  onUnknownCommand(group, (name, first, rest) => {
    const replacement = renamed[name];
    // Right under commander's line, before any line a later wrapper (the group's command list) added.
    return replacement ? [first, `${name} is now ${replacement}.`, ...rest] : null;
  });
}

/**
 * A removed command with no replacement of the same meaning stays unknown, and its refusal says why: commander's
 * `error: unknown command '<name>'` loses its "(Did you mean …?)" guess (a near name would mislead) and gains
 * `line` under it, where `nameRenamedCommands` puts its line. Only the message changes.
 */
export function nameRemovedCommands(group: Command, names: readonly string[], line: string): void {
  onUnknownCommand(group, (name, first, rest) =>
    names.includes(name) ? [first, line, ...rest.filter((text) => !/^\(Did you mean .*\?\)$/.test(text))] : null);
}

/**
 * `group`'s `commander.unknownCommand` refusal is rewritten line by line by `rewrite` (null keeps it as it is);
 * every other error is unchanged.
 */
function onUnknownCommand(group: Command, rewrite: (name: string, first: string, rest: string[]) => string[] | null): void {
  const previous = group.error;
  group.error = function (this: Command, message: string, options?: ErrorOptions): never {
    const name = options?.code === 'commander.unknownCommand' ? /unknown command '([^']+)'/.exec(message)?.[1] : undefined;
    const [first = '', ...rest] = message.split('\n');
    const lines = name ? rewrite(name, first, rest) : null;
    return previous.call(this, lines ? lines.join('\n') : message, options);
  };
}

/**
 * A removed option with no replacement stays unknown, and its refusal says what took its place: commander's
 * `error: unknown option '<option>'` loses its "(Did you mean …?)" guess (a near spelling such as `--json`
 * would mislead) and gains `line` on its own line. Only the message changes, as with `nameRenamedOptions`.
 */
export function nameRemovedOptions(cmd: Command, options: readonly string[], line: string): void {
  onUnknownOption(cmd, (option, message) =>
    options.includes(option) ? `${message.replace(/\n\(Did you mean [^\n]*\?\)$/, '')}\n${line}` : message);
}

/** More arguments than `cmd` takes: its refusal gains `line`, how to do what was probably meant. */
export function nameExtraArguments(cmd: Command, line: string): void {
  appendOn(cmd, 'commander.excessArguments', line);
}

/** `cmd`'s `commander.unknownOption` refusal is rewritten by `rewrite`; every other error, and the exit, is unchanged. */
function onUnknownOption(cmd: Command, rewrite: (option: string, message: string) => string): void {
  const previous = cmd.error;
  cmd.error = function (this: Command, message: string, options?: ErrorOptions): never {
    const unknown = options?.code === 'commander.unknownOption' ? /unknown option '(--[^'=]+)/.exec(message)?.[1] : undefined;
    return previous.call(this, unknown ? rewrite(unknown, message) : message, options);
  };
}

/**
 * `cmd`'s errors with commander's `code` gain `hint` on a line of its own; every other error is unchanged.
 * It wraps whatever `error` the command already has (`nameRenamedCommands`, `nameRenamedOptions`), so
 * those lines are kept.
 */
function appendOn(cmd: Command, code: string, hint: string): void {
  const previous = cmd.error;
  cmd.error = function (this: Command, message: string, options?: ErrorOptions): never {
    const text = options?.code === code ? `${message}\n${hint}` : message;
    return previous.call(this, text, options);
  };
}

/**
 * The subcommand registered with `{ isDefault: true }`. Commander 12 keeps it only in a private field;
 * `command-hints.test.ts` fails if that ever changes.
 */
function defaultCommandName(group: Command): string | null {
  return (group as unknown as { _defaultCommandName: string | null })._defaultCommandName;
}

/** Every command in the tree that has subcommands. */
function groups(cmd: Command): Command[] {
  if (cmd.commands.length === 0) return [];
  return [cmd, ...cmd.commands.flatMap(groups)];
}

/** Command names from the root down, e.g. `['rip', 'workspace', 'member']`. */
function commandPath(cmd: Command): string[] {
  const names: string[] = [];
  for (let at: Command | null = cmd; at; at = at.parent) names.unshift(at.name());
  return names;
}
