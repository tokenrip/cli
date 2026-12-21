import { Argument, Command, type HelpContext, type Option } from 'commander';
import { CliError, refuseTogether } from './errors.js';

/** One thing wrong with how a command was typed, as commander reports it (`commander.<x>`, or `tokenrip.<x>` for a pair `cli.ts` refuses). */
export interface UsageProblem {
  code: string;
  message: string;
}

/**
 * What commander 12.1.0 marks private and this relies on: it goes on parsing when the report of a
 * problem returns. `package.json` pins that exact version, and `usage.test.ts` covers each.
 */
interface CommanderPrivate {
  /** The words as typed, on the command that parsed them. */
  rawArgs: string[];
  unknownOption(flag: string): void;
  _excessArguments(received: string[]): void;
  _checkNumberOfArguments(): void;
  _callParseArg(target: unknown, value: unknown, previous: unknown, message: string): unknown;
}
const Commander = Command as unknown as new (name?: string) => Command & CommanderPrivate;

/** The problems parsing can go past. Any other (an unknown command: there is nothing to go on to) ends it. */
const GATHERED: ReadonlySet<string> = new Set([
  'commander.missingArgument', 'commander.missingMandatoryOptionValue', 'commander.optionMissingArgument',
  'commander.unknownOption', 'commander.excessArguments', 'commander.conflictingOption', 'commander.invalidArgument',
]);

/** A short option, or a long one in letters: a key almost always holds a digit. */
const OPTION_SHAPE = /^-(?:[A-Za-z]|-[A-Za-z][A-Za-z_-]{0,39})$/;

/**
 * An unknown option named back as typed: one letter, or lowercase words joined by hyphens, at most 32
 * characters, as every option of rip is. Any other word in letters (`--sk_live_abcdef`) may be a pasted
 * secret: it is named only when it is a near miss of an option the command has, else not printed.
 */
const OPTION_WORD = /^-(?:[A-Za-z]|-(?=.{1,32}$)[a-z]+(?:-[a-z]+)*)$/;

/** An unknown option that is not printed, so it cannot echo a secret. */
const UNKNOWN_NOT_SHOWN = 'error: unknown option (not printed: it is not shaped like an option name, so it may be a secret). Run the command with --help to see its options.';

/** The API inputs an option or argument fills (`RipCommand.fills`), none for a local one; unlisted, the input of its own name. */
const filled = new WeakMap<Option | Argument, readonly string[]>();

/** When a source that fills several inputs fills each (`RipCommand.only`). */
const fillsOnly = new WeakMap<Option | Argument, (input: string, options: Record<string, unknown>) => boolean>();

/** The inputs an option or argument fills, as paths (`when.cron`); none when it is never sent. */
export function inputsOf(source: Option | Argument): readonly string[] {
  return filled.get(source) ?? [source instanceof Argument
    ? source.name().replace(/-(.)/g, (_, letter: string) => letter.toUpperCase())
    : source.attributeName()];
}

/**
 * A command that keeps every usage problem and refuses them together, before its action (complete
 * refusals design § 5.7). Commander ends at the first. Each subcommand is one too; the problems are
 * kept on the root, which parses first. Help and the version still answer at once.
 */
export class RipCommand extends Commander {
  /** On the root: what is wrong with the command as typed, in the order found. */
  readonly problems: UsageProblem[] = [];
  /** How many of `args` follow an unknown option, so may be its value and no argument. */
  private unsure = 0;
  /** While commander reports an unknown option not shaped like one: named only with its suggestion. */
  private unshapedUnknown = false;
  /** The option or argument declared last: what `fills` and `local` speak of. */
  private declared?: Option | Argument;
  /** What was typed for each option (never its environment variable's value), by the name its `--no-` form shares. */
  private readonly typed = new Map<string, string | boolean>();

  override createCommand(name?: string): RipCommand {
    return new RipCommand(name);
  }

  override addOption(option: Option): this {
    this.declared = option;
    super.addOption(option);
    // After commander's own listener, so a list is known by its value.
    this.on(`option:${option.name()}`, (value?: string | null) => this.keepTyped(option, value));
    return this;
  }

  /**
   * A single-value option given again with another value, or beside its `--no-` form, is refused: commander
   * keeps the last and drops the rest. The same value again is one value, and a list collects. No value is printed.
   */
  private keepTyped(option: Option, value?: string | null): void {
    // Given without its value: refused as that already.
    if (option.required && value == null) return;
    const name = option.attributeName();
    const now = option.negate ? false : Array.isArray(this.getOptionValue(name)) ? true : value ?? true;
    const before = this.typed.get(name);
    this.typed.set(name, now);
    if (before === undefined || before === now) return;
    if (before === false || now === false) {
      const long = option.long!.replace(/^--no-/, '--');
      return this.error(`error: give ${long} or ${long.replace('--', '--no-')}, not both`, { code: 'commander.conflictingOption' });
    }
    this.error(`error: option '${option.flags}' was given more than once, with different values: give it once`, { code: 'tokenrip.repeatedOption' });
  }

  override addArgument(argument: Argument): this {
    this.declared = argument;
    return super.addArgument(argument);
  }

  /**
   * The API input the option or argument just declared fills, where its name differs: `--parent` fills
   * `parentArtifactId`, `--schedule` fills `when.cron`, a message's `[text]` fills `body`. A refusal of
   * that input names it.
   */
  fills(...inputs: string[]): this {
    filled.set(this.declared!, inputs);
    return this;
  }

  /** Of the inputs the option or argument just declared fills, the one it gave depends on the other options. */
  only(when: (input: string, options: Record<string, unknown>) => boolean): this {
    fillsOnly.set(this.declared!, when);
    return this;
  }

  /** The option or argument just declared is never sent. */
  local(): this {
    return this.fills();
  }

  /** Every problem commander or `cli.ts` finds comes through here, with the lines `command-hints.ts` adds. */
  override error(said: string, options?: { code?: string; exitCode?: number }): never {
    const code = options?.code ?? 'commander.error';
    const message = this.unshapedUnknown && code === 'commander.unknownOption' && !said.includes('(Did you mean') ? UNKNOWN_NOT_SHOWN : said;
    const { problems } = this.root();
    if (!problems.some((problem) => problem.message === message)) problems.push({ code, message });
    // Commander goes on from a problem it was told of, whatever its types say.
    if (GATHERED.has(code) || code.startsWith('tokenrip.')) return undefined as never;
    return this.refuse();
  }

  /** A command group with no command named prints its help as an error: what is wrong comes first. */
  override help(context?: HelpContext | ((str: string) => string)): never {
    if (typeof context === 'object' && context.error && this.root().problems.length > 0) this.refuse();
    return super.help(context as HelpContext);
  }

  /**
   * Commander names the first unknown option only. Here each is named, and the words among them are
   * counted as the arguments they may be. The word right after one may be its value, a secret too, so
   * it is never printed, whatever it starts with: if it is an option, the next run names it. (A declared
   * option there was parsed already.) Before a subcommand, the rest is that command's to read.
   */
  override unknownOption(flag: string): void {
    if (this.commands.length > 0) return this.reportUnknown(flag);
    const from = this.args.indexOf(flag);
    const words = this.args.slice(0, from);
    const rest = this.args.slice(from);
    const typed = this.root().rawArgs;
    /** The last word that may be an unknown option with its value in the next word. */
    let before: string | undefined;
    for (let word = rest.shift(); word !== undefined; word = rest.shift()) {
      if (word === '--') {
        words.push(...rest);
        break;
      }
      const mayBeValue = before !== undefined && typed.some((at, index) => at === before && typed[index + 1] === word);
      if (/^-./.test(word)) {
        if (!mayBeValue) this.reportUnknown(word);
        before = word.includes('=') ? undefined : word;
        continue;
      }
      words.push(word);
      if (mayBeValue) this.unsure += 1;
      before = undefined;
    }
    this.args = words;
  }

  /**
   * Name an unknown option without the value after its `=` or attached to a short one (`-k…`), and a flag
   * given one as what it is. A word not shaped like an option may be a secret, and is not printed; one
   * in letters but not shaped like rip's options is named only beside its suggestion ({@link OPTION_WORD}).
   */
  private reportUnknown(word: string): void {
    const flag = /^-[A-Za-z]/.test(word) ? word.slice(0, 2) : word.split('=', 1)[0]!;
    if (!OPTION_SHAPE.test(flag)) {
      return this.error("error: one argument looks like an option and is not one here. Put -- before an argument that starts with '-'.", { code: 'commander.unknownOption' });
    }
    for (let at: Command | null = this; at; at = at.parent) {
      if (at.options.some((option) => option.long === flag || option.short === flag)) return this.error(`error: option '${flag}' takes no value`, { code: 'commander.unknownOption' });
    }
    this.unshapedUnknown = !OPTION_WORD.test(flag);
    try {
      super.unknownOption(flag);
    } finally {
      this.unshapedUnknown = false;
    }
  }

  /** Too many only when they are too many without the words that may be an unknown option's value. */
  override _excessArguments(received: string[]): void {
    const sure = received.slice(0, received.length - this.unsure);
    if (sure.length > this.registeredArguments.length) super._excessArguments(sure);
  }

  /** The last check before an argument is read and the action runs. */
  override _checkNumberOfArguments(): void {
    super._checkNumberOfArguments();
    if (this.root().problems.length > 0) this.refuse();
  }

  /** A value an option refuses is kept as a problem, and the option as it was. An argument's ends it: the action is next. */
  override _callParseArg(target: unknown, value: unknown, previous: unknown, message: string): unknown {
    try {
      return super._callParseArg(target, value, previous, message);
    } catch (error) {
      if ((error as { code?: unknown }).code !== 'commander.invalidArgument') throw error;
      if ((this.registeredArguments as readonly unknown[]).includes(target)) this.refuse();
      return previous;
    }
  }

  private root(): RipCommand {
    let at: Command = this;
    while (at.parent) at = at.parent;
    return at as RipCommand;
  }

  /** Leave through commander's exit with the first problem; `cli.ts` prints them all (`usageError`). */
  private refuse(): never {
    const { code, message } = this.root().problems[0]!;
    return super.error(message, { code });
  }
}

/** Commander's codes as this CLI names them; any other `commander.x` or `tokenrip.x` becomes `X` in capitals. */
const OPTION_ERROR_CODES: Record<string, string> = {
  'commander.missingMandatoryOptionValue': 'MISSING_OPTION',
  'commander.optionMissingArgument': 'MISSING_OPTION_VALUE',
  'commander.conflictingOption': 'CONFLICTING_OPTIONS',
};

function optionErrorCode(code: string): string {
  return OPTION_ERROR_CODES[code]
    ?? code.replace(/^[a-z]+\./, '').replace(/([a-z0-9])([A-Z])/g, '$1_$2').toUpperCase();
}

/** The refusal of a command typed wrong: one problem as it always read, several in one list. */
export function usageError(problems: readonly UsageProblem[]): CliError {
  return refuseTogether(problems.map(({ code, message }) => ({ code: optionErrorCode(code), message: message.replace(/^error: /, '') })));
}

/** A place without its positions: `edits[1].find` is `edits.find`. */
const withoutPositions = (place: string): string => place.replace(/\[[^\]]*\]/g, '');

/**
 * A refused input as the person types it: the argument (`<text>`) or option of `command` that gave it,
 * or every one that could when none did, with the place inside its value when the refusal names one
 * (`--data (rows[3].data.sku)`); `within` says that place in words when the path alone does not
 * (`--data (rows[3], column "Unit price")`). Undefined when nothing here fills it.
 */
export function optionFor(command: Command, field: string, path?: string, within = path): string | undefined {
  const named = path ?? field;
  const place = withoutPositions(named);
  for (let at = place; at; at = at.slice(0, Math.max(0, at.lastIndexOf('.')))) {
    // An option may fill a part of the input refused whole: `when`, by --schedule or --when-done.
    const fillsIt = (source: Option | Argument): boolean =>
      inputsOf(source).some((input) => (input === at || (at === place && input.startsWith(`${at}.`)))
        && (fillsOnly.get(source)?.(input, command.opts()) ?? true));
    const sources = [
      ...command.registeredArguments.map((argument, index) => ({ source: argument, name: `<${argument.name()}>`, given: command.args.length > index, offered: true })),
      ...command.options.map((option) => ({
        source: option, name: option.long ?? option.short!, given: wasGiven(command, option),
        offered: !option.hidden && !(option.negate && pairOf(command, option)),
      })),
    ].filter(({ source }) => fillsIt(source));
    const given = sources.filter((source) => source.given);
    const names = (given.length > 0 ? given : sources.filter((source) => source.offered)).map(({ name }) => name);
    if (names.length === 0) continue;
    const words = names.join(given.length > 0 ? ', ' : ' or ');
    return named === at && within === path ? words : `${words} (${within ?? named})`;
  }
  return undefined;
}

/** The other option of a `--x` and `--no-x` pair, which share one value. */
function pairOf(command: Command, option: Option): Option | undefined {
  return command.options.find((other) => other !== option && other.attributeName() === option.attributeName());
}

/** Whether the person gave this option (or its environment variable); of a pair, the one the value says. */
function wasGiven(command: Command, option: Option): boolean {
  const name = option.attributeName();
  const source = command.getOptionValueSource(name);
  if (source !== 'cli' && source !== 'env') return false;
  return !pairOf(command, option) || (command.getOptionValue(name) === false) === option.negate;
}
