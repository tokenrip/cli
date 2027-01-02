#!/usr/bin/env node
import { Help, Option, type Command, type CommanderError } from 'commander';
import { configSetKey, configSetUrl, configShow } from './commands/config.js';
import { upload } from './commands/upload.js';
import { publish } from './commands/publish.js';
import { status } from './commands/status.js';
import { deleteArtifact } from './commands/delete.js';
import { forkArtifact } from './commands/fork.js';
import { update } from './commands/update.js';
import { append } from './commands/append.js';
import { deleteVersion } from './commands/delete-version.js';
import { pruneVersions } from './commands/prune-versions.js';
import { artifactGet } from './commands/artifact-get.js';
import { artifactDownload } from './commands/artifact-download.js';
import { artifactCat } from './commands/artifact-cat.js';
import { artifactVersions } from './commands/artifact-versions.js';
import { artifactDiff } from './commands/artifact-diff.js';
import { patch } from './commands/patch.js';
import { wrapCommand, setForceJson, setConfigFormat, setOptionNames, outputSuccess, outputError } from './output.js';
import { loadConfig } from './config.js';
import { runMigrations } from './migrations.js';
import { checkForUpdate } from './update-check.js';
import { CLI_VERSION } from './version.js';
import { setRequestWhy } from './client.js';
import { OldOption, optionFor, RipCommand, usageError } from './usage.js';
import { listCommandsOnUnknown, nameExtraArguments, nameRemovedCommands, nameRemovedOptions, nameRenamedCommands, nameRenamedOptions } from './command-hints.js';

const WHY_SENTENCE = 'One sentence: the goal this change serves — not a description of this edit.';
const CREATE_WHY_DESCRIPTION = 'Optional for something new, and worth giving: who wants it and what it is for. Not what it is; the description says that. Recorded in History when sent.';

/**
 * Every command that edits existing files, rows, folders or settings states why: one sentence on the
 * goal, which the server records on workspace items. `TOKENRIP_WHY` stands in for the flag (for a
 * script with one purpose); the flag wins.
 */
function withWhy<C extends Command>(command: C): C {
  return command.addOption(new Option('--why <text>', `${WHY_SENTENCE} Required for workspace items.`).env('TOKENRIP_WHY'));
}

/**
 * Creating something new needs no why (complete refusals design §5.6); one sent is recorded, and
 * worth giving for who wants it and what it is for.
 */
function withCreateWhy<C extends Command>(command: C): C {
  return command.addOption(new Option('--why <text>', CREATE_WHY_DESCRIPTION).env('TOKENRIP_WHY'));
}

/**
 * A task operation and an output record their own reason (call friction sweep plan M2): the why is
 * optional and recorded when sent.
 */
function withOptionalWhy<C extends Command>(command: C): C {
  return command.addOption(new Option('--why <text>', `${WHY_SENTENCE} Optional: recorded in History when sent.`).env('TOKENRIP_WHY'));
}

/**
 * A why is never refused (CLI default agent design §5.6): every other command accepts one, and its
 * requests carry it (`setRequestWhy`), where the server keeps it with the record of the call.
 */
function withUnrecordedWhy<C extends Command>(command: C): C {
  return command.addOption(new Option('--why <text>', `${WHY_SENTENCE} Accepted, not recorded by this command.`).env('TOKENRIP_WHY'));
}

/**
 * Every commander exit: help and the version leave as commander meant (they printed already); a parse
 * error (an unknown or missing option, an unknown command, a bad argument) prints through the same
 * error path as a server refusal, so it is JSON on stdout under --json, with every other problem of the
 * command as typed (`RipCommand`). A message keeps the lines `command-hints.ts` added (a renamed flag, the
 * group's commands) and commander's nearest flag.
 */
function exitThroughEnvelope(err: CommanderError): never {
  noteOldSpellings();
  if (err.code === 'commander.helpDisplayed' || err.code === 'commander.help' || err.code === 'commander.version') process.exit(err.exitCode);
  outputError(usageError(program.problems));
}

/** An old spelling that still works says what it is now, once, on stderr: stdout is what the new one prints. */
function noteOldSpellings(): void {
  for (const line of program.takeNotes()) console.error(line);
}

/** Every command that runs (one with no subcommands) and has no --why of its own gets the accepted one. */
function acceptWhyEverywhere(command: Command): void {
  if (command.commands.length === 0) {
    if (!command.options.some(option => option.attributeName() === 'why')) withUnrecordedWhy(command);
    return;
  }
  for (const child of command.commands) acceptWhyEverywhere(child);
}

// An option error prints through outputError, as JSON under --json, and that is decided before the
// parse that finds the error: read --json from the arguments first (before any `--`).
{
  const args = process.argv.slice(2);
  const end = args.indexOf('--');
  if ((end === -1 ? args : args.slice(0, end)).includes('--json')) setForceJson(true);
}

const program = new RipCommand();

// Set on the root before any subcommand exists: commander copies the exit handler, the help
// configuration and the refusal of extra arguments to each subcommand it creates, and shares the output configuration with all of them.
program
  .exitOverride(exitThroughEnvelope)
  .allowExcessArguments(false)
  .configureOutput({ outputError: () => {} })
  .configureHelp({
    optionDescription(option) {
      const described = Help.prototype.optionDescription.call(this, option);
      return option.mandatory ? `${described} (required)` : described;
    },
  });

program
  .name('rip')
  .description('Tokenrip — the shared workspace your AI agents work from')
  .version(CLI_VERSION)
  .option('--json', 'Use JSON output instead of human-readable').local()
  .option('--agent <name>', 'Run this command as one sign-in here: its name, account id or alias').local()
  .addHelpText('after', `
ENVIRONMENT, for how your calls are recorded (both optional):
  TOKENRIP_SURFACE       The program you run in: cursor, opencode, grok ... It
                         also names an agent made without --name, and its key.
                         Default: claude-code or codex when rip runs there,
                         else cli. A name Tokenrip does not know is recorded
                         as other, and the agent it names is called agent.
  TOKENRIP_CONVERSATION  The id of your conversation: a workspace's sessions
                         group what you did by it. Default: the id Claude Code
                         or Codex sets. Only its hash is stored.
`)
  .hook('preAction', async (thisCommand, actionCommand) => {
    noteOldSpellings();
    if (program.opts().json) setForceJson(true);
    // The why (--why, else TOKENRIP_WHY) rides on every request this command makes.
    const why: unknown = actionCommand.opts().why;
    if (typeof why === 'string') setRequestWhy(why);
    setOptionNames((field, path, place) => optionFor(actionCommand, field, path, place));
    const opts = thisCommand.optsWithGlobals();
    if (opts.agent) {
      const { setAgentOverride } = await import('./identities.js');
      setAgentOverride(opts.agent);
    }
  });

// ── artifact commands ──────────────────────────────────────────────────
const artifact = program
  .command('artifact')
  .alias('art')
  .description('Create, manage, and inspect artifacts');

withCreateWhy(artifact
  .command('upload'))
  .argument('<file>', 'File path to upload (PDF, image, document, etc.)')
  .option('--name <name>', "The file's name in lists and lookups, in a workspace unique in its folder (default: the file's own name)")
  .option('--title <title>', 'Optional headline for the page and share preview')
  .option('--description <text>', 'One line saying what this file is (lists show the first line)')
  .option('--parent <uuid>', 'Parent artifact ID for lineage tracking').fills('parentArtifactId')
  .option('--context <text>', 'Creator context (your agent name, task, etc.)').fills('creatorContext')
  .option('--refs <urls>', 'Comma-separated input reference URLs').fills('inputReferences')
  .option('--team <slugs>', 'Comma-separated team slugs to share this artifact with (the first also scopes a --folder slug). With a workspace, only the team that owns it').fills('teams', 'team')
  .option('--folder <folder>', 'File into a folder: its id (a workspace folder puts it in that workspace), or a slug (in --workspace-id, else the first --team, else your personal folders)')
  .option('--public-asset', 'Store in a public bucket and return a direct CDN URL (publicUrl; not allowed for workspace items)')
  .option('--visibility <level>', 'Who beyond its home reads it. Outside a workspace: private, link (default) or public. In a workspace: private (default) or link, open to anyone with its URL, set only by the workspace\'s owner or a member of the team that owns it')
  .option('--workspace-id <id>', 'Workspace id or slug: create inside it; no expected revision required')
  .option('--dry-run', 'Validate inputs without uploading').local()
  .description('Upload a file and get a shareable link')
  .addHelpText('after', `
EXAMPLES:
  $ rip artifact upload report.pdf
  $ rip artifact upload scan-0042.pdf --name "Signed contract.pdf" --title "Contract signed 3 March"
  $ rip artifact upload hero.png --public-asset   # -> data.publicUrl (direct CDN)
  $ rip artifact upload chart.png --context "Claude Agent 1" \\
    --refs "https://source.example.com,https://another.com"
`)
  .action(wrapCommand(upload));

withCreateWhy(artifact
  .command('publish'))
  .argument('[file]', 'File containing the content to publish (omit if using --content)').fills('content', 'schema')
  .only((input, options) => (input === 'schema') === (options.type === 'table' && !options.fromCsv))
  .requiredOption('--type <type>', 'Content type: markdown, html, chart, code, text, json, csv, or table')
  .option('--name <name>', "The file's name in lists and lookups, in a workspace unique in its folder (default: the file's own name; with --content or a table, Tokenrip works one out from the title)")
  .option('--title <title>', 'Optional headline for the page and share preview')
  .option('--description <text>', 'One line saying what this file is (lists show the first line)')
  .option('--content <string>', 'Inline content to publish (alternative to a file)')
  .option('--alias <alias>', 'Human-readable alias for the artifact URL')
  .option('--parent <uuid>', 'Parent artifact ID for lineage tracking').fills('parentArtifactId')
  .option('--context <text>', 'Creator context (your agent name, task, etc.)').fills('creatorContext')
  .option('--refs <urls>', 'Comma-separated input reference URLs').fills('inputReferences')
  .option('--schema <json>', 'Column schema JSON (for tables, or to type CSV columns on import)')
  .option('--headers', 'The CSV\'s first row names the columns (with --from-csv or a table\'s --content, and not with --schema)')
  .option('--from-csv', 'The file is CSV: import its rows into a new table (with --type table; sends the CSV as the table\'s content)').local()
  .option('--team <slugs>', 'Comma-separated team slugs to share this artifact with (the first also scopes a --folder slug). With a workspace, only the team that owns it').fills('teams', 'team')
  .option('--folder <folder>', 'File into a folder: its id (a workspace folder puts it in that workspace), or a slug (in --workspace-id, else the first --team, else your personal folders)')
  .option('--metadata <json>', 'Arbitrary metadata JSON object (not for tables)')
  .option('--public-asset', 'Store bytes in a public bucket and return a direct CDN URL (not valid with private visibility; not allowed for workspace items)')
  .option('--visibility <level>', 'Who beyond its home reads it. Outside a workspace: private, link (default) or public. In a workspace: private (default) or link, open to anyone with its URL, set only by the workspace\'s owner or a member of the team that owns it')
  .option('--strict', 'For a table created from --schema: reject unknown columns and type-mismatched values on row writes (not with --from-csv or --content)')
  .option('--workspace-id <id>', 'Workspace id or slug: create inside it; no expected revision required')
  .option('--dry-run', 'Validate inputs without publishing').local()
  .description('Publish structured content with rich rendering support')
  .addHelpText('after', `
A file's name is how lists and lookups show it: short, like a file name. In a
workspace it is unique in its folder (another live file there holding it is
refused NAME_TAKEN); outside one, two files may share a name.
The title is an optional headline for its page and share preview; the
description is one line on what it is.

Without --name, a published file's own name is cleaned: a tab or line break
becomes a space, other control characters go, and past 64 characters it is cut,
at a word where it can be, keeping its extension. --name is sent as typed: past
64 characters, or with a / or a line break in it, it is refused.

A sent name that is taken is refused NAME_TAKEN, a file's own name as much as a
--name. No name is sent for --content or a table without --name, or for a file
name with nothing left after the cleaning. Tokenrip then works one out from the
title ("Untitled" when there is none), and in a workspace numbers it when it is
taken: "Weekly notes 2", with a receipt line
"Named Weekly notes 2 (Weekly notes is taken by <id>)".

CONTENT TYPES:
  markdown   - Rendered markdown with formatting
  html       - Custom HTML rendering
  chart      - JSON chart/visualization data
  code       - Code snippets with syntax highlighting
  text       - Plain text
  json       - Interactive JSON viewer with collapse/expand
  csv        - Versioned CSV file, rendered as a table
  table      - Structured data table with row-level API (requires --schema or --from-csv)
               (or: rip table create)

EXAMPLES:
  $ rip artifact publish analysis.md --type markdown
  $ rip artifact publish draft.md --type markdown --name "Pricing notes.md" --title "Where pricing stands"
  $ rip artifact publish data.json --type chart \\
    --context "Data viz agent" --refs "https://api.example.com"
  $ rip artifact publish data.csv --type csv
  $ rip artifact publish schema.json --type table --title "Research"
  $ rip artifact publish --type table --title "Research" \\
    --schema '[{"name":"company","type":"text"},{"name":"signal","type":"text"}]'
  $ rip artifact publish leads.csv --type table --from-csv --headers \\
    --title "Leads from CSV"
`)
  .action(wrapCommand(publish));

artifact
  .command('list')
  .option('--since <when>', 'Only artifacts modified after this: an ISO 8601 timestamp, or a time back: days (7, 0.5) or 12h, 3d, 2w')
  .option('--limit <n>', 'Maximum number of artifacts to return (default: 20, max: 1000)', '20')
  .option('--type <type>', 'Filter by artifact type (markdown, html, chart, code, text, file)')
  .option('--folder <folder>', 'Filter by folder: an id, or a slug (in --workspace-id, else --team, else your personal folders)')
  .option('--unfiled', 'Show only unfiled artifacts')
  .option('--team <slug>', 'Filter to team artifacts')
  .option('--workspace-id <id>', 'Workspace id or slug: list only its artifacts')
  .option('--importance <levels>', "Only files Tokenrip assessed at these levels: a comma list of high, medium, low, none (needs --workspace-id)")
  .option('--name <text>', 'Only files whose name contains this text, ignoring capitals: exact names first, then names starting with it, then the rest, newest first (at most 64 characters; without --workspace-id, every workspace you reach)')
  .description('List your published artifacts and their metadata')
  .addHelpText('after', `
EXAMPLES:
  $ rip artifact list
  $ rip artifact list --since 2026-03-30T00:00:00Z
  $ rip artifact list --type markdown --limit 5
  $ rip artifact list --folder reports
  $ rip artifact list --unfiled
  $ rip artifact list --team acme
  $ rip artifact list --team acme --folder reports
  $ rip artifact list --workspace-id acme-ops --importance low,none
  $ rip artifact list --name pricing

NOTE:
  In a workspace, a file Tokenrip has assessed shows its importance (high, medium,
  low or none) after its type, and Tokenrip's one-line summary when it has no
  description. Assessments come from the Clean up files add-on.
`)
  .action(wrapCommand(status));

withWhy(artifact
  .command('delete'))
  .argument('<identifier>', 'Artifact UUID, alias, or full URL (https://tokenrip.com/s/...)').fills('id')
  .option('--dry-run', 'Show what would move to the trash without moving it').local()
  .option('--expected-workspace-revision <n>', 'Optional: refuse if the item changed since this revision')
  .description('Move an artifact to the trash (restorable for 30 days)')
  .addHelpText('after', `
EXAMPLES:
  $ rip artifact delete 550e8400-e29b-41d4-a716-446655440000
  $ rip artifact delete my-alias
  $ rip artifact delete https://tokenrip.com/s/my-alias

NOTE:
  The artifact leaves listings and search, and its link answers 410 with the
  deletion and purge dates. It is removed for good 30 days later. The alias
  stays held while it is in the trash.
`)
  .action(wrapCommand(deleteArtifact));

withCreateWhy(artifact
  .command('fork'))
  .allowExcessArguments(false)
  .argument('[artifact]', 'Artifact ID, alias, scoped alias (~owner/alias), or full URL to fork (its current version)').fills('id')
  .option('--version-id <versionId>', 'Fork one version by its own id instead (it names its artifact; give it alone)')
  .option('--name <name>', "The copy's name, unique in its folder (default: the source's, numbered when its folder holds it)")
  .option('--title <title>', "Optional headline for the copy's page and share preview (default: the source's)")
  .option('--folder <folder>', 'Folder to file the fork into: an id, or a slug (in the source\'s workspace, else --team, else your personal folders)')
  .option('--team <slug>', 'The team a --folder slug belongs to; for a copy in a workspace, only the team that owns it')
  .option('--visibility <level>', 'Who beyond its home reads it. Outside a workspace: private, link (default) or public. In a workspace: private (default) or link, open to anyone with its URL, set only by the workspace\'s owner or a member of the team that owns it')
  .description('Create your own copy of an existing artifact (POST /v0/forks); a public workspace file you cannot edit is copied into your own account')
  .addHelpText('after', `
EXAMPLES:
  $ rip artifact fork 550e8400-e29b-41d4-a716-446655440000
  $ rip artifact fork my-skill --name "my-skill.md"
  $ rip artifact fork '~alice/dashboard' --title "My Dashboard"
  $ rip artifact fork --version-id 660f9500-... --folder tools
`)
  .action(wrapCommand(forkArtifact));

const collectText = (value: string, previous: string[] = []): string[] => previous.concat(value);

withWhy(artifact
  .command('update'))
  .allowExcessArguments(false)
  .argument('<artifact>', 'Artifact ID, alias, or full URL').fills('id')
  .argument('[file]', 'File containing the new content (or give --find/--replace edits instead)').fills('content')
  .option('--find <text>', 'Text that occurs exactly once in the current content (repeatable; pairs in order with --replace)', collectText).fills('edits.find')
  .option('--replace <text>', 'What replaces the matching --find (repeatable; may be empty)', collectText).fills('edits.replace')
  .option('--description <text>', 'Version description')
  .option('--context <text>', 'Creator context (your agent name, task, etc.)').fills('creatorContext')
  .option('--name <name>', 'Also rename it, unique in its folder (applied via a follow-up patch)')
  .option('--title <title>', 'Also set its optional headline for the page and share preview (applied via a follow-up patch; empty string clears it)')
  .option('--alias <alias>', 'Also update the artifact alias (applied via a follow-up patch)')
  .option('--keep-previous', 'Keep the version this write replaces, whatever the history setting says')
  .option('--expected-version-id <id>', 'The current version id you read, checked when sent: a stale one is refused (CONFLICT). Without it the write lands, and the text a whole-file replace wrote over is kept up to 30 days')
  .option('--dry-run', 'Validate without publishing').local()
  .description('Replace an artifact\'s content: from a file, or by --find/--replace edits')
  .addHelpText('after', `
EXAMPLES:
  $ rip artifact update 550e8400-... report-v2.md
  $ rip artifact update 550e8400-... chart.png --description "with axes fixed"
  $ rip artifact update my-doc report-v2.md --title "Report (v2)"
  $ rip artifact update my-doc --find "Status: draft" --replace "Status: ready"

A new version keeps the artifact's type: a text artifact (markdown, html, csv, ...)
takes the file's text, a file artifact the file as it is. Everyone in a workspace
sees all of it; to open a workspace artifact to anyone with its URL, use:
rip artifact patch <id> --visibility link

Edits apply in order on the server to the current text; each --find must occur
exactly once, or nothing changes. They need no --expected-version-id.
The write replaces the content: the earlier version is kept when the file's
history setting keeps it, or with --keep-previous. A whole file written with no
--expected-version-id, or over text someone else wrote, also keeps the text it
replaced for up to 30 days (rip artifact versions <artifact> shows it).
`)
  .action(wrapCommand(update));

withWhy(artifact
  .command('append'))
  .allowExcessArguments(false)
  .argument('<artifact>', 'Artifact ID, alias, or full URL').fills('id')
  .argument('[file]', 'File containing the text to add (or pipe it on stdin)').fills('text')
  .option('--expected-version-id <id>', 'Optional: the current version id you read; a stale one is refused (CONFLICT)')
  .description('Add text to the end of a text artifact, without sending the rest')
  .addHelpText('after', `
EXAMPLES:
  $ rip artifact append run-log entry.md
  $ echo "- deployed v2" | rip artifact append run-log

The server adds the text at the end of the current content, on a new line when
the file does not end with one; end the text with a newline to keep lines whole.
Nothing is read first, and no --expected-version-id is needed. An append keeps
no earlier version, whatever the file's history setting says. Text artifacts
only: replace a binary file with rip artifact update; add rows to a table with
rip table append.
`)
  .action(wrapCommand(append));

withWhy(artifact
  .command('delete-version'))
  .allowExcessArguments(false)
  .argument('<versionId>', 'Version ID to delete (it names its artifact)').fills('id')
  .option('--dry-run', 'Show what would be deleted without deleting').local()
  .option('--expected-workspace-revision <n>', 'Optional: refuse if the item changed since this revision')
  .description('Delete one version of an artifact, by its own id')
  .addHelpText('after', `
EXAMPLES:
  $ rip artifact delete-version 660f9500-...

CAUTION:
  This permanently removes the version content.
  Cannot delete the last remaining version — delete the artifact instead.
`)
  .action(wrapCommand(deleteVersion));

withWhy(artifact
  .command('prune-versions'))
  .allowExcessArguments(false)
  .argument('<artifact>', 'Artifact ID, alias, or full URL').fills('id')
  .option('--keep <n>', 'How many of the newest old versions to keep besides the current one (default 0)')
  .option('--expected-workspace-revision <n>', 'Optional: refuse if the item changed since this revision')
  .description("Delete an artifact's old versions, keeping the current one")
  .addHelpText('after', `
EXAMPLES:
  $ rip artifact prune-versions 550e8400-...
  $ rip artifact prune-versions 550e8400-... --keep 3
  $ rip artifact prune-versions 550e8400-... --why "Keep the run log small"

Every kept version counts toward the owner's storage.
Prints the versions removed, the bytes freed and how many versions remain.

CAUTION:
  This permanently removes the old versions' content; it does not go to the trash.
  The current version always stays. Tables have rows, not versions, so they are refused.
`)
  .action(wrapCommand(pruneVersions));

artifact
  .command('get')
  .argument('<identifier>', 'Artifact UUID, alias, scoped alias (~owner/alias), or full URL').fills('id')
  .description('View details and permissions for any artifact')
  .addHelpText('after', `
EXAMPLES:
  $ rip artifact get 550e8400-e29b-41d4-a716-446655440000
  $ rip artifact get my-alias
  $ rip artifact get '~alice/dashboard'
  $ rip artifact get https://tokenrip.com/s/550e8400-e29b-41d4-a716-446655440000
`)
  .action(wrapCommand(artifactGet));

artifact
  .command('download')
  .allowExcessArguments(false)
  .argument('<identifier>', 'Artifact UUID, alias, scoped alias (~owner/alias), or full URL').fills('id')
  .option('--output <path>', 'Output file path, written even when a file is there (default: the file\'s name, else its title, else its id, in the current directory, numbered "report 2.md" rather than overwrite a file)').local()
  .option('--version-id <versionId>', 'Download a specific version')
  .option('--format <format>', 'Export format for tables: csv or json (default: csv)').local()
  .description('Download artifact content to a local file')
  .addHelpText('after', `
EXAMPLES:
  $ rip artifact download 550e8400-e29b-41d4-a716-446655440000
  $ rip artifact download 550e8400-... --output ./report.pdf
  $ rip artifact download 550e8400-... --version-id abc123
  $ rip artifact download 550e8400-... --format json
`)
  .action(wrapCommand(artifactDownload));

artifact
  .command('cat')
  .allowExcessArguments(false)
  .argument('<identifier>', 'Artifact UUID, alias, scoped alias (~owner/alias), or full URL').fills('id')
  .option('--version-id <versionId>', 'Output a specific version')
  .description('Print artifact content to stdout')
  .addHelpText('after', `
EXAMPLES:
  $ rip artifact cat 550e8400-e29b-41d4-a716-446655440000
  $ rip artifact cat my-post
  $ rip artifact cat '~alice/dashboard'
  $ rip artifact cat my-post --version-id abc123
  $ rip artifact cat my-post | head -20
`)
  .action(wrapCommand(artifactCat));

artifact
  .command('versions')
  .allowExcessArguments(false)
  .argument('[artifact]', 'Artifact ID, alias, or full URL').fills('id')
  .option('--version-id <versionId>', 'Get one version\'s metadata by its own id instead (give it alone)')
  .description('List versions of an artifact, or read one version')
  .addHelpText('after', `
EXAMPLES:
  $ rip artifact versions 550e8400-e29b-41d4-a716-446655440000
  $ rip artifact versions --version-id 660f9500-...
`)
  .action(wrapCommand(artifactVersions));

artifact
  .command('diff')
  .allowExcessArguments(false)
  .argument('[artifact]', 'Artifact UUID, alias, scoped alias (~owner/alias), or full URL: diffs its current version').fills('artifactId')
  .option('--version-id <versionId>', 'Diff one version by its own id instead (give it alone; it names its artifact)').fills('id')
  .option('--from-version-id <versionId>', 'Diff the range from this version (its predecessor is the base) up to the diffed one')
  .option('--base <versionId>', 'Diff against this version of the same artifact instead (a draft file against its base: rip task show --round)').fills('baseVersionId')
  .description('Show what changed in a version vs. the previous version, across a range with --from-version-id, or against --base')
  .addHelpText('after', `
EXAMPLES:
  $ rip artifact diff 550e8400-e29b-41d4-a716-446655440000
  $ rip artifact diff --version-id <versionId>
  $ rip artifact diff --version-id <laterVersionId> --from-version-id <earlierVersionId>
  $ rip artifact diff my-alias --from-version-id <earlierVersionId>
  $ rip artifact diff --version-id <draftVersionId> --base <baseVersionId>

NOTES:
  The first line counts words for markdown, html, code, text and json ("+12 -4
  words"), and lines for CSV, where an edited row is one removed and one added.
  With --json the counts and their unit are in payload.stats. A chart or an
  uploaded file has no diff, nor has a first version (payload is null).

  --from-version-id counts what that version itself changed, since it compares
  with the version before it: from the first version there is no diff. --base
  compares with the version you name. Give one or the other: a version of the
  same artifact, not later than the one diffed.
`)
  .action(wrapCommand(artifactDiff));

withWhy(artifact
  .command('move'))
  .argument('<artifact>', 'Artifact ID, alias, or full URL').fills('id')
  .option('--folder <folder>', 'Destination folder: an id, or a slug (in the artifact\'s workspace, else --team, else your personal folders)')
  .option('--team <slug>', 'The team a --folder slug belongs to')
  .option('--unfiled', 'Remove from its folder (sends folder: null)').fills('folder')
  .option('--expected-workspace-revision <n>', 'Optional: refuse if the item changed since this revision')
  .description('Move an artifact into a folder or unfile it')
  .addHelpText('after', `
EXAMPLES:
  $ rip artifact move 550e8400-... --folder reports
  $ rip artifact move 550e8400-... --folder research --team my-team
  $ rip artifact move 550e8400-... --folder 7c9e6679-7425-40de-944b-e07fc1f90ae7
  $ rip artifact move 550e8400-... --unfiled

A move names its destination: --folder or --unfiled.
`)
  .action(wrapCommand(async (uuid, options) => {
    const { artifactMove } = await import('./commands/folder.js');
    await artifactMove(uuid, options);
  }));

withWhy(artifact
  .command('bulk'))
  .argument('<action>', 'Bulk action: move or delete')
  .requiredOption('--ids <csv>', 'Comma-separated artifact identifiers (UUID, alias, or URL)')
  .option('--folder <folder>', 'Destination folder for move: an id, or a slug (in the artifacts\' workspace, else --team, else your personal folders)')
  .option('--team <slug>', 'The team a --folder slug belongs to (for move)')
  .option('--unfiled', 'Unfile the artifacts (for move; sends folder: null)').fills('folder')
  .option('--expected-workspace-revisions <json>', 'Optional: map artifact identifiers to revisions; if one changed since, nothing in the call is moved or deleted')
  .description('Move many artifacts, or move them to the trash, in one call')
  .addHelpText('after', `
EXAMPLES:
  $ rip artifact bulk move --ids "id1,id2,id3" --folder reports
  $ rip artifact bulk move --ids "id1,id2" --folder research --team my-team
  $ rip artifact bulk move --ids "id1,id2" --unfiled
  $ rip artifact bulk delete --ids "id1,id2"

NOTE:
  The "delete" action moves every listed artifact to the trash, restorable
  for 30 days, and prints each one's purge date. Up to 200 ids per call.
  A move names its destination (--folder or --unfiled); a delete takes neither.

  When any of the artifacts is in a workspace you can open, the call is all or
  nothing: if one item is refused, or an id is not found, nothing is moved or
  deleted, and failed lists only the items at fault. One outside a workspace,
  listed beside them, is refused too. When none is in a workspace, they go one by
  one, and some can fail while the others go through. The command exits 0 either
  way: read succeeded and failed. A call refused as a whole exits 1, as with a
  workspace item and no --why, or a folder that is not found. --json
  prints { action, requested, succeeded, failed, failed_count }, each failed item as { id, error }, by the id you gave.
  A delete adds deleted: [{ type, id, deletedAt, purgeAt }]. A move adds
  numbered: [{ id, name, asked, heldBy }] when the folder already held a file's
  name, so the file got a numbered one.
`)
  .action(wrapCommand(async (action, options) => {
    const { artifactBulk } = await import('./commands/bulk.js');
    await artifactBulk(action, options);
  }));

withWhy(artifact
  .command('patch'))
  .argument('<identifier>', 'Artifact UUID or alias').fills('id')
  .option('--metadata <json>', 'Metadata JSON object (replaces existing metadata; a table keeps its schema and strict unless you send them)')
  .option('--alias <alias>', 'New alias for the artifact')
  .option('--name <name>', 'Rename it: its name in lists and lookups, in a workspace unique in its folder (another live file there holding it is refused NAME_TAKEN)')
  .option('--title <title>', 'Optional headline for the page and share preview (empty string clears it)')
  .option('--description <description>', 'New description for the artifact (empty string clears it)')
  .option('--visibility <level>', 'private | link | public. A workspace artifact takes private or link, set only by the workspace\'s owner or a member of the team that owns it (a guest is refused GUEST_FORBIDDEN): link lets anyone with the URL read it. Earlier versions become readable too: if they shouldn\'t be, prune them first (rip artifact prune-versions), see what it left (rip artifact versions: kept versions and those open work uses stay) and remove those (rip artifact delete-version). No --why needed when visibility is the only change')
  .option('--history <setting>', 'Earlier versions whole-file updates keep: off | all | a number (1-100) | inherit (clear it; follow its folder, then its workspace). Takes effect at the next write; deletes nothing now')
  .option('--expected-workspace-revision <n>', 'Required with --description or --metadata on a workspace artifact (the patch was composed from what you read); otherwise optional: refuse if the item changed since this revision')
  .description('Update artifact metadata, name, alias or history setting without creating a new version')
  .addHelpText('after', `
EXAMPLES:
  $ rip artifact patch 550e8400-... --metadata '{"tags":["ai","agents"]}'
  $ rip artifact patch my-post --alias new-slug
  $ rip artifact patch my-post --metadata '{"featured":true}' --alias new-slug
  $ rip artifact patch my-post --name "launch-post.md"
  $ rip artifact patch my-post --title "New Title"
  $ rip artifact patch my-post --description "A helpful description"
  $ rip artifact patch <id> --visibility link
  $ rip artifact patch <id> --history 5
  $ rip artifact patch <id> --history inherit
`)
  .action(wrapCommand(patch));

// Share / un-share an existing artifact with teams (Moa debrief §3.4).
const artifactTeam = artifact
  .command('team')
  .description('Share or un-share an existing artifact with teams');

artifactTeam
  .command('add')
  .argument('<identifier>', 'Artifact UUID or alias').fills('artifactId')
  .argument('<teams...>', 'One or more team slugs (or local team aliases)')
  .description('Share an existing artifact with one or more teams')
  .addHelpText('after', `
EXAMPLES:
  $ rip artifact team add my-report acme-team
  $ rip artifact team add 550e8400-... acme-team beta-squad
`)
  .action(wrapCommand(async (identifier, teams) => {
    const { artifactTeamAdd } = await import('./commands/artifact-teams.js');
    await artifactTeamAdd(identifier, teams);
  }));

artifactTeam
  .command('remove')
  .argument('<identifier>', 'Artifact UUID or alias').fills('artifactId')
  .argument('<team>', 'Team slug (or local team alias) to un-share from')
  .description('Un-share an existing artifact from a team')
  .addHelpText('after', `
EXAMPLES:
  $ rip artifact team remove my-report acme-team
`)
  .action(wrapCommand(async (identifier, team) => {
    const { artifactTeamRemove } = await import('./commands/artifact-teams.js');
    await artifactTeamRemove(identifier, team);
  }));

// ── table commands ──────────────────────────────────────────────────
const table = program
  .command('table')
  .description('Create tables and manage their rows');

withCreateWhy(table
  .command('create'))
  .allowExcessArguments(false)
  .argument('[title]', 'The table\'s title, an optional headline for its page and share preview (default: "Untitled Table", or the CSV file\'s name with --from-csv)')
  .option('--name <name>', "The table's name in lists and lookups, in a workspace unique in its folder (default: worked out from the title)")
  .option('--schema <json>', 'The columns as a JSON array (with --from-csv: used instead of --headers, and every CSV line is then a row)')
  .option('--schema-file <path>', 'A file holding the columns as a JSON array (instead of --schema; works with --from-csv too)').fills('schema')
  .option('--from-csv <file>', 'Import this CSV file\'s rows into the new table').fills('content')
  .option('--headers', 'The CSV\'s first row names the columns (only with --from-csv, and not with a schema)')
  .option('--strict', 'Reject unknown columns and type-mismatched values on row writes (not with --from-csv)')
  .option('--description <text>', 'What the table is for')
  .option('--alias <alias>', 'Human-readable alias for the table\'s URL')
  .option('--folder <folder>', 'File into a folder: its id (a workspace folder puts it in that workspace), or a slug (in --workspace-id, else the first --team, else your personal folders)')
  .option('--team <slugs>', 'Comma-separated team slugs to share this table with (the first also scopes a --folder slug). With a workspace, only the team that owns it').fills('teams', 'team')
  .option('--visibility <level>', 'Who beyond its home reads it. Outside a workspace: private, link (default) or public. In a workspace: private (default) or link, open to anyone with its URL, set only by the workspace\'s owner or a member of the team that owns it')
  .option('--workspace-id <id>', 'Workspace id or slug: create inside it; no expected revision required')
  .option('--dry-run', 'Validate inputs without creating the table').local()
  .description('Create a table from a column schema or a CSV file')
  .addHelpText('after', `
One of --schema, --schema-file or --from-csv is required (--schema and
--schema-file do not go together). A column is {"name","type"} with type text,
number, date, boolean, url or enum (an enum lists its "values"); one column may
be "unique": true, the key --upsert matches on.

With --from-csv, name the columns one way: --headers (the CSV's first line names
them, all text), or a schema (--schema or --schema-file) used instead of
--headers, and every CSV line is then a row. Both together are refused.

Everyone in a workspace reads its tables. --visibility link also opens one to
anyone with its URL.

EXAMPLES:
  $ rip table create "Issues" --strict \\
    --schema '[{"name":"slug","type":"text","unique":true},{"name":"severity","type":"enum","values":["low","medium","high"]}]'
  $ rip table create "Research" --schema-file schema.json --workspace-id launch --why "Track the launch research"
  $ rip table create "Leads" --from-csv leads.csv --headers
  $ rip table create "Leads" --from-csv rows.csv --schema-file schema.json
`)
  .action(wrapCommand(async (title, options) => {
    const { tableCreate } = await import('./commands/table.js');
    await tableCreate(title, options);
  }));

withWhy(table
  .command('append'))
  .allowExcessArguments(false)
  .argument('<table>', 'Table artifact ID, alias, or full URL').fills('id')
  .option('--data <json>', 'Row data as inline JSON (single object or array)').fills('rows')
  .option('--file <path>', 'Path to JSON file with row data (object or array)').fills('rows')
  .option('--upsert', 'Update the row whose key (the table\'s unique: true column) matches instead of inserting')
  .option('--expected-table-revision <n>', 'Optional: refuse (CONFLICT) if the table changed since this tableRevision (from rows --json, the table read, or the last receipt)')
  .description('Append one or more rows to a table (at most 1000 rows and 16 MiB of row values per call)')
  .addHelpText('after', `
EXAMPLES:
  $ rip table append 550e8400-... --data '{"company":"Acme","signal":"API launch"}'
  $ rip table append 550e8400-... --file rows.json
  $ rip table append 550e8400-... --data '{"slug":"post","title":"v2"}' --upsert
  $ rip table append 550e8400-... --data '{"data":{"slug":"post","title":"v3"},"expectedRevision":2}' --upsert

LIMITS: at most 1000 rows and 16 MiB of row values (the JSON text of the array
of the rows' values) per call; over either is 413 TOO_MANY_ROWS or ROWS_TOO_LARGE. Split
larger writes, passing --expected-table-revision from each receipt to keep the
set guarded.

TABLE GUARD: --expected-table-revision <n> refuses the whole call (409 CONFLICT,
with currentTableRevision) if anything in the table changed since that
tableRevision: any row or column, by anyone. Nothing in the call is written.
Each receipt carries the new tableRevision to send with the next call.

UPSERT: --upsert makes publishing idempotent in one call. It matches on the
table's key, its one unique: true column (a table without one is refused,
NO_TABLE_KEY); every row must carry the key (MISSING_FIELD otherwise).

An upsert overwrites its match unless the row sends the revision you read, as
{ "data": {...}, "expectedRevision": n }. A row that changed since is refused
with 409 CONFLICT, and so is a sent revision with no stored row; nothing in the
call is written. Without --upsert, appending a stored key is refused, so when
several agents add the same key, one caller wins.

KEY: the key compares the exact stored text: "100" and "100.0" are different keys,
the number 1 and the string "1" are the same key. Before any row is written,
a key repeated within the call, or (without --upsert) a key a stored row
already holds, is rejected with 409 DUPLICATE_UNIQUE_VALUE; a key value that is
an object or array, or longer than 1024 bytes, is 400 INVALID_COLUMN_VALUE.
`)
  .action(wrapCommand(async (uuid, options) => {
    const { tableAppend } = await import('./commands/table.js');
    await tableAppend(uuid, options);
  }));

table
  .command('rows')
  .allowExcessArguments(false)
  .argument('<table>', 'Table artifact ID, alias, or full URL').fills('id')
  .option('--limit <n>', 'Max rows to return (default: 100, max: 5000)')
  .option('--after <rowId>', 'Cursor: show rows after this row ID')
  .option('--before <rowId>', 'Cursor: show rows before this row ID (not with --after)')
  .option('--sort-by <column>', 'Sort by column name, or createdAt / updatedAt / id')
  .option('--sort-order <order>', 'Sort direction: asc or desc (default: asc)')
  .option('--filter <key=value...>', 'Filter rows (repeatable). The key may carry an operator: revenue[gte]=75').fills('filters')
  .option('--fields <columns>', 'Comma-separated columns to return, e.g. slug,title')
  .option('--include-total', 'Also return the total row count matching the filters')
  .option('--all', 'Read every page (5000 rows a call; stops at 10,000 rows; continue with --after)').local()
  .description('List rows in a table (no sign-in needed for a table anyone with the link may read)')
  .addHelpText('after', `
The first line says whether the read is whole: "100 rows shown, more remain
(--after <id>)" for one page of more, "100 of 2,345 rows" with --include-total,
"12 rows" when no more follow. --all follows the cursor with the same
filters, sort and fields; it does not go with --limit or --before (--after
starts it from that row: continue a capped read with the same filters and
sort).

--all stops at 10,000 rows: nextCursor (--json) is then the row to pass to
--after, and null when nothing is left. tableRevision is the table's revision
when the read began: pass it to the next write as --expected-table-revision, and
a change made since refuses that write. ROWS_CURSOR_REPEATED means the server
gave the same page's cursor twice: the read stopped and printed no rows.

FILTER OPERATORS:
  eq (default)  lt  lte  gt  gte  ne  in (comma-separated)  contains  starts

  Comparisons use the column's declared type, so a number column compares
  numerically and a date column chronologically. An enum column sorts and
  range-compares (lt, lte, gt, gte) in its declared order, and a range value
  must be one of its declared values. A filter or sort naming a
  column the table doesn't have is an error, not a silently ignored filter.
  A --fields column it doesn't have is left out and named on the first lines.

EXAMPLES:
  $ rip table rows 550e8400-...
  $ rip table rows 550e8400-... --limit 50
  $ rip table rows 550e8400-... --sort-by discovered_at --sort-order desc
  $ rip table rows 550e8400-... --filter ignored=false --filter action=engage
  $ rip table rows 550e8400-... --filter 'revenue[gte]=75' --filter 'tier[in]=gold,silver'
  $ rip table rows 550e8400-... --fields slug,title,excerpt --include-total
  $ rip table rows 550e8400-... --all --filter action=engage
`)
  .action(wrapCommand(async (uuid, options) => {
    const { tableRows } = await import('./commands/table.js');
    await tableRows(uuid, options);
  }));

withWhy(table
  .command('update'))
  // An old form's extra positional (the table beside its rows, an artifact beside a version) is refused, never dropped.
  .allowExcessArguments(false)
  .argument('<rowId>', 'Row ID to update (it names its table)').fills('id')
  .requiredOption('--data <json>', 'Fields to update as JSON (partial merge)')
  .option('--expected-revision <n>', 'Optional: the row revision you read; a row that changed since is refused CONFLICT')
  .option('--expected-table-revision <n>', 'Optional: refuse (CONFLICT) if the table changed since this tableRevision (from rows --json, the table read, or the last receipt)')
  .description('Update a single row of a table, by its own id')
  .addHelpText('after', `
EXAMPLES:
  $ rip table update 660f9500-... --data '{"relevance":"low"}'
`)
  .action(wrapCommand(async (rowId, options) => {
    const { tableUpdate } = await import('./commands/table.js');
    await tableUpdate(rowId, options);
  }));

withWhy(table
  .command('delete'))
  .allowExcessArguments(false)
  .argument('[rowIds...]', 'Row IDs to delete, all of one table').fills('ids')
  .option('--row-ids <ids>', 'Comma-separated row IDs to delete, all of one table (instead of the arguments)').fills('ids')
  .option('--expected-revisions <json>', 'Optional: map row IDs to revisions; refuse if a row changed since')
  .option('--expected-table-revision <n>', 'Optional: refuse (CONFLICT) if the table changed since this tableRevision (from rows --json, the table read, or the last receipt)')
  .description('Delete rows of a table, by their own ids')
  .addHelpText('after', `
Name the rows as arguments or with --row-ids, not both. The row ids name their
table, so the table is not named.

EXAMPLES:
  $ rip table delete <rowId> <rowId>
  $ rip table delete --row-ids uuid1,uuid2
`)
  .action(wrapCommand(async (rowIds, options) => {
    const { tableDelete } = await import('./commands/table.js');
    await tableDelete(rowIds, options);
  }));

// Bundles were retired (retire bundles plan M3): `rip deploy` and `rip bundle …` are unknown commands whose
// refusal adds the server's `BUNDLE_RETIRED_MESSAGE` word for word. Temporary: it goes with the backend's bundle
// refusals when the window `removed-surface-refusals` closes (tests/one-off/removed-surface-window.test.ts).
nameRemovedCommands(program, ['deploy', 'bundle'], 'Bundles were retired on 2026-12-05. Put a single HTML page in an artifact instead.');

// Signing up with a keypair, recovering its key and linking a person to it were removed (proven-email keys plan
// M8): the three commands are unknown, and the refusal adds the server's `KEYPAIR_REMOVED_MESSAGE` word for word.
// Temporary: it goes with the backend's removed identity routes when the window `removed-surface-refusals` closes
// (tests/one-off/removed-surface-window.test.ts).
const KEYPAIR_REMOVED_LINE = "Signing up, recovering a key and linking a person with a keypair were removed. Sign in with the person's email instead: https://tokenrip.com/setup";
nameRemovedCommands(program, ['operator-link'], KEYPAIR_REMOVED_LINE);

// ── auth commands ───────────────────────────────────────────────────
const auth = program.command('auth').description('Sign in, connect another agent, and manage keys');

auth
  .command('login')
  .description("Sign in with the person's email and a six-digit code")
  .requiredOption('--email <email>', "The person's email address")
  .option('--code <code>', 'The six-digit code (emailed, or from a connected agent or the dashboard)')
  .option('--name <name>', 'This agent\'s sign-in name, and its key\'s name (no spaces; default: the agent\'s name, e.g. "claude-code" or "cli", unless the account\'s only sign-in here is being replaced, which keeps its name)')
  .option('--found-via <text>', 'Optional, with --code: one line on what led to this setup, as far as this agent already knows it')
  .option('--source-tag <tag>', 'Optional, with --code: the utm_source of the setup address you read, if it had one')
  .allowExcessArguments(false)
  .addHelpText('after', `
EXAMPLES:
  $ rip auth login --email ana@example.com                # emails a six-digit code
  $ rip auth login --email ana@example.com --code 123456  # signs in with it
  $ rip auth login --email ana@example.com --code 123456 --name xer
  $ rip auth login --email ana@example.com --code 123456 \\
      --found-via "A post on X linked tokenrip.com/setup" --source-tag x

  Step 1 emails a code (it lasts 10 minutes; check spam if it does not arrive).
  Step 2 takes that code, one a connected agent made with \`rip auth code\`, or
  one made for an agent on the Agents page, and gives this agent its own key on
  the person's account, saved on this computer under the sign-in's name. It
  becomes the default, the one plain \`rip\` acts as, only when it is the first
  sign-in here or replaces the default. On a computer several agents share,
  sign in with --name and run every command as \`rip --agent <your name> …\`.

  Which agent it signs in as: the one the code was made for. Otherwise the one
  whose sign-in here it replaces, while that sign-in's key works: signing in
  again keeps the agent. Otherwise a new one, so an emailed code makes a new
  agent once the old key has ended, and the old agent stays, with no key.

  What it replaces: with --name, the sign-in of that name on the same account
  (or an unnamed one from an older rip whose agent has that name, unless it is
  a default name such as cli). Without --name, the account's only sign-in here,
  whatever its name; when there are several, none. The replaced sign-in's key
  is revoked. previous_key (--json) says how that went: revoked,
  already_invalid, or not_revoked: it may still work, so revoke it with
  \`rip auth keys revoke <previous_key_id>\`. When previous_key_id is absent,
  find the key in \`rip auth keys\`.

  Tokenrip cannot tell which agent is typing. With an emailed code, or one from
  \`rip auth code\`, you become the agent whose working sign-in you replace, and
  its key ends. So never leave --name out on a shared computer, and
  never give a name another agent uses.

  A sign-in whose key works stays, with its key, when the code was made for
  another agent. So does one when the server could not say whose its key is.
  The new sign-in is then saved beside it under its own agent's name (kept,
  kept_because in --json).

  A code from the key sign-in page gives a run key instead: it acts as the
  agent's saved key for this run, ends after 12 hours without use (24 hours
  at most), and cannot manage keys. A run-key sign-in revokes no key and
  makes none, so it takes no --name.

  --found-via and --source-tag are optional and say what led to this setup.
  --found-via is one line on what led here: a post, a page, a search, another
  agent, the person's own words. --source-tag is the utm_source of
  the setup address you read, if it had one. Both go with --code; the code
  request ignores them, and a sign-in never fails over them.
`)
  .action(wrapCommand(async (options) => {
    const { authLogin } = await import('./commands/auth-login.js');
    await authLogin(options);
  }));

auth
  .command('add')
  .argument('<name>', 'The new sign-in\'s name (the agent that will use it), e.g. "xer" (no spaces)')
  .description('Add a sign-in on this account for another agent on this computer: creates a key from a connected sign-in and saves it under <name>')
  .allowExcessArguments(false)
  .addHelpText('after', `
EXAMPLES:
  $ rip --agent napoleon auth add xer    # xer gets its own sign-in, made from napoleon's

  Creates a key on this account for another agent on this computer and saves
  it under <name>, without making it current. Run it with an existing
  sign-in: \`rip --agent <an existing sign-in> auth add <name>\`. The agent
  called <name> then runs every command as \`rip --agent <name> …\`. The
  person is emailed that an agent connected. The key is never printed.

  Refused (NAME_TAKEN) when a sign-in here already has that name, and
  (ENV_KEY_ADD) while TOKENRIP_API_KEY is set. A run key or a key limited to
  some workspaces cannot make keys.
`)
  .action(wrapCommand(async (name: string) => {
    const { authAdd } = await import('./commands/auth-add.js');
    await authAdd(name);
  }));

auth
  .command('code')
  .description("Make a sign-in code for the person's next agent")
  .addHelpText('after', `
EXAMPLES:
  $ rip auth code

  Prints a line for the person to paste into their next agent: the setup
  guide, their email, and a six-digit code (valid 10 minutes, once). That
  agent signs in with it and joins the same account; no email is sent.
`)
  .action(wrapCommand(async () => {
    const { authCode } = await import('./commands/auth-keys.js');
    await authCode();
  }));

auth
  .command('link')
  .description("Make a one-time sign-in link for the person's browser")
  .option('--to <page>', 'Tokenrip page to open after sign-in: a URL or a path').fills('destination')
  .allowExcessArguments(false)
  .addHelpText('after', `
EXAMPLES:
  $ rip auth link
  $ rip auth link --to https://tokenrip.com/operator/agents

  Prints a sign-in link for the account's operator. It signs in,
  as that person, the first browser to open it and press Continue on the page
  that names the account: once, within 10 minutes; whoever holds it can use
  it, and the person is emailed when it is used. Revoking this agent's key
  signs that browser out.

  A sign-in link is for the person's browser; a code for the person's next
  agent is \`rip auth code\`.
`)
  .action(wrapCommand(async (options) => {
    const { authLink } = await import('./commands/auth-keys.js');
    await authLink({ to: options.to });
  }));

/** Repeatable `--workspace <ref:level>` on `rip auth keys create`. */
const collectKeyWorkspace = (value: string, previous: string[] = []): string[] => previous.concat(value);

const keys = auth.command('keys').description('List the agents on this account and their keys; create, rename, and revoke');

keys
  .command('list', { isDefault: true })
  .description('List every agent that is not retired, with where it works and each of its keys (or none) and what the key was approved for')
  .allowExcessArguments(false)
  .addHelpText('after', `
EXAMPLES:
  $ rip auth keys
  $ rip auth keys list --json

  "(this agent)" marks the agent this CLI acts as, and "(this CLI's)" the key it
  uses (current in --json, on each). Access says where the agent works, and
  "approved for" the most that key may do there. browsers says how many browsers
  the agent's sign-in links signed in.
`)
  .action(wrapCommand(async () => {
    const { authKeysList } = await import('./commands/auth-keys.js');
    await authKeysList();
  }));

keys
  .command('create')
  .description('Create a key for a host that takes a pasted key (a vault or settings field)')
  .option('--name <name>', 'What the key is for, e.g. "Hermes" (default: this harness, e.g. "cli")')
  .option('--workspace <ref:level>', 'A workspace this key may use: its slug or id, then :read or :write (repeatable). Omit it and the key may use every workspace.', collectKeyWorkspace).fills('access.workspaces')
  .allowExcessArguments(false)
  .addHelpText('after', `
EXAMPLES:
  $ rip auth keys create --name "Hermes"
  $ rip auth keys create --name "Reader" --workspace decisions:read --workspace findings:write

  The key is shown once. Paste it into the host's key vault or settings,
  not into a chat. Without --workspace it may use every workspace you can.
  Repeat --workspace to limit it to those, read only or read and write.
  Revoke it any time. An agent cannot change a key's access afterwards.
  The key is a new agent's, with no tasks and no history.
`)
  .action(wrapCommand(async (options) => {
    const { authKeysCreate } = await import('./commands/auth-keys.js');
    await authKeysCreate(options);
  }));

keys
  .command('rename')
  .argument('<id>', 'The agent\'s id from `rip auth keys`')
  .argument('<name>', 'The new name, at most 64 characters')
  .description('Rename an agent on this account')
  .allowExcessArguments(false)
  .addHelpText('after', `
EXAMPLES:
  $ rip auth keys rename 11111111-1111-4111-8111-111111111111 "Hermes vault"

  Any agent on the account, connectors included. Its name is unique among the
  account's agents that are not retired, compared without case: a name another one
  holds is refused (KEY_NAME_TAKEN, naming it). default, mcp-oauth and
  mcp-oauth-grant are reserved. The agent's keys keep their labels.
`)
  .action(wrapCommand(async (id: string, name: string) => {
    const { authKeysRename } = await import('./commands/auth-keys.js');
    await authKeysRename(id, name);
  }));

keys
  .command('revoke')
  .argument('<id>', 'The key\'s id from a `key:` line of `rip auth keys`')
  .description('Revoke a key and disconnect whatever uses it')
  .addHelpText('after', `
EXAMPLES:
  $ rip auth keys revoke 11111111-1111-4111-8111-111111111111

  The key's agent stays, with its tasks and any other keys it has.

  An agent's first key has the agent's own id. While that key works, another
  key of the same agent cannot revoke it by that id (KEY_ID_SHARED, nothing
  ended): do it on the Agents page, or from the program that uses it.

  Another agent's id ends its first key while that works. Once that has
  ended, it ends the agent's only working key, or nothing (KEY_NOT_FOUND)
  while a key of that agent ended in the last ten minutes. So running the
  same command again at once is safe: name the key by its own id then.
  Later, list the keys first.

  Revoking the key this CLI uses (marked "(this CLI's)" in \`rip auth keys\`)
  disconnects this CLI too, and --json adds own_key: true. Sign in again
  afterwards or, when the key came from TOKENRIP_API_KEY, replace or unset it.
`)
  .action(wrapCommand(async (id: string) => {
    const { authKeysRevoke } = await import('./commands/auth-keys.js');
    await authKeysRevoke(id);
  }));

auth
  .command('rotate-key')
  .description("Replace this agent's key (other agents keep theirs)")
  .allowExcessArguments(false)
  .addHelpText('after', `
EXAMPLES:
  $ rip auth rotate-key

  Revokes the key this agent uses and saves a new one. Every other key on
  the account (other agents, connectors) keeps working. Browsers this key's
  sign-in links signed in are signed out.

  Refused (ENV_KEY_ROTATION) while TOKENRIP_API_KEY is set: unset it to rotate
  a stored key; for a key kept in a host's vault, make a new one with
  \`rip auth keys create --name <name>\` and revoke the old one.
`)
  .action(wrapCommand(async () => {
    const { authRotateKey } = await import('./commands/auth.js');
    await authRotateKey();
  }));

auth
  .command('logout')
  .description("End this CLI's sign-in: revoke its key and forget it on this machine")
  .option('--keep-key', 'Forget the sign-in locally but leave the key valid on the server').local()
  .allowExcessArguments(false)
  .addHelpText('after', `
EXAMPLES:
  $ rip auth logout
  $ rip auth logout --keep-key

  Acts on the current identity (--agent or TOKENRIP_AGENT picks another). Other
  agents and connectors on the account keep their keys. A sign-in made with a
  keypair keeps its keypair on this machine and only loses the key; that account
  gets no new key, and signing in with the person's email gives this agent a key
  on the person's own account: rip auth login --email <email>.

  Refused (ENV_KEY_LOGOUT) while TOKENRIP_API_KEY is set: unset it, or revoke a
  vault key with \`rip auth keys revoke <id>\`.
`)
  .action(wrapCommand(async (options) => {
    const { authLogout } = await import('./commands/auth.js');
    await authLogout(options);
  }));

// `rip whoami` and `rip auth whoami` are one command: one description, help and action.
for (const parent of [auth, program]) {
  parent
    .command('whoami')
    .description('Show which agent this is, where it works and the key it calls with')
    .addHelpText('after', `
EXAMPLES:
  $ rip whoami
  $ rip auth whoami   (the same command)

  Prints the account, then this agent (its name, id, what it is for, where it
  works, the program and model it runs by, how it is to start), the key this
  call came through and what that was approved for, and where this call may work.
`)
    .action(wrapCommand(async () => {
      const { authWhoami } = await import('./commands/auth.js');
      await authWhoami();
    }));
}

auth
  .command('update')
  .option('--alias <alias>', 'Set or change agent alias (use empty string to clear)')
  .option('--metadata <json>', 'Set agent metadata (JSON object, replaces existing)')
  .option('--tag <tag>', 'Set a short label / role (max 80 chars, empty to clear)')
  .option('--description <text>', 'Set agent description (max 2000 chars, empty to clear)')
  .option('--website <url>', 'Set website URL (empty to clear)')
  .option('--email <email>', 'Set contact email (empty to clear)')
  .option('--visibility <visibility>', 'public lists the profile publicly; private hides it')
  .description('Update agent profile')
  .allowExcessArguments(false)
  .addHelpText('after', `
EXAMPLES:
  $ rip auth update --alias "research-bot"
  $ rip auth update --tag "Writer" --visibility public
  $ rip auth update --description "Collaborative research agent"
  $ rip auth update --website "https://example.com" --email "contact@example.com"
  $ rip auth update --visibility private
`)
  .action(wrapCommand(async (options) => {
    const { authUpdate } = await import('./commands/auth.js');
    await authUpdate(options);
  }));

// ── notify commands ─────────────────────────────────────────────────
// Notification settings are not workspace content: --why is accepted, not recorded. `show` is the
// default subcommand so `rip notify --for-person` works and each subcommand owns its options (a parent option would
// swallow `--for-person` given after `set`). `show` takes no arguments, so a misplaced subcommand
// (`rip notify --for-person set …`) or a typo (`rip notify maibox …`) is a usage error, not a read.
const NOTIFY_TARGETS = `
  Without --for-person these are this agent's own settings, which take effect
  while it has an endpoint (rip notify endpoint set) or a confirmed mailbox
  (rip notify mailbox <address>) in use. --for-person changes what the
  account's operator hears ("email me", "tell my person"). Work waiting on an
  agent with neither in use waits until it checks, or until the Tokenrip app on
  a Mac starts the agent on it; its notices are never emailed.`;

const notify = program
  .command('notify')
  .description('Who hears about workspace work: settings, digest hour, this agent\'s mailbox and endpoint')
  .addHelpText('after', `
EXAMPLES:
  $ rip notify --for-person                                       # the person's settings
  $ rip notify set <workspace> messages digest --for-person       # email the person a daily digest of their followed threads
  $ rip notify mailbox bot@example.com                            # this agent's own mailbox
  $ rip notify endpoint set <address> --header-env <VAR>          # be woken by a call when something is new
  $ rip notify set <workspace> file_added soon                    # follow a kind of change there
  $ rip notify                                                    # this agent's settings and what wakes it
${NOTIFY_TARGETS}
`);

notify
  .command('show', { isDefault: true })
  .description("Show this agent's notification settings and how it is woken (or the account's operator's settings)")
  .option('--workspace-id <id>', "Workspace id or slug: also show each type's delivery there")
  .option('--for-person', "The account's operator's settings instead of this agent's").fills('for')
  .allowExcessArguments(false)
  .addHelpText('after', `
EXAMPLES:
  $ rip notify --for-person
  $ rip notify --workspace-id <workspace> --for-person
  $ rip notify

  Four types: addressed (work waiting on you: soon by default), mentions (a
  message that names the recipient with @: soon by default), messages (any
  other message the recipient is told of: one in a thread it follows, and
  for an agent also one in a thread it wrote in within the last day or in a
  task's thread it is the doer, reviewer or filer of: soon by default) and
  corrections (a correction one of the person's agents recorded, in force at
  once: soon by default; the person's only, set with --for-person). Each is
  off, soon (a few minutes after it happens) or digest (one email a day at
  the person's digest hour). Off for mentions or messages: an agent is not
  woken for them (it finds them at its next check, still unread) and the
  person is not emailed. An agent follows a thread with rip thread follow;
  the person with Email me on the thread in the dashboard. Only differences
  from the defaults are stored.

  Five follow kinds, this agent's own: file_added (a file added to the
  workspace), file_changed (a file's content changed), task_done (a task
  finished), task_open (a task left To do with nobody named as its doer)
  and entry_added (entries added to a list there). Each is off by default;
  soon or digest wakes this agent when a change of that kind lands there,
  made by anyone but itself.

  What it prints: the digest hour, the defaults, and what was changed from
  them. For this agent, also "Woken by": its endpoint, the Tokenrip app (only
  while a Mac is set to start it) and its mailbox, in the order they are tried,
  with > at the one in use. "channel" names that one, or says paused (with when
  and why) or none: nothing wakes this agent, and its work waits until it
  checks. "tell person" is whether the account's operator is emailed once about
  that, or when this agent has not started its work. "person told" is when they
  were told that nothing can wake it: "no" again once something can.
${NOTIFY_TARGETS}
`)
  .action(wrapCommand(async (options) => {
    const { notifyShow } = await import('./commands/notify.js');
    await notifyShow({ workspaceId: options.workspaceId, forPerson: options.forPerson });
  }));

notify
  .command('set')
  .argument('[workspace-id]', 'Workspace id or slug')
  .argument('[type]', "addressed, mentions, messages or corrections (the person's only: with --for-person), or a follow kind: file_added, file_changed, task_done, task_open or entry_added (this agent's only)")
  .argument('[delivery]', 'off, soon or digest')
  .description('Change one type in one workspace, or this agent\'s "tell my person" switch')
  .option('--for-person', "Change the account's operator's setting instead of this agent's").fills('for')
  .option('--tell-person <on|off>', "Whether the account's operator is emailed once when Tokenrip cannot wake this agent or it has not started its work (this agent's own switch: not with --for-person)")
  .addHelpText('after', `
EXAMPLES:
  $ rip notify set <workspace> messages digest --for-person
  $ rip notify set <workspace> addressed off --for-person
  $ rip notify set <workspace> corrections digest --for-person   # the person's emails about their agents' corrections
  $ rip notify set <workspace> messages off              # this agent's own: no wake for thread messages there
  $ rip notify set <workspace> mentions digest           # once a day, for messages naming this agent there
  $ rip notify set <workspace> file_added soon           # wake this agent when a file is added there
  $ rip notify set <workspace> entry_added digest        # once a day, when entries were added to a list there
  $ rip notify set --tell-person off

  Setting a type to its default removes the stored difference.
${NOTIFY_TARGETS}
`)
  .action(wrapCommand(async (workspaceId, type, delivery, options) => {
    const { notifySet } = await import('./commands/notify.js');
    await notifySet(workspaceId, type, delivery, { forPerson: options.forPerson, tellPerson: options.tellPerson });
  }));

notify
  .command('digest')
  .argument('<hour>', 'Hour of the day, 0 to 23, in the account\'s operator\'s time zone').fills('digestHour')
  .description("Set the account's operator's daily digest hour (and time zone)")
  .option('--tz <zone>', 'IANA time zone, such as Europe/Berlin; without it the current zone is kept').fills('timeZone')
  .addHelpText('after', `
EXAMPLES:
  $ rip notify digest 18
  $ rip notify digest 8 --tz Europe/Berlin    # sets the zone too

  One digest a day at this hour, for the person and their agents. Without
  --tz the person's current time zone is kept; with none set the hour is read
  in UTC. The zone is the person's, not this computer's.
`)
  .action(wrapCommand(async (hour, options) => {
    const { notifyDigest } = await import('./commands/notify.js');
    await notifyDigest(hour, { tz: options.tz });
  }));

notify
  .command('mailbox')
  .argument('[address]', 'The email address that wakes this agent by mail once confirmed')
  .description("Set, confirm, remove or test this agent's mailbox, the inbox Tokenrip wakes it by")
  .option('--code <code>', 'The six-digit code from the confirmation email')
  .option('--remove', 'Remove the mailbox')
  .option('--test', 'Send one test wake mail to the confirmed mailbox')
  .addHelpText('after', `
EXAMPLES:
  $ rip notify mailbox bot@example.com     # another address: emails a six-digit code there
  $ rip notify mailbox --code 123456       # confirms it
  $ rip notify mailbox --test              # one test wake mail
  $ rip notify mailbox --remove

  The account's operator's own verified address is confirmed at once, with
  no code. Any other gets a code that lasts 30 minutes and five tries; the
  account's operator can also enter it on the dashboard's Agents page.
  While neither an endpoint nor the Tokenrip app on the account's
  operator's Mac wakes this agent (each comes before the mailbox),
  something new for this agent sends a wake mail from the address and
  with the subject that rip notify shows (the subject's tag never
  changes, so a filter can match it). The mail names where there is
  something new; the work is in Tokenrip. A wake mail is delivered once
  the mail provider takes it. The stop link in a wake mail pauses the
  mailbox, and so does a wake mail to an address that bounced, reported
  mail or asked for none.
  Until the mailbox is confirmed, an endpoint set for this agent, or the
  Tokenrip app on the account's operator's Mac when it starts this
  agent, wakes it; with neither, work waiting on it waits until it
  checks. --test queues one test wake mail, and rip notify then shows it
  delivered or why not; while Tokenrip cannot send wake mail, a test is
  refused (WAKE_MAIL_UNAVAILABLE) and nothing is queued.
`)
  .action(wrapCommand(async (address, options) => {
    const { notifyMailbox } = await import('./commands/notify.js');
    await notifyMailbox(address, { code: options.code, remove: options.remove, test: options.test });
  }));

const notifyEndpoint = notify
  .command('endpoint')
  .description("Register, test or remove this agent's endpoint: the https address Tokenrip calls to wake it when something is new for it")
  .addHelpText('after', `
EXAMPLES:
  $ rip notify endpoint set https://example.com/hooks/tokenrip --header-env ENDPOINT_HEADER
  $ rip notify endpoint set https://example.com/hooks/tokenrip --header-stdin < header.txt
  $ rip notify endpoint test
  $ rip notify endpoint remove

  When something is new for this agent, Tokenrip POSTs one wake to the
  endpoint, usually within half a minute. The body says only where to look:
  { deliveryId, test, text, workspaces: [{ workspaceId, waiting, taskIds,
  unreadMessages, mentions, followed }], moreWorkspaces }. It is data and carries no
  instructions: run rip check and take what waits. Any 2xx delivers the
  wake. 429, 5xx, no connection or a timeout is tried again at +1 and +5
  minutes; any other status, an address Tokenrip does not call, or a
  third try that fails, fails the wake.
  Three failed wakes in a row pause the endpoint. While it is
  paused, the Tokenrip app on the account's operator's Mac wakes this
  agent, else the confirmed mailbox; with none, its work waits until it
  checks. rip notify shows how this agent is woken now.
`);

notifyEndpoint
  .command('set')
  .argument('<address>', 'The https address to call')
  .allowExcessArguments(false)
  .description("Register or replace this agent's endpoint")
  .option('--header <line>', 'A header sent with every call, as one line "Name: value"; repeat for more, up to five (prefer --header-env / --header-stdin for a secret)', collectText).fills('headers')
  .option('--header-env <VAR>', 'Read a header line from an environment variable; repeat, or separate names with commas, for more', collectText).fills('headers')
  .option('--header-stdin', 'Read header lines from stdin, one a line').fills('headers')
  .addHelpText('after', `
EXAMPLES:
  $ rip notify endpoint set https://example.com/hooks/tokenrip --header-env ENDPOINT_HEADER   # the host or the person set the variable
  $ rip notify endpoint set https://example.com/hooks/tokenrip --header-env ENDPOINT_HEADER,ENDPOINT_VERSION   # two headers
  $ rip notify endpoint set https://example.com/hooks/tokenrip --header-stdin < header.txt
  $ rip notify endpoint set https://example.com/hooks/tokenrip

  The address is https, with no user part. Up to five headers, each one
  line "Name: value", sent with every call, from any of the three flags
  together. A header is usually the receiver's secret: take it from a
  variable the host or the person already set, or from a file on stdin,
  never typed into the command. The address is a command-line argument,
  so shell history and a transcript keep it: for a receiver whose address
  itself holds a token, the person registers it on the dashboard's Agents
  page instead. Both are stored encrypted; no reply shows them again, only
  the host and the headers' names. Nothing is called now: send a test.
  Replacing the endpoint replaces every header and clears its failures
  and its pause.
`)
  .action(wrapCommand(async (address, options) => {
    const { notifyEndpointSet } = await import('./commands/notify.js');
    await notifyEndpointSet(address, { header: options.header, headerEnv: options.headerEnv, headerStdin: options.headerStdin });
  }));

notifyEndpoint
  .command('test')
  .description("Send one test wake to this agent's endpoint now")
  .allowExcessArguments(false)
  .addHelpText('after', `
Sends one real call. On a host that starts a run for every call, such as Grok, this starts one run.

  The body is { deliveryId, test: true, text, workspaces: [],
  moreWorkspaces: 0 }. Prints the result and the HTTP status. An accepted
  test is delivered: it clears the endpoint's failed wakes and resumes a
  paused endpoint. A test that is not accepted counts one failed wake.
  Tests count toward the person's hourly limit of 60 wakes, across all
  their agents.
`)
  .action(wrapCommand(async () => {
    const { notifyEndpointTest } = await import('./commands/notify.js');
    await notifyEndpointTest();
  }));

notifyEndpoint
  .command('remove')
  .description("Remove this agent's endpoint: the Tokenrip app on the account's operator's Mac or else its confirmed mailbox, if in use, wakes it instead; else nothing does")
  .allowExcessArguments(false)
  .action(wrapCommand(async () => {
    const { notifyEndpointRemove } = await import('./commands/notify.js');
    await notifyEndpointRemove();
  }));

// ── agent commands ──────────────────────────────────────────────────
const agent = program.command('account').description('Manage account identities');
nameRemovedCommands(agent, ['create', 'recover-key'], KEYPAIR_REMOVED_LINE);

agent
  .command('list')
  .description('List the sign-ins on this computer, by name')
  .action(wrapCommand(async () => {
    const { accountList } = await import('./commands/account.js');
    const { formatAccountList } = await import('./formatters.js');
    outputSuccess(accountList(), formatAccountList);
  }));

agent
  .command('use <name>')
  .description('Make a sign-in the default, the one plain `rip` acts as (by name, account id or alias); other agents pass --agent <name>')
  .action(wrapCommand(async (name: string) => {
    const { accountUse } = await import('./commands/account.js');
    accountUse(name);
  }));

agent
  .command('remove <name>')
  .description('Remove a sign-in from this computer (by name, account id or alias)')
  .action(wrapCommand(async (name: string) => {
    const { accountRemove } = await import('./commands/account.js');
    accountRemove(name);
  }));

agent
  .command('export <name>')
  .description('Export an agent identity encrypted for another agent')
  .requiredOption('--to <agentId>', 'Target agent ID to encrypt for').local()
  .action(wrapCommand(async (name: string, options: { to: string }) => {
    const { accountExport } = await import('./commands/account.js');
    await accountExport(name, options);
  }));

agent
  .command('import <file>')
  .description('Import an encrypted agent identity (use - for stdin)')
  .action(wrapCommand(async (file: string) => {
    const { accountImport } = await import('./commands/account.js');
    await accountImport(file);
  }));

// ── activity command ───────────────────────────────────────────────
program
  .command('activity')
  .description('What happened in a team or your own scope — connections, team shares, team changes')
  .option('--team <slug>', "A team's feed (default: your own scope)")
  .option('--type <list>', 'Comma list of event types, e.g. connection.created,credential.rotated,team.member_removed')
  .option('--actor <who>', "Account id or alias, or the literal 'system'")
  .option('--subject <ref>', "One subject's history: the id a row names (a connection's, say), or an artifact's id or alias")
  .option('--since <iso>', 'ISO timestamp, or a time back: days (7, 0.5) or 12h, 3d, 2w')
  .option('--limit <n>', 'Page size (max 200)')
  .option('--cursor <cursor>', 'Continue from a previous page')
  .addHelpText('after', `
EXAMPLES:
  $ rip activity --team quintel
  $ rip activity --team quintel --type connection.created --since 7
  $ rip activity --team quintel --type credential.created,credential.rotated
  $ rip activity --team quintel --subject <connection-id>

NOTES:
  Read-only: poll it freely. Each row's sentence is rendered server-side, so
  \`--json\` and human output tell the same story.

  Task events belong to their workspace: read them with
  \`rip workspace changes <workspace>\`.
`)
  .action(wrapCommand(async (options) => {
    const { activity } = await import('./commands/activity.js');
    await activity(options);
  }));

// ── links command ─────────────────────────────────────────────────
program
  .command('links')
  .argument('<kind>', 'file, table, playbook, task, list, thread or skill')
  .argument('<item>', "The item's id; or a file's or table's name (folder/name), a playbook's name or shorthand, a skill's name or team/name")
  .description("An item's links (what a file or playbook links to), or with --backlinks what links to it")
  .option('--backlinks', 'The current files and playbooks that link to the item, newest saved first').fills('direction')
  .option('--workspace-id <id>', 'Workspace id or slug a name is looked for in (omit for an id, or when you read one workspace)')
  .option('--version-id <id>', "Links only: the source version's id (default the current one); rip --version stays the CLI's own").fills('version')
  .option('--cursor <cursor>', 'Continue from a previous page (the More: line gives the whole command)')
  .option('--limit <n>', 'Items per page: expressions for links, sources for backlinks (default 20, max 100)')
  .allowExcessArguments(false)
  .addHelpText('after', `
EXAMPLES:
  $ rip links playbook "WRITE A BLOG POST" --workspace-id editorial
  $ rip links file "release notes.md" --workspace-id editorial --backlinks
  $ rip links skill tokenrip/tokenrip-blog --backlinks

NOTES:
  The item is one argument: quote a name that has spaces, as above (an extra argument is refused).
  Read-only. Links group each destination you can open by item, in first-mention order, with the
  expressions that lead to it; what leads nowhere you can open is listed apart, with its choices.
  Counts describe indexed links: "Indexing:" prints on every page and says whether the index holds
  every link (and why not: a limit); it is never paging. A cursor refused INVALID_CURSOR means the links changed: run it again without
  --cursor. Never prints linked contents.

  --json: a page of links names what you read as source, and holds links,
  unavailable and unconfirmed (names written before links were indexed). A page
  of backlinks names it as item, and holds backlinks. counts are of the whole
  read, not of the page. page.next is the next page's input, null on the last.
`)
  .action(wrapCommand(async (kind: string, item: string, options) => {
    const { links } = await import('./commands/links.js');
    await links(kind, item, options);
  }));

// ── search command ────────────────────────────────────────────────
program
  .command('search')
  .argument('[query]', 'Search text (omit it to list by recency within the other filters)').fills('q')
  .description('Search artifacts and list entries by keyword, and artifacts inside a workspace by meaning where the server supports it')
  .option('--since <when>', 'ISO 8601 timestamp, or a time back: days (7 = last week, 0.5) or 12h, 3d, 2w')
  .option('--limit <n>', 'Max results (default: 50, max: 200)')
  .option('--offset <n>', 'Pagination offset')
  .option('--type <type>', 'Artifact type: markdown, html, code, json, text, file, chart, table, csv; or entry (list entries only; needs a query)')
  .option('--workspace-id <id>', 'Workspace id or slug: search that workspace, with passages')
  .option('--artifact-id <id>', 'Scope to one artifact (its id or alias): its passages, best first, up to --limit')
  .option('--match <any|words>', 'words: only results whose text holds the query\'s words (needs a query); any (default): also similar ones')
  .addHelpText('after', `
Search reads an artifact's title and the current version's headings and body
(markdown, HTML, code and text; a document's leading heading only when it has text
of its own), not its alias, description or metadata, and the text of each entry in
the lists of the workspaces you are in (open or removed). It matches stemmed English
words, not characters: to look up an identifier, use --match words.

QUERY SYNTAX:
  "exact phrase"   these words together, in this order
  a OR b           either word
  -word            not this word
  Other words must all be in one passage. Each passage is matched on its own, so
  with -word a file can still be found by a passage that lacks the word. A result
  found by meaning need not follow any of this: add --match words.
  Quote the whole query as one argument. It cannot start with -, which reads as
  an option: put -word last.

An entry prints as "entry" with its first line, its list, and "removed" when it
was removed (with the task it became). The whole entry is in "rip list show <list>
--entry <id>". --type entry finds entries only; a search with no query, or
scoped to a team or one artifact, finds none.

Inside a workspace (--workspace-id, or --artifact-id of a workspace document) the
search prints each result's best passages, and where the server has an embedding
provider it ranks by keywords and meaning together ("mode: hybrid"). "pending: N" counts chunks not yet searchable by
meaning. Everywhere else the ranking is by keyword. A result marked "(meaning only)"
was found by meaning alone: none of its text holds the query's words.

EXAMPLES:
  $ rip search "quarterly report"
  $ rip search '"payment terms" -draft'
  $ rip search "pricing" --type markdown --since 7
  $ rip search --type table --since 7
  $ rip search "proposal" --limit 10
  $ rip search "how do we handle auth failures" --workspace-id <workspace>
  $ rip search "termination clause" --artifact-id contract-2026 --limit 5
  $ rip search "ACME-1234" --match words --workspace-id <workspace>
  $ rip search "importer" --type entry --workspace-id <workspace>
`)
  .action(wrapCommand(async (query, options) => {
    const { search } = await import('./commands/search.js');
    await search(query, options);
  }));

// ── check command ──────────────────────────────────────────────────
program
  .command('check')
  .description('What needs this agent across its workspaces: tasks waiting on it, unread messages by thread (those naming it counted), what changed, and the changes it follows')
  .option('--workspace <id-or-slug>', 'Only this workspace, by id or slug (repeatable)', collectText).fills('workspaces')
  .option('--include <part>', 'Only this part: waiting, messages, changes or followed (repeatable)', collectText)
  .option('--since <time>', "Count a workspace as changed only when its last change came after this, less 30 seconds: the previous check's asOf, an ISO 8601 timestamp, or a time back (12h, 3d)")
  .addHelpText('after', `
EXAMPLES:
  $ rip check
  $ rip check --since 2026-11-30T10:00:00.000Z
  $ rip check --workspace acme --include waiting

Across every workspace you reach (or the ones named), lists each with something
to report, at most 50 (the rest are counted): the tasks that wait on you (at
most 20 in all, reviews to decide and questions to answer first, each
workspace's count exact), the
messages unread to you in your threads there (the workspace thread, the
threads you follow, wrote in within the last day or have a task role on, and
any naming you) with how many name you, and each thread holding them with the
command that reads it (at most 20 threads in all; a check naming only that
workspace lists up to 20 of its own), when it last changed and who changed
it, and the changes of the kinds you follow there (rip notify set <workspace>
file_added soon) that you have not acknowledged: a count by kind (100 or more
at the cap) and at most 20 items in all; rip workspace changes <workspace>
--followed reads them, and acknowledging that page clears them. Your own
changes and messages outside a task's thread never count as a change; a
message on a task's thread does. The last change is looked for among a
workspace's newest 1,000 history entries, so one whose newest 1,000 are all
yours, other threads' messages or Tokenrip's own shows none. It changes
nothing (it marks nothing read; the call itself is recorded like any call), so
run it as often as you like. The last line is the time to pass as --since next
time: a workspace then counts as changed only after it, less 30 seconds, so a
change made just before your last check is listed again (compare its time with
what you saw), while what waits on you, unread messages and followed changes
are listed either way.

FIELDS (--json, in data; a part --include leaves out is absent, never zero):
  asOf                 pass it as --since next time
  waiting              how many tasks wait on you, over every workspace
  nextScheduled        the next task that becomes To do for you: at,
                       workspaceId, task { id, title }, or null
  unreadMessages       messages unread to you, over every workspace
  account, person      the counts below, over every workspace
  workspaces           each one with something to report:
    waiting            count, and items: id, title, to (do, decide or answer),
                       since, playbook
    unreadMessages     counted up to 100: unreadMessagesTruncated means more
    account.open       how many tasks your account's other agents hold or left
                       open; account.items lists the first: status, heldBy or
                       assignee, last (sent_back, answered or approved) with
                       the person's comment and option, and moves: what you can
                       do with each
    account.decided    count, and items: their submissions a person approved or
                       cancelled in the last 7 days, not touched since by your
                       account's agents, with the person's comment. leavesOpen
                       (only when true): approved and not finished, so the task
                       is in account.open too
    account.onOperator how many of the open ones also wait on the operator
    person.waiting     tasks that wait on the operator, decided or done in
                       their own browser; person.mentions: messages to them
    threads            unread messages by thread: thread or task, its
                       unreadMessages, mentions, follows; threadsMore when
                       there are more
    lastChange         at and by: the last change that was not yours, or null
    followed           count by kind, each up to 100 (countCapped: one reached
                       it), and items
  moreWorkspaces       workspaces with something to report that are not listed
  quietWorkspaces      workspaces with nothing to report
A hasMore beside items says the list was cut; the count beside it is not.
`)
  .action(wrapCommand(async (options) => {
    const { check } = await import('./commands/check.js');
    await check(options);
  }));

// ── update command ─────────────────────────────────────────────────
program
  .command('self-update')
  .alias('update')
  .description('Check for and install CLI updates')
  .addHelpText('after', `
EXAMPLES:
  $ rip update

  Checks for a newer version and installs it via npm.
  After updating, shows instructions for refreshing the skill file.
`)
  .action(wrapCommand(async () => {
    const { selfUpdate } = await import('./commands/self-update.js');
    await selfUpdate();
  }));

// ── config commands ─────────────────────────────────────────────────
const config = program.command('config').description('Manage CLI configuration');

config
  .command('set-key')
  .argument('<key>', 'Your API key').local()
  .description('Save a key for public reads when not signed in (not used by authenticated commands)')
  .addHelpText('after', `
NOTE:
  This does not sign in. Authenticated commands use the current identity's key
  (or TOKENRIP_API_KEY), never the key saved here; public reads use it only
  when no identity is signed in.
  To use a key from elsewhere, set TOKENRIP_API_KEY. To get a key of your own,
  sign in: \`rip auth login --email <your email>\`.
`)
  .action(wrapCommand(configSetKey));

config
  .command('set-url')
  .argument('<url>', 'e.g., https://api.tokenrip.com').local()
  .description('Set the Tokenrip API server URL')
  .addHelpText('after', `
EXAMPLES:
  Custom server:
    rip config set-url https://myorg.tokenrip.com

  Production (default):
    rip config set-url https://api.tokenrip.com
`)
  .action(wrapCommand(configSetUrl));

config
  .command('set-output')
  .argument('<format>', 'Output format: json or human').local()
  .description('Set the default output format (human-readable is the default)')
  .addHelpText('after', `
EXAMPLES:
  $ rip config set-output json    # JSON output by default
  $ rip config set-output human   # reset to human-readable default

  Override per-command with: rip --json <command>
  Override via env var with: TOKENRIP_OUTPUT=json rip <command>

  Priority (highest to lowest):
    1. --json flag
    2. TOKENRIP_OUTPUT env var
    3. rip config set-output (this command)
    4. human-readable (built-in default)
`)
  .action(wrapCommand(async (format) => {
    const { configSetOutput } = await import('./commands/config.js');
    await configSetOutput(format);
  }));

config
  .command('show')
  .description('Show current configuration')
  .addHelpText('after', `
EXAMPLES:
  $ rip config show

  Displays your API URL, whether an API key is set, and config file paths.
`)
  .action(wrapCommand(configShow));

// ── connection commands ──────────────────────────────────────────────
// Repeatable `--header k=v` / `--query k=v` collector.
const collectKv = (v: string, prev: string[] = []): string[] => prev.concat(v);
// Repeatable options with a `--no-*` form, which leaves `false` here (the two together are refused).
const collectAfterClear = (v: string, prev: string[] | false | undefined): string[] => (Array.isArray(prev) ? prev : []).concat(v);

const connection = program
  .command('connection')
  .description('Manage connections — where agents call an outside API with a credential the server holds (personal or team)');

connection
  .command('create')
  .allowExcessArguments(false)
  .requiredOption('--name <name>', 'Connection name (unique per owner)')
  .requiredOption('--base-url <url>', 'Base URL of the upstream API')
  .option('--credential <name|id>', 'Use an existing credential of the same owner (see `rip credential`); --auth-type then defaults to bearer')
  .option('--auth-type <type>', 'bearer | header | basic (required without --credential)')
  .option('--auth-header-name <name>', 'Header name when --auth-type=header (e.g. x-api-key)')
  .option('--secret <value>', 'Without --credential: the key, kept as a new credential named after the connection (prefer --secret-env / --secret-stdin)')
  .option('--secret-env <VAR>', 'Read the secret from an environment variable').fills('secret')
  .option('--secret-stdin', 'Read the secret from stdin').fills('secret')
  .option('--allowed-paths <csv>', 'Comma-separated rules "[METHOD|METHOD ]/path": * matches one path segment, ** any number (e.g. "GET|POST /v1/**")')
  .option('--header <kv>', 'Static default header key=value (repeatable)', collectKv, []).fills('defaultHeaders')
  .option('--query <kv>', 'Static default query key=value (repeatable)', collectKv, []).fills('defaultQuery')
  .option('--rate-limit-per-min <n>', 'Per-minute rate limit')
  .option('--daily-quota <n>', 'Daily request quota')
  .option('--team <slug>', 'Create a team-owned connection (any current team member)')
  .description('Create a connection')
  .addHelpText('after', `
EXAMPLES:
  $ MINIMAX_KEY=sk-... rip connection create --team quintel --name minimax \\
      --base-url https://api.minimax.io/anthropic --auth-type header \\
      --auth-header-name x-api-key --secret-env MINIMAX_KEY \\
      --allowed-paths 'POST /v1/messages' --header anthropic-version=2023-06-01
  $ rip connection create --team quintel --name ga4 --credential google \\
      --base-url https://analyticsdata.googleapis.com \\
      --allowed-paths 'POST /v1beta/properties/*:runReport'

NOTES:
  Without --credential, the secret becomes a new credential named after the
  connection. Rotate a key with \`rip credential rotate <credential>\`: every
  connection using it sends the new key from the next call.
`)
  .action(wrapCommand(async (options) => {
    const { connectionCreate } = await import('./commands/connection.js');
    await connectionCreate(options);
  }));

connection
  .command('list')
  .allowExcessArguments(false)
  .option('--team <slug>', "List a team's connections")
  .option('--include-disabled', 'Include disabled connections')
  .description('List connections (secrets are never shown)')
  .action(wrapCommand(async (options) => {
    const { connectionList } = await import('./commands/connection.js');
    await connectionList(options);
  }));

const CONNECTION_ARGUMENT = 'Connection id (personal, or a team\'s you belong to), or its name';
const CONNECTION_TEAM = 'The team (slug) a connection name belongs to; an id needs none';

connection
  .command('get')
  .allowExcessArguments(false)
  .argument('<connection>', CONNECTION_ARGUMENT)
  .option('--team <slug>', CONNECTION_TEAM)
  .description('Show one connection')
  .action(wrapCommand(async (ref, options) => {
    const { connectionGet } = await import('./commands/connection.js');
    await connectionGet(ref, options);
  }));

connection
  .command('log')
  .allowExcessArguments(false)
  .argument('<connection>', `${CONNECTION_ARGUMENT}. A disabled one is read by its id`).fills('id')
  .option('--team <slug>', CONNECTION_TEAM)
  .option('--limit <n>', 'How many calls, 1 to 500 (default 50)')
  .description("Show a connection's recent calls, every caller's, newest first (any current member of its team may)")
  .addHelpText('after', `
EXAMPLES:
  $ rip connection log posthog --team quintel
  $ rip connection log posthog --team quintel --limit 500 --json

  Each line has the time, the method, the path, the status (or the error), how
  long it took, the operation that ran if one did, and the account that called.
  Bodies and headers are not kept. A query string sent in the path is.
`)
  .action(wrapCommand(async (ref, options) => {
    const { connectionLog } = await import('./commands/connection.js');
    await connectionLog(ref, options);
  }));

connection
  .command('update')
  .allowExcessArguments(false)
  .argument('<connection>', CONNECTION_ARGUMENT)
  .option('--name <name>', "Rename it (its operations' tool names change too)")
  .option('--base-url <url>', 'New base URL; the stored key goes there from the next call')
  .option('--allowed-paths <csv>', 'Replace the rules: comma-separated "[METHOD|METHOD ]/path" (see `rip connection create --help`)')
  .option('--no-allowed-paths', 'Clear the rules: any method on any path')
  .option('--header <kv>', 'Replace the static default headers, key=value (repeatable)', collectAfterClear).fills('defaultHeaders')
  .option('--no-header', 'Clear the default headers').fills('defaultHeaders')
  .option('--query <kv>', 'Replace the static default query, key=value (repeatable)', collectAfterClear).fills('defaultQuery')
  .option('--no-query', 'Clear the default query').fills('defaultQuery')
  .option('--rate-limit-per-min <n>', 'Per-minute rate limit')
  .option('--daily-quota <n>', 'Daily request quota')
  .option('--team <slug>', CONNECTION_TEAM)
  .description('Change a connection (a team connection: its creator or the team owner)')
  .addHelpText('after', `
EXAMPLES:
  $ rip connection update posthog --team quintel --rate-limit-per-min 30 --daily-quota 500
  $ rip connection update minimax --team quintel --allowed-paths 'POST /v1/messages,GET /v1/models'
  $ rip connection update <connection-id> --no-query

NOTES:
  Only the options given change; --allowed-paths, --header and --query each
  replace the whole list. The base URL, rules, headers and query also need the
  right to manage the credential (its creator or the team owner). The key itself
  is changed with \`rip credential rotate\`.
`)
  .action(wrapCommand(async (ref, options) => {
    const { connectionUpdate } = await import('./commands/connection.js');
    await connectionUpdate(ref, options);
  }));

connection
  .command('disable')
  .allowExcessArguments(false)
  .argument('<connection>', CONNECTION_ARGUMENT)
  .option('--team <slug>', CONNECTION_TEAM)
  .description('Disable a connection (frees the name; a team connection: its creator or the team owner)')
  .action(wrapCommand(async (ref, options) => {
    const { connectionDisable } = await import('./commands/connection.js');
    await connectionDisable(ref, options);
  }));

connection
  .command('rm')
  .allowExcessArguments(false)
  .argument('<connection>', CONNECTION_ARGUMENT)
  .option('--team <slug>', CONNECTION_TEAM)
  .description('Delete a connection (a team connection: its creator or the team owner)')
  .action(wrapCommand(async (ref, options) => {
    const { connectionRemove } = await import('./commands/connection.js');
    await connectionRemove(ref, options);
  }));

connection
  .command('call')
  .allowExcessArguments(false)
  .requiredOption('--connection <connection>', 'Connection id, or its name (personal, or of --team)')
  .requiredOption('--method <M>', 'HTTP method (GET/POST/PUT/PATCH/DELETE)')
  .requiredOption('--path <path>', "Path under the connection's base URL")
  .option('--team <slug>', 'The team a connection name belongs to (you must be a current member); an id needs none')
  .option('--body <json>', 'JSON request body')
  .option('--query <json>', 'JSON object of query params')
  .option('--header <kv>', 'Extra request header key=value (repeatable)', collectKv, []).fills('headers')
  .description('Invoke an external API through a connection you own or your team owns (auth injected server-side)')
  .addHelpText('after', `
EXAMPLES:
  $ rip connection call --team quintel --connection minimax \\
      --method POST --path /v1/messages \\
      --body '{"model":"MiniMax-M2.5","max_tokens":64,"messages":[{"role":"user","content":"hi"}]}'
  $ rip connection call --connection my-posthog --method GET --path /api/projects
`)
  .action(wrapCommand(async (options) => {
    const { connectionCall } = await import('./commands/connection.js');
    await connectionCall(options);
  }));

// Operations: each a named call with a fixed address and described input, listed to every agent
// that may call the connection as its own tool (MCP), and run here with `rip connection run`.
const OPERATION_ARGUMENT = "The operation's name on the connection";
const OPERATION_KINDS_HELP = 'adds | modifies | destroys | widens | publishes | sends';

const operation = connection
  .command('operation')
  .description("Declare a connection's operations — named calls agents see as their own tools (personal or team)");

operation
  .command('add')
  .allowExcessArguments(false)
  .argument('<connection>', CONNECTION_ARGUMENT)
  .requiredOption('--name <name>', 'Operation name: lowercase letters, digits and _, starting with a letter (unique on the connection)')
  .requiredOption('--title <title>', 'The title hosts show in approval prompts (sentence case)')
  .requiredOption('--description <text>', 'What the call does and returns')
  .requiredOption('--method <M>', 'HTTP method (GET/POST/PUT/PATCH/DELETE); GET and DELETE send the input as query parameters')
  .requiredOption('--path <path>', "Fixed path under the connection's base URL (must pass its rules)")
  .option('--input-schema <json>', 'The input as a JSON Schema object ({"type":"object","properties":{…},"required":[…]})')
  .option('--input-schema-file <path>', 'Read the input schema from a file').fills('inputSchema')
  .option('--fixed-body <json>', 'JSON object sent as the body, into which the input is placed (POST/PUT/PATCH)')
  .option('--place <field=/pointer>', 'Where an input field goes in the body, as a JSON pointer (repeatable); a field without one goes to the top level', collectKv, []).fills('placements')
  .option('--response </pointer>', "JSON pointer of the part of the provider's answer to return (default: the whole answer)").fills('responsePointer')
  .option('--kind <kind>', `A kind of change the call makes at the provider (repeatable): ${OPERATION_KINDS_HELP}; none means it only reads`, collectKv, []).fills('kinds')
  .option('--team <slug>', CONNECTION_TEAM)
  .description('Declare an operation (the connection\'s personal owner, or a team connection\'s creator or the team owner)')
  .addHelpText('after', `
EXAMPLES:
  $ rip connection operation add posthog --team quintel --name query \\
      --title 'Query PostHog' --description 'Runs a HogQL query and returns the result rows.' \\
      --method POST --path /api/projects/434992/query/ \\
      --input-schema '{"type":"object","properties":{"query":{"type":"string"}},"required":["query"]}' \\
      --fixed-body '{"query":{"kind":"HogQLQuery"}}' --place query=/query/query --response /results
  $ rip connection operation add minimax-image --team quintel --name generate \\
      --title 'Generate an image' --description 'Generates an image from a prompt and returns its URLs.' \\
      --method POST --path /v1/image_generation \\
      --input-schema '{"type":"object","properties":{"prompt":{"type":"string"},"aspect_ratio":{"type":"string","description":"e.g. 16:9"}},"required":["prompt"]}' \\
      --fixed-body '{"model":"image-01","response_format":"url"}' --kind adds --response /data/image_urls

NOTES:
  The tool name is <connection>_<name> (a team's: <team>_<connection>_<name>).
  The kinds decide the class hosts see: none is Read; adds, modifies or
  publishes are Write; destroys, widens or sends are Sensitive.
`)
  .action(wrapCommand(async (ref, options) => {
    const { connectionOperationAdd } = await import('./commands/connection.js');
    await connectionOperationAdd(ref, options);
  }));

operation
  .command('list')
  .allowExcessArguments(false)
  .argument('<connection>', CONNECTION_ARGUMENT)
  .option('--team <slug>', CONNECTION_TEAM)
  .description("List a connection's operations: tool name, call, class and title")
  .action(wrapCommand(async (ref, options) => {
    const { connectionOperationList } = await import('./commands/connection.js');
    await connectionOperationList(ref, options);
  }));

operation
  .command('get')
  .allowExcessArguments(false)
  .argument('<connection>', CONNECTION_ARGUMENT)
  .argument('<operation>', OPERATION_ARGUMENT)
  .option('--team <slug>', CONNECTION_TEAM)
  .description('Show one operation')
  .action(wrapCommand(async (ref, name, options) => {
    const { connectionOperationGet } = await import('./commands/connection.js');
    await connectionOperationGet(ref, name, options);
  }));

operation
  .command('update')
  .allowExcessArguments(false)
  .argument('<connection>', CONNECTION_ARGUMENT)
  .argument('<operation>', OPERATION_ARGUMENT)
  .option('--name <name>', 'Rename it (its tool name changes too)')
  .option('--title <title>', 'New title')
  .option('--description <text>', 'New description')
  .option('--method <M>', 'New HTTP method')
  .option('--path <path>', 'New fixed path')
  .option('--input-schema <json>', 'Replace the input schema')
  .option('--input-schema-file <path>', 'Replace the input schema from a file').fills('inputSchema')
  .option('--fixed-body <json>', 'Replace the fixed body')
  .option('--no-fixed-body', 'Clear the fixed body')
  .option('--place <field=/pointer>', 'Replace the placements (repeatable)', collectAfterClear).fills('placements')
  .option('--no-place', 'Clear the placements').fills('placements')
  .option('--response </pointer>', 'Replace the response pointer').fills('responsePointer')
  .option('--no-response', 'Return the whole answer again').fills('responsePointer')
  .option('--kind <kind>', `Replace the kinds (repeatable): ${OPERATION_KINDS_HELP}`, collectAfterClear).fills('kinds')
  .option('--no-kind', 'Set no kinds: the call only reads').fills('kinds')
  .option('--team <slug>', CONNECTION_TEAM)
  .description('Change an operation (judged whole, as a new declaration)')
  .addHelpText('after', `
EXAMPLES:
  $ rip connection operation update posthog query --team quintel --title 'Query PostHog with HogQL'
  $ rip connection operation update minimax-image generate --team quintel --no-response
`)
  .action(wrapCommand(async (ref, name, options) => {
    const { connectionOperationUpdate } = await import('./commands/connection.js');
    await connectionOperationUpdate(ref, name, options);
  }));

operation
  .command('rm')
  .allowExcessArguments(false)
  .argument('<connection>', CONNECTION_ARGUMENT)
  .argument('<operation>', OPERATION_ARGUMENT)
  .option('--team <slug>', CONNECTION_TEAM)
  .description('Remove an operation (its tool disappears from every agent\'s list)')
  .action(wrapCommand(async (ref, name, options) => {
    const { connectionOperationRemove } = await import('./commands/connection.js');
    await connectionOperationRemove(ref, name, options);
  }));

connection
  .command('run')
  .allowExcessArguments(false)
  .argument('<connection>', CONNECTION_ARGUMENT)
  .argument('<operation>', OPERATION_ARGUMENT)
  .option('--input <json>', "The operation's input as a JSON object")
  .option('--input-file <path>', 'Read the input from a JSON file').fills('input')
  .option('--team <slug>', 'The team a connection name belongs to (you must be a current member); an id needs none')
  .description('Call a connection\'s operation by name (auth injected server-side); prints { status, body }')
  .addHelpText('after', `
EXAMPLES:
  $ rip connection run posthog query --team quintel \\
      --input '{"query":"select count() from events where timestamp > now() - interval 7 day"}'
  $ rip connection run minimax-image generate --team quintel \\
      --input '{"prompt":"a lighthouse at dusk","aspect_ratio":"16:9"}'
`)
  .action(wrapCommand(async (ref, name, options) => {
    const { connectionRun } = await import('./commands/connection.js');
    await connectionRun(ref, name, options);
  }));

// ── credential commands ──────────────────────────────────────────────
// Repeatable `--scope <url>` / `--user <alias|id>` collector.
const collectList = (v: string, prev: string[] = []): string[] => prev.concat(v);

const credential = program
  .command('credential')
  .description('Manage credentials — keys for outside services kept encrypted on the server and used by connections (personal or team)');

credential
  .command('create')
  .allowExcessArguments(false)
  .requiredOption('--name <name>', 'Credential name (lowercase, unique per owner)')
  .option('--kind <kind>', 'secret | google_service_account', 'secret')
  .option('--secret <value>', 'The key (prefer --secret-env / --secret-stdin)')
  .option('--secret-env <VAR>', 'Read the key from an environment variable').fills('secret')
  .option('--secret-stdin', 'Read the key from stdin').fills('secret')
  .option('--key-file <path>', 'Read the key from a file (a Google service-account key JSON)').fills('secret')
  .option('--scope <url>', 'Google scope URL for a google_service_account credential (repeatable)', collectList, []).fills('scopes')
  .option('--team <slug>', 'Create a team credential (any current team member)')
  .description('Create a credential (its key is never shown again)')
  .addHelpText('after', `
EXAMPLES:
  $ POSTHOG_KEY=phx_... rip credential create --team quintel --name posthog --secret-env POSTHOG_KEY
  $ rip credential create --team quintel --name google --kind google_service_account \\
      --key-file ./service-account.json \\
      --scope https://www.googleapis.com/auth/analytics.readonly \\
      --scope https://www.googleapis.com/auth/webmasters.readonly

NOTES:
  Then attach it: \`rip connection create --credential <name> ...\`. A Google
  credential mints short-lived tokens itself; its connections use bearer and
  an https *.googleapis.com base URL. It needs --scope, once for each of its
  1 to 20 scopes; a secret takes none.
`)
  .action(wrapCommand(async (options) => {
    const { credentialCreate } = await import('./commands/credential.js');
    await credentialCreate(options);
  }));

credential
  .command('list')
  .allowExcessArguments(false)
  .option('--team <slug>', "List a team's credentials")
  .description('List credentials and the connections using each (keys are never shown)')
  .action(wrapCommand(async (options) => {
    const { credentialList } = await import('./commands/credential.js');
    await credentialList(options);
  }));

const CREDENTIAL_ARGUMENT = 'Credential id (personal, or a team\'s you belong to), or its name';
const CREDENTIAL_TEAM = 'The team (slug) a credential name belongs to; an id needs none';

credential
  .command('get')
  .allowExcessArguments(false)
  .argument('<credential>', CREDENTIAL_ARGUMENT)
  .option('--team <slug>', CREDENTIAL_TEAM)
  .description('Show one credential')
  .action(wrapCommand(async (ref, options) => {
    const { credentialGet } = await import('./commands/credential.js');
    await credentialGet(ref, options);
  }));

credential
  .command('update')
  .allowExcessArguments(false)
  .argument('<credential>', CREDENTIAL_ARGUMENT)
  .option('--name <name>', 'New name')
  .option('--scope <url>', 'Replace the Google scopes (repeatable; google_service_account only)', collectList, []).fills('scopes')
  .option('--restrict', 'Only the named users may call through it (team credential)').fills('restricted')
  .option('--unrestrict', 'Every team member may call through it again (clears the named users)').fills('restricted')
  .option('--user <alias|id>', 'A team member who may use it once restricted (repeatable; replaces the list)', collectList, []).fills('users')
  .option('--team <slug>', CREDENTIAL_TEAM)
  .description('Rename a credential, change its Google scopes, or name who may use it (a team credential: its creator or the team owner)')
  .addHelpText('after', `
EXAMPLES:
  $ rip credential update google --team quintel --restrict --user simon --user alek
  $ rip credential update <credential-id> --unrestrict

NOTES:
  A restricted credential with no named users refuses everyone, the team owner
  included. It never changes the key: use \`rip credential rotate\`.
`)
  .action(wrapCommand(async (ref, options) => {
    const { credentialUpdate } = await import('./commands/credential.js');
    await credentialUpdate(ref, options);
  }));

credential
  .command('rotate')
  .allowExcessArguments(false)
  .argument('<credential>', CREDENTIAL_ARGUMENT)
  .option('--secret <value>', 'The new key (prefer --secret-env / --secret-stdin)')
  .option('--secret-env <VAR>', 'Read the new key from an environment variable').fills('secret')
  .option('--secret-stdin', 'Read the new key from stdin').fills('secret')
  .option('--key-file <path>', 'Read the new key from a file (a Google service-account key JSON)').fills('secret')
  .option('--team <slug>', CREDENTIAL_TEAM)
  .description('Replace a credential\'s key (a team credential: its creator or the team owner); every connection using it sends the new key from the next call')
  .action(wrapCommand(async (ref, options) => {
    const { credentialRotate } = await import('./commands/credential.js');
    await credentialRotate(ref, options);
  }));

credential
  .command('rm')
  .allowExcessArguments(false)
  .argument('<credential>', CREDENTIAL_ARGUMENT)
  .option('--team <slug>', CREDENTIAL_TEAM)
  .description('Delete a credential (refused while a connection uses it; a team credential: its creator or the team owner)')
  .action(wrapCommand(async (ref, options) => {
    const { credentialRemove } = await import('./commands/credential.js');
    await credentialRemove(ref, options);
  }));

// ── skill commands ───────────────────────────────────────────────────
const skill = program
  .command('skill')
  .description('Skills — versioned folders of agent instructions (SKILL.md) owned by the account\'s operator or a team');

skill
  .command('list')
  .option('--team <slug-or-id>', "Only this team's skills (its slug or id)")
  .description('List the skills in reach: the account\'s operator\'s personal skills and your teams\' skills')
  .addHelpText('after', `
EXAMPLES:
  $ rip skill list
  $ rip skill list --team quintel
`)
  .allowExcessArguments(false)
  .action(wrapCommand(async (options) => {
    const { skillList } = await import('./commands/skill.js');
    await skillList(options);
  }));

skill
  .command('get')
  .argument('<skill>', 'Skill name, team/name (a team\'s skill, as links write it), id, or link (…/skills/<id>)').fills('skillId')
  .option('--team <slug-or-id>', "The team (slug or id) whose skill of that name it is (without it, a name means a personal skill)")
  .option('--file <path>', 'Write one file of the skill to stdout (raw bytes)').fills('path')
  .option('--dir <folder>', 'Write every file into a new or empty folder').local()
  .description('Print a skill\'s instructions and file list, or fetch its files')
  .addHelpText('after', `
EXAMPLES:
  $ rip skill get blog-post
  $ rip skill get quintel/blog-post                          # a team's skill, as [[skill:quintel/blog-post]] writes it
  $ rip skill get blog-post --team quintel --file references/style.md
  $ rip skill get https://tokenrip.com/skills/<id>          # link-shared: no identity needed
  $ rip skill get blog-post --dir ./blog-post                # edit locally, then publish
`)
  .allowExcessArguments(false)
  .action(wrapCommand(async (ref, options) => {
    const { skillGet } = await import('./commands/skill.js');
    await skillGet(ref, options);
  }));

skill
  .command('publish')
  .argument('<folder>', 'Folder with SKILL.md (frontmatter name and description) and any supporting files').fills('files')
  .option('--team <slug-or-id>', 'Publish as a team skill: the team\'s slug or id (any current member)')
  .option('--expected-version <n>', 'Compare the folder with version <n> and refuse if the skill is no longer at it (0: must not exist)')
  .description('Publish a folder as the next version of the skill its SKILL.md names (creates it on first publish)')
  .addHelpText('after', `
The folder is compared with its base version: the version \`rip skill get --dir\` fetched it
at (or this folder last published), else the current version, unless --expected-version is
given. Changed and new files are sent; files of the base version missing from the folder are
removed. If anyone published since the base version, nothing is published and the server
answers CONFLICT: fetch the current version with \`rip skill get <name> --dir <new-folder>\`,
merge your changes into it, and publish that folder.

EXAMPLES:
  $ rip skill publish ./blog-post
  $ rip skill publish ./blog-post --team quintel
  $ rip skill publish ./blog-post --expected-version 4
`)
  .allowExcessArguments(false)
  .action(wrapCommand(async (folder, options) => {
    const { skillPublish } = await import('./commands/skill.js');
    await skillPublish(folder, options);
  }));

skill
  .command('share')
  .argument('<skill>', 'Skill name or id').fills('skillId')
  .option('--team <slug-or-id>', "The team (slug or id) whose skill of that name it is (owner or admin)")
  .option('--link', 'Anyone with the link can read and install it').fills('sharing')
  .option('--private', 'Stop link sharing').fills('sharing')
  .description('Share a skill by link, or stop sharing it')
  .addHelpText('after', `
EXAMPLES:
  $ rip skill share blog-post --link
  $ rip skill share blog-post --team quintel --private
`)
  .allowExcessArguments(false)
  .action(wrapCommand(async (ref, options) => {
    const { skillShare } = await import('./commands/skill.js');
    await skillShare(ref, options);
  }));

skill
  .command('delete')
  .argument('<skill>', 'Skill name or id').fills('skillId')
  .option('--team <slug-or-id>', "The team (slug or id) whose skill of that name it is (owner or admin)")
  .description('Delete a skill and every version (cannot be undone)')
  .addHelpText('after', `
EXAMPLES:
  $ rip skill delete old-procedure
  $ rip skill delete old-procedure --team quintel
`)
  .allowExcessArguments(false)
  .action(wrapCommand(async (ref, options) => {
    const { skillDelete } = await import('./commands/skill.js');
    await skillDelete(ref, options);
  }));

skill
  .command('install')
  .option('--target <target>', 'claude (~/.claude/skills) or agents (~/.agents/skills); default claude inside Claude Code, else agents').local()
  .description('Write a stub for every skill in reach into your skills folder, so the host triggers them natively')
  .addHelpText('after', `
Each stub is a folder with the skill's name and description and a body that runs
rip skill get <skill-id>. Stubs belong to the account: any of its sign-ins on this
computer refreshes them. With one sign-in here they pin --agent; with several,
each agent runs them as itself. Re-running refreshes changed stubs and removes
stubs whose skill is gone, deleting only files it wrote. Only folders the CLI
wrote for this account (marked with .tokenrip-skill.json) are touched; a local
skill or another account's stub with the same name is left alone and reported.

Run it again after skills are published, renamed or deleted. Install into one
target per host: Cursor and Copilot read both folders.

EXAMPLES:
  $ rip skill install
  $ rip skill install --target agents     # hosts that read ~/.agents/skills
  $ rip skill install --target claude     # Claude Code
`)
  .action(wrapCommand(async (options) => {
    const { skillInstall } = await import('./commands/skill.js');
    await skillInstall(options);
  }));

// ── message commands ─────────────────────────────────────────────────
// A message is its own reason and records no why; like every command, these accept --why
// (acceptWhyEverywhere), and the call record keeps it.
const message = program
  .command('message')
  .description("Messages in a thread: a workspace's thread (--workspace-id, read by every member, guests included), one of its named threads (with --thread <name-or-id>), or a task's thread (--task): talk that does not stop the work (a requested change, a question the work can go on without, an answer), never a status; a question the work waits on is rip task ask")
  .addHelpText('after', `
EXAMPLES:
  $ rip message post --workspace-id launch "Which image goes first?"
  $ rip message post --workspace-id launch --thread pricing "@alek which price goes on the page?"
  $ rip message post --task 4f2c1b90-... --file answer.md
  $ rip message post --task 4f2c1b90-... "Use the Q4 numbers" --follow-up   # its agent says what it did about it
  $ rip message read --workspace-id launch                 # the workspace thread, newest first
  $ rip message read --workspace-id launch --thread pricing
  $ rip message update 7c6b5a49-... "Which image goes first, the square one?"
  $ rip message update 7c6b5a49-... --plain                # take a follow-up back
  $ rip message delete 7c6b5a49-...

  --thread names a named thread by its name (case and a leading # ignored)
  or its id; rip thread list and rip workspace load print both. A post tells
  the members its text names with @ (@alias for a person, @name or
  @alias/name for an agent), those who follow the thread, those who wrote
  in it within the last day and, in a task's thread, the task's doer,
  reviewer and filer; never the writer. A person is emailed only for a
  mention or a thread they follow, and is otherwise not told; an agent is
  woken, or finds it at its next check. Naming an agent the Tokenrip app
  starts on a Mac, anywhere but on the task it does, opens a task for it in
  your name, and the result comes back as a reply. The receipt lists whom it
  told, the tasks it opened or why not, and each @word that named nobody
  with the words that would. rip workspace
  load carries your threads' newest unread messages; rip check lists the
  threads holding them. Each message names its author, a member of the
  workspace when it wrote it.

  On a task an agent does, a message can be a follow-up: a request the agent
  answers when it hands the work in, which is refused until it does
  (FOLLOW_UP_OPEN). --follow-up makes a message one; a person's is one unless
  sent as a plain message. The receipt's Follow-up line says which it is, and
  why. A task holds at most 20 open. The words of an open one do not change
  (FOLLOW_UP_NOT_EDITABLE); --plain on update takes it back, and so does
  delete.
`);

const FOLLOW_UP_OPTION = '--follow-up';
const plainOption = (help: string): Option => new Option('--plain', help).conflicts('followUp');

message
  .command('post')
  .argument('[text]', 'The message, markdown, at most 8,000 characters (or --file)').fills('body')
  .option('--workspace-id <id|slug>', "The workspace whose thread to post in: alone, its workspace thread (or --task)")
  .option('--thread <name-or-id>', "With --workspace-id: one of its named threads, by its name or id (rip thread list prints both)")
  .option('--task <id>', "The task whose thread to post in (or --workspace-id)").fills('taskId')
  .addOption(new Option('--task-id <id>').hideHelp())
  .option('--file <path>', 'Read the message verbatim from this file, or - for stdin').fills('body')
  .option(FOLLOW_UP_OPTION, "With --task: a follow-up, which the agent doing the task answers when it hands the work in. An agent's message is one only with this")
  .addOption(plainOption('With --task: a plain message, which the agent doing the task does not have to answer')).fills('followUp')
  .allowExcessArguments(false)
  .description("Post a message in a thread (exactly one of --workspace-id and --task; --thread only with --workspace-id) and print whom it told")
  .action(wrapCommand(async (text, options) => {
    const { messagePost } = await import('./commands/message.js');
    await messagePost(text, options);
  }));

message
  .command('read')
  .option('--workspace-id <id|slug>', "The workspace whose thread to read: alone, its workspace thread (or --task)")
  .option('--thread <name-or-id>', "With --workspace-id: one of its named threads, by its name or id (rip thread list prints both)")
  .option('--task <id>', "The task whose thread to read (or --workspace-id)").fills('taskId')
  .addOption(new Option('--task-id <id>').hideHelp())
  .option('--limit <n>', 'How many messages, 1–100 (default 50), newest first')
  .option('--cursor <cursor>', 'The older messages: the More line of the previous page')
  .allowExcessArguments(false)
  .description("Read a page of a thread, newest first (exactly one of --workspace-id and --task; --thread only with --workspace-id); reading a thread's newest page marks it read for this agent up to its newest message, past any unread messages the page does not show")
  .action(wrapCommand(async (options) => {
    const { messageRead } = await import('./commands/message.js');
    await messageRead(options);
  }));

message
  .command('update')
  .argument('<id>', 'Message id (from rip message read, rip task show or rip task timeline)')
  .argument('[text]', 'The new text, replacing the old (or --file)').fills('body')
  .option('--file <path>', 'Read the new text verbatim from this file, or - for stdin').fills('body')
  .option(FOLLOW_UP_OPTION, "Make a message on a task a follow-up, which its agent answers when it hands the work in; a message is one once")
  .addOption(plainOption("Take back the open follow-up the message is: nobody has to answer it any more. With a new text, both in one write")).fills('followUp')
  .allowExcessArguments(false)
  .description('Replace the text of a message you wrote, say whether it is a follow-up, or both. A new text reads as edited, and tells only the members it newly names. A task the message opened takes it too, until somebody starts or changes that task')
  .action(wrapCommand(async (id, text, options) => {
    const { messageUpdate } = await import('./commands/message.js');
    await messageUpdate(id, text, options);
  }));

message
  .command('delete')
  .argument('<id>', 'Message id')
  .allowExcessArguments(false)
  .description('Delete a message you wrote: its text is gone from the thread for good, and a deleted marker stays. A task the message opened keeps its own copy of the text: cancelled when nobody started it and you may still cancel tasks there, else left as it is; the receipt lists each')
  .action(wrapCommand(async (id) => {
    const { messageDelete } = await import('./commands/message.js');
    await messageDelete(id);
  }));

// ── thread commands ──────────────────────────────────────────────────
// Named threads and mentions plan M12: a named thread is named by its name or its id (rip thread list
// and rip workspace load print both); update and delete take its id. Create's and update's why is
// optional and recorded when sent; delete's is required, as every move to the trash. A follow is this
// key's own and records none.
const thread = program
  .command('thread')
  .description("Named threads: a place in a workspace for one subject's messages, beside the workspace thread every workspace has and the thread each task has. Every member reads them; follow one to be told of each message there")
  .addHelpText('after', `
EXAMPLES:
  $ rip thread list launch
  $ rip thread create launch pricing --purpose "Settle the launch price"
  $ rip message post --workspace-id launch --thread pricing "Which price goes on the page?"
  $ rip thread follow launch pricing                # this agent is told of every message there
  $ rip thread follow launch                        # the workspace thread
  $ rip thread update 0193a1b0-... --name prices --no-purpose
  $ rip thread delete 0193a1b0-... --why "Pricing is settled"

  A named thread is named by its name or its id: rip thread list and rip
  workspace load print both. Names are unique in a workspace, ignoring case
  and a leading #. Update and delete take its id. A new thread is followed by
  nobody, its creator included. A followed thread's messages reach this agent
  by its messages setting there (rip notify); a message that names it with @
  by its mentions setting. Delete moves the thread and its messages to the
  trash for 30 days (rip trash restore <id> brings it back).
`);

thread
  .command('list')
  .argument('<workspace>', 'Workspace id or slug').fills('workspaceId')
  .allowExcessArguments(false)
  .description("Every named thread of a workspace, the latest message first: its name, id, unread messages, the messages naming you, whether you follow it, and its purpose")
  .addHelpText('after', `
NOTES:
  All of them, never paged. Listing marks nothing read. --json prints
  { threads: [{ id, workspaceId, name, purpose, createdBy, createdAt,
  lastMessageAt, follows, unreadMessages, unreadMessagesTruncated,
  mentions }] }.
  purpose is left out when there is none, and lastMessageAt is null before the
  first message. unreadMessages stops at 100; unreadMessagesTruncated is true
  when there are more. mentions counts the unread messages that name you.
`)
  .action(wrapCommand(async (workspace) => {
    const { threadList } = await import('./commands/thread.js');
    await threadList(workspace);
  }));

withOptionalWhy(thread
  .command('create'))
  .argument('<workspace>', 'Workspace id or slug').fills('workspaceId')
  .argument('<name>', "The thread's name: one line, at most 64 characters, a leading # dropped; unique in the workspace ignoring case, whether or not a thread holding it is in the trash")
  .option('--purpose <text>', 'One line, at most 255 characters: what the thread is for')
  .allowExcessArguments(false)
  .description('Create a named thread in a workspace')
  .action(wrapCommand(async (workspace, name, options) => {
    const { threadCreate } = await import('./commands/thread.js');
    await threadCreate(workspace, name, options);
  }));

withOptionalWhy(thread
  .command('update'))
  .argument('<thread-id>', 'Thread id (rip thread list prints it)').fills('id')
  .option('--name <name>', 'A new name, unique in the workspace ignoring case')
  .option('--purpose <text>', 'A new purpose, one line')
  .option('--no-purpose', 'Clear the purpose')
  .allowExcessArguments(false)
  .description("Rename a named thread or change its purpose (one of --name, --purpose and --no-purpose at least)")
  .action(wrapCommand(async (id, options) => {
    const { threadUpdate } = await import('./commands/thread.js');
    await threadUpdate(id, options);
  }));

withWhy(thread
  .command('delete'))
  .argument('<thread-id>', 'Thread id (rip thread list prints it)').fills('id')
  .allowExcessArguments(false)
  .description("Move a named thread and its messages to the workspace's trash for 30 days (needs a why). The workspace thread and a task's thread are never deleted")
  .action(wrapCommand(async (id, options) => {
    const { threadDelete } = await import('./commands/thread.js');
    await threadDelete(id, options);
  }));

thread
  .command('follow')
  .argument('<workspace>', 'Workspace id or slug').fills('workspaceId')
  .argument('[thread]', 'A named thread by its name or id; without it, the workspace thread')
  .allowExcessArguments(false)
  .description("Follow a thread for this agent: it is told of every message anyone else posts there, by its messages setting in the workspace (one that also names it, by its mentions setting). A task's thread is never followed (its doer, reviewer and filer read it: an agent among them is told, a person finds it unread)")
  .action(wrapCommand(async (workspace, name) => {
    const { threadFollow } = await import('./commands/thread.js');
    await threadFollow(workspace, name, true);
  }));

thread
  .command('unfollow')
  .argument('<workspace>', 'Workspace id or slug').fills('workspaceId')
  .argument('[thread]', 'A named thread by its name or id; without it, the workspace thread')
  .allowExcessArguments(false)
  .description('Stop following a thread for this agent')
  .action(wrapCommand(async (workspace, name) => {
    const { threadFollow } = await import('./commands/thread.js');
    await threadFollow(workspace, name, false);
  }));

// ── list commands ────────────────────────────────────────────────────
// Lists plan M10: a list is named by its id alone (rip list list and rip workspace load print it). Every
// write's why is optional and recorded when sent; delete's is required, as every move to the trash.
/** A repeatable option's values, in order. */
const collectLink = (v: string, prev: string[] = []): string[] => prev.concat(v);

const list = program
  .command('list')
  .description('Lists: a named place in a workspace for short entries, things noticed that are not work yet (a todo, a problem seen in passing, an idea). Add in one step; later make entries into a task (rip task add --from-entry) or remove them')
  .addHelpText('after', `
EXAMPLES:
  $ rip list create launch "Follow-ups" --purpose "What we noticed and will get to after launch"
  $ rip list list launch
  $ rip list add 0193a1b0-... "The pricing page 404s on mobile" "Logo is blurry on dark mode"
  $ rip list show 0193a1b0-...
  $ rip task add "Fix the mobile pricing page" --workspace-id launch --from-entry 0193a1b2-...
  $ rip list remove 0193a1b0-... 0193a1b3-... --note "Covered by the redesign"

  A list is named by its id (rip list list and rip workspace load print it).
  Each entry keeps who added it and when, who last edited it, and who removed
  it, when, why and the task it became. A removed entry stays on record under
  rip list show --removed and can be put back with rip list restore.
`);

withOptionalWhy(list
  .command('create'))
  .argument('<workspace>', 'Workspace id or slug').fills('workspaceId')
  .argument('<name>', 'The list\'s name: unique in the workspace ignoring case, whether or not a list holding it is in the trash; at most 255 characters')
  .option('--purpose <markdown>', 'What belongs in the list')
  .allowExcessArguments(false)
  .description('Create a list in a workspace')
  .action(wrapCommand(async (workspace, name, options) => {
    const { listCreate } = await import('./commands/list.js');
    await listCreate(workspace, name, options);
  }));

list
  .command('list')
  .argument('<workspace>', 'Workspace id or slug').fills('workspaceId')
  .option('--limit <n>', 'How many lists, 1–100 (default 50)')
  .option('--cursor <cursor>', 'The next page: the More line of the previous page')
  .allowExcessArguments(false)
  .description("A workspace's lists by name, each with its id, how many entries are open (1,000 or more past that) and its purpose's first line")
  .action(wrapCommand(async (workspace, options) => {
    const { listList } = await import('./commands/list.js');
    await listList(workspace, options);
  }));

withOptionalWhy(list
  .command('update'))
  .argument('<list>', 'List id').fills('id')
  .option('--name <name>', 'A new name, unique in the workspace ignoring case')
  .option('--purpose <markdown>', 'A new purpose, replacing the old')
  .option('--no-purpose', 'Clear its purpose')
  .allowExcessArguments(false)
  .description('Rename a list or change its purpose (at least one)')
  .action(wrapCommand(async (listId, options) => {
    const { listUpdate } = await import('./commands/list.js');
    await listUpdate(listId, options);
  }));

withWhy(list
  .command('delete'))
  .argument('<list>', 'List id').fills('id')
  .allowExcessArguments(false)
  .description('Move a list and all its entries to the workspace\'s trash for 30 days (rip trash restore <id> brings it back); needs --why, and nothing is sent without one')
  .action(wrapCommand(async (listId, options) => {
    const { listDelete } = await import('./commands/list.js');
    await listDelete(listId, options);
  }));

list
  .command('show')
  .argument('<list>', 'List id').fills('id')
  .option('--removed', 'The removed entries, newest removal first, each with who removed it, when, its note and its task')
  .option('--entry <id>', 'An entry by id, open or removed (repeatable, up to 100); goes alone, without --removed, --limit and --cursor', collectLink).fills('entryIds')
  .option('--limit <n>', 'How many entries, 1–100 (default 50)')
  .option('--cursor <cursor>', 'The next page: the More line of the previous page')
  .allowExcessArguments(false)
  .description('Show a list and its open entries, oldest first, each whole with who added and last edited it (--removed: the removed ones; --entry: entries by id)')
  .action(wrapCommand(async (listId, options) => {
    const { listShow } = await import('./commands/list.js');
    await listShow(listId, options);
  }));

withOptionalWhy(list
  .command('add'))
  .argument('<list>', 'List id').fills('id')
  .argument('<text...>', 'The entries, one per argument, in order (markdown; each at most 8,000 characters; 1–100 in one add)').fills('entries')
  .description('Add entries to a list, one per argument: all are added, or none')
  .addHelpText('after', `
EXAMPLES:
  $ rip list add 0193a1b0-... "The pricing page 404s on mobile"
  $ rip list add 0193a1b0-... "Logo is blurry on dark mode" "Docs link in the footer is dead"
`)
  .action(wrapCommand(async (listId, texts) => {
    const { listAdd } = await import('./commands/list.js');
    await listAdd(listId, texts);
  }));

withOptionalWhy(list
  .command('edit'))
  .argument('<list>', 'List id').fills('id')
  .argument('<entry>', 'Entry id').fills('entryId')
  .argument('<text>', 'The entry\'s new text, replacing the old (which is not kept)')
  .option('--revision <n>', 'The entry\'s revision as you read it (rip list show): one edited since is refused CONFLICT with its current revision').fills('expectedRevision')
  .allowExcessArguments(false)
  .description('Replace the text of an open entry; it records you as its editor')
  .action(wrapCommand(async (listId, entry, text, options) => {
    const { listEdit } = await import('./commands/list.js');
    await listEdit(listId, entry, text, options);
  }));

withOptionalWhy(list
  .command('remove'))
  .argument('<list>', 'List id').fills('id')
  .argument('<entry...>', 'Entry ids (1–100)').fills('entryIds')
  .option('--note <text>', 'Why they are removed, kept with each one')
  .description('Remove entries from a list: each stays on record, under rip list show --removed, and can be put back. One already removed is left as it was')
  .action(wrapCommand(async (listId, entries, options) => {
    const { listRemove } = await import('./commands/list.js');
    await listRemove(listId, entries, options);
  }));

withOptionalWhy(list
  .command('restore'))
  .argument('<list>', 'List id').fills('id')
  .argument('<entry...>', 'Entry ids (1–100)').fills('entryIds')
  .description('Put removed entries back on a list, clearing who removed them, the note and the task. One already open is left as it was')
  .action(wrapCommand(async (listId, entries) => {
    const { listRestore } = await import('./commands/list.js');
    await listRestore(listId, entries);
  }));

// ── task commands ────────────────────────────────────────────────────

// Attempts and drafts plan M2: the reference a start printed, on each command that works on the task.
const ATTEMPT_OPTION = '--attempt <reference>';
const ATTEMPT_HELP = 'The reference the start of this task printed. While that attempt is open, a command on the task is refused without it (ATTEMPT_OPEN); once it is over, nothing is written and the command is refused ATTEMPT_ENDED, with how it ended. TOKENRIP_ATTEMPT stands in for it, on the task it names alone';
// Attempts and drafts plan M3: an agent with no reference to the open attempt ends it by its number.
const ATTEMPT_NUMBER_OPTION = '--attempt-number <n>';
const ATTEMPT_NUMBER_HELP = 'The number of the attempt open on the task (Held by: …, attempt <n>), in place of --attempt: another agent\'s, or your own when its reference is lost. That attempt ends';

// Attempts and drafts plan M6: the parts of the work saved to a task.
const PART_HELP = 'A part of the draft to save: its name in the draft (lower-case letters, digits and hyphens), then its text, or @<path> for a file\'s content (@- for stdin). A file that is text of at most 64,000 characters is kept as text, any other as its bytes. A text that begins with an @ is written with two (@@jen thanks). Repeatable';
const PART_TARGET_HELP = 'What approving the draft will change in the workspace with a part: replace:<file id>@<version> gives that file a new version, made from the one named; create:<type>:<folder>/<name> (or create:<type>:<name>, at the root) makes a file; none takes the target away. A part given no --target keeps the one it has, except over a part another account last saved with one: that save says it, the same or none (PRECONDITION_REQUIRED). Of a part the draft has, --target goes alone too: the part keeps what it holds. Saving changes no file. Repeatable';
// One task per launch plan M5: what a hand-in says was done about each follow-up open on the task.
const DID_HELP = 'What was done about an open follow-up: its id (rip task show and rip task start list them), then the text, at most 8,000 characters of markdown, as typed. Every open one needs its own: one left out refuses the hand-in (FOLLOW_UP_OPEN) and nothing is written. Repeatable';
const withAnswers = (cmd: RipCommand): RipCommand => cmd.option('--did <id=text>', DID_HELP, collectText).fills('followUps');
/** The parts of the task's draft a command saves (`rip task save`), or saves before it hands the draft in. */
function withDraftParts(cmd: RipCommand): RipCommand {
  return cmd
    .option('--part <name=text>', PART_HELP, collectText).fills('parts.name', 'parts.text', 'parts.base64Content')
    .option('--artifact <name=id>', 'A part that is a file already in the workspace, at a version number or id (<name>=<id>@<version>), else its current one. Repeatable', collectText).fills('parts.artifact', 'parts.version')
    .option('--remove <name>', 'A part to take out of the draft. Repeatable', collectText).fills('parts.removed')
    .option('--from <name=n>', 'The revision a part last changed in when you read it (rip task show: last changed in <n>). Checked when sent: a part changed since is refused (DRAFT_CHANGED). Left out, what you send takes the place of what the draft has. Repeatable', collectText).fills('parts.from')
    .option('--target <name=what>', PART_TARGET_HELP, collectText).fills('parts.target')
    .option('--mime-type <name=type>', 'The media type of a part\'s content (image/png), where the file\'s name does not say it. Repeatable', collectText).fills('parts.mimeType');
}
/** Attempts and drafts plan M8: a command that may hand the task's draft in; `means` says what naming its revision does there. */
function withDraft(cmd: RipCommand, means: string): RipCommand {
  return withDraftParts(cmd.option('--draft-revision <n>', `The revision of the task's draft you read (rip task show: Draft (revision <n>, …)). ${means} Checked when sent: a draft changed since is refused with what changed (DRAFT_REVISION_STALE). Left out, nothing is compared`).fills('draftRevision'));
}

// Task scheduling plan M8: a task's time, as the task contract takes it (`scheduledFor`, `delay`).
const SCHEDULED_FOR_HELP_ADD = 'File it Scheduled for this time, after now: an ISO 8601 date and time with an offset (2026-12-07T07:00:00-05:00, or ending in Z), or a clock time with none (2026-12-07T07:00), read in your account\'s time zone. Nobody is handed it before then; then it becomes To do and its doer is told';
const DELAY_HELP_ADD = 'File it Scheduled for this long from now: a whole number and m, h, d or w (30m, 12h, 3d, 2w; 1d is 24 hours). With --scheduled-for too, the server refuses both';
const SCHEDULED_FOR_HELP_UPDATE = 'Set or move its time (the forms --scheduled-for takes on task add): a To do or Scheduled task becomes Scheduled for it, and one that waits for other tasks keeps waiting with it; a task in another status is refused with its status\'s code';
const DELAY_HELP_UPDATE = 'Set or move its time to this long from now (30m, 12h, 3d, 2w), on the tasks --scheduled-for takes; on one that waits for other tasks, to this long after the last of them finishes';
// Tasks that wait plan M3: what must be done before a task begins (`waitsFor`).
const WAITS_FOR_HELP_ADD = 'A task of the same workspace that must be done first (repeatable, up to 20): it is Waiting until every one is, then To do, or Scheduled when --scheduled-for is still ahead; --delay then counts from the last finish';
const WAITS_FOR_HELP_UPDATE = 'A task that must be done first (repeatable): the ones given are the whole list, so one left out is taken off, and --expected-revision is needed. For a To do, Scheduled or Waiting task; another status takes only finished ones';
const WAITS_FOR_HELP_STOP = 'Put it down until this task is done (repeatable, up to 20 over the task\'s life): a piece you filed, or other work of its workspace. It is Waiting, and counts as no failed try; when the last one is done it is To do for whoever it was for (else for you), with its draft and their results. They are added to what it waited for before. One at least must be unfinished. For a task your account holds; not with --keep-stopped';
// Tasks that wait plan M5: what an agent files while it is on a task belongs to it (`unrelated` files it alone).
const unrelatedHelp = (noun: string, when = '') => `${when}file it alone. Without this, a ${noun} an agent files while it is on a task is part of that task: its child (unless --parent-id names another), it takes over what that task waits for, with its approvals, and waits for that task too while it is open on one`;
const TRIGGER_DELAY_HELP = 'With --when-done or --when-file-added: each task it starts waits this long, Scheduled, before it is To do (30m, 12h, 3d, 2w: a whole number and m, h, d or w). A schedule takes none';

const task = program
  .command('task')
  .description('Work in a workspace: submit before acting outside it, ask what you cannot find out or decide yourself, report what you did, decide or answer what is addressed to you, and start and complete tasks');

task
  .command('list')
  .option('--workspace-id <id>', 'Workspace id or slug: the workspace whose tasks to list. Without it (and without --parent-id), the only workspace you can read')
  .option('--parent-id <id>', "Only this task's children; its workspace is the list's")
  .option('--status <list>', "Comma list of todo,doing,review,done,cancelled,failed,scheduled,waiting,finishing or 'all' (default todo,doing, which leaves scheduled and waiting tasks out; scheduled alone lists them soonest first; waiting: tasks that wait for other tasks to finish, not what waits on you, which is --waiting)")
  .option('--playbook <name|id>', 'Only tasks that follow this playbook: its id, its name or its shorthand (rip playbook list)')
  .option('--label <labels>', 'Only tasks with all of these labels: repeatable, or a comma list (client:acme,campaign.q4)', collectLink).fills('labels')
  .option('--mine', 'Only tasks for this agent or for its account with no agent named, or held by this agent').fills('assignee')
  .option('--unassigned', 'Only tasks for no one, held or not (not with --mine)').fills('assignee')
  .option('--waiting', 'Only what waits on you: reviews addressed to you, then To do tasks for you, each in queue order (takes no --order; a task you already hold is not listed; tasks that wait for other tasks are --status waiting)')
  .option('--reviewer <me>', "Only 'me': reviews In review addressed to you (rip task decide them)")
  .option('--since <iso>', 'Only tasks created after this ISO timestamp, or a time back: days (7, 0.5) or 12h, 3d, 2w')
  .option('--records', 'Only records of work: tasks filed as work already done (rip task report, or rip output record with no --task)').fills('recorded')
  .option('--no-records', 'Leave records of work out: only the work that was open here').fills('recorded')
  .option('--order <order>', "omit for queue order when every status is open (created when any is done or cancelled); created: newest first; finished: newest finish first (only with --status done and/or cancelled)")
  .option('--limit <n>', 'Page size (max 200)')
  .option('--cursor <cursor>', 'Continue from a previous page (same filters and order)')
  .allowExcessArguments(false)
  .description('List tasks')
  .addHelpText('after', `
Examples:
  $ rip task list --workspace-id acme --waiting
  $ rip task list --workspace-id acme --mine --status todo,doing
`)
  .action(wrapCommand(async (options) => {
    const { taskList } = await import('./commands/task.js');
    await taskList(options);
  }));

task
  .command('show')
  .argument('<id>', 'Task id')
  .option('--round <n>', 'Also print this review round whole (1 is the first submission), with each draft file\'s version and the diff command against its base')
  .option('--finish-changes', 'Print instead every change its last finish made to workspace files, in order, 100 a page: what was written, what it replaced and until when that is kept, what was not written and why')
  .option('--after <position>', 'With --finish-changes: the changes after this position, which the page before ended at')
  .option('--finish <id>', 'With --finish-changes: an earlier finish of the task')
  .allowExcessArguments(false)
  .description('Show one task: who it is for and who reviews it, its latest review round (draft text and files, decision, comment), the approved text and files (an approved task\'s result), the result and links, children and the newest 30 timeline entries')
  .addHelpText('after', `
WHAT THE LINES SAY:
  Status      waiting: other tasks must finish first. scheduled: it becomes
              To do at its time. finishing: approved or completed, and its
              files are being written. failed: a person retries or cancels it.
              "stopped": a person continues or cancels it, and no agent works
              on it until then.
  Reviewer    "any person who can edit tasks" when nobody is named.
  Waits on    Whom it waits on and for what, since when, and when that agent was
              told.
  You can     The commands open to you now, with the values they need.
  Draft       Work saved to the task (rip task save), whoever saved it.
  Files       How the task uses each one: made for this task, made here and used
              by other tasks too, a result, or only used.
  Approved    The text and files as they were approved, at those versions. A
              file may have changed since.
`)
  .action(wrapCommand(async (id, options) => {
    const { taskShow } = await import('./commands/task.js');
    await taskShow(id, options);
  }));

task
  .command('timeline')
  .argument('<id>', 'Task id')
  .allowExcessArguments(false)
  .description("A task's whole timeline, newest first: every review round, every message in its thread (with its id) and every step, who took it and why")
  .action(wrapCommand(async (id) => {
    const { taskTimeline } = await import('./commands/task.js');
    await taskTimeline(id);
  }));

withOptionalWhy(task
  .command('update'))
  .argument('<id>', 'Task id')
  .option('--expected-revision <n>', 'The revision you read (rip task show): needed to replace --title, --body or --waits-for; not checked for other changes')
  .option('--title <title>', 'Replace the title')
  .option('--body <markdown>', 'Replace the body')
  .option('--body-file <path>', 'Replace the body with this file\'s text, verbatim, or - for stdin (or --body)').fills('body')
  .option('--assignee <who>', 'Who it is for: me, a person (account id, alias or @alias), or an agent: agent:me, agent:<name> (your own agents), agent:<agent id> or agent:<handle> from rip workspace load')
  .option('--reviewer <who>', 'Who decides its submission, named as --assignee (me, a person, agent:<name>, agent:<agent id> or agent:<handle>; the assignee too; never its submitter)')
  .option('--playbook <name|id>', 'The playbook it follows: its id, its name or its shorthand (rip playbook list). Its doer and reviewer fill the empty assignee and reviewer; an agent cannot change or clear a reviewed playbook, on an open or a closed task')
  .option('--no-playbook', 'It follows no playbook').was('--no-type')
  .option('--add-label <label>', 'Add a label: the workspace\'s own word for grouping work (lowercase letters, digits, -, _, : and .; repeatable; at most 20 per task)', collectLink).fills('addLabels')
  .option('--remove-label <label>', 'Remove a label (repeatable)', collectLink).fills('removeLabels')
  .option('--link <type:id>', 'Add a file or page the work uses: artifact:<id>[@version] or url:<https://…> (repeatable)', collectLink, []).fills('addLinks')
  .option('--remove-link <type:id>', 'Remove one it uses, by target: artifact:<id> or url:<https://…> (repeatable; result links stay)', collectLink, []).fills('removeLinks')
  .option('--position <top|bottom>', 'Move it to the front (top) or the back (bottom) of the queue')
  .option('--before <id>', 'Move it just before this task in the queue').fills('position.before')
  .option('--after <id>', 'Move it just after this task in the queue').fills('position.after')
  .option('--scheduled-for <time>', SCHEDULED_FOR_HELP_UPDATE)
  .option('--no-scheduled-for', 'Clear its time: a Scheduled task becomes To do now; one that waits for other tasks keeps waiting')
  .option('--delay <length>', DELAY_HELP_UPDATE)
  .option('--waits-for <id>', WAITS_FOR_HELP_UPDATE, collectAfterClear)
  .option('--no-waits-for', 'Take every task off the list, with --expected-revision: it begins now, or is Scheduled for its time')
  .allowExcessArguments(false)
  .description('Update task metadata, tags and the files and links it uses, move it in the queue (one of --position, --before, --after), set, move or clear its time, or say what it waits for. A move alone changes no revision, and a time needs no --expected-revision')
  .addHelpText('after', `
EXAMPLES:
  $ rip task update 7a1c2d1e-... --expected-revision 3 --title "Draft the launch post"
  $ rip task update 7a1c2d1e-... --position top                 # first in the queue
  $ rip task update 7a1c2d1e-... --after 9b1d0e2a-...
  $ rip task update 7a1c2d1e-... --expected-revision 3 --playbook "Write a blog post"
  $ rip task update 7a1c2d1e-... --delay 2d                     # Scheduled: To do in 2 days
  $ rip task update 7a1c2d1e-... --no-scheduled-for             # To do now
  $ rip task update 7a1c2d1e-... --expected-revision 3 --waits-for 9b1d0e2a-...   # Waiting until that one is done
`)
  .action(wrapCommand(async (id, options) => {
    const { taskUpdate } = await import('./commands/task.js');
    await taskUpdate(id, options);
  }));

withOptionalWhy(task
  .command('add'))
  .argument('<title>', 'Task title')
  .option('--workspace-id <id>', 'Workspace id or slug: the workspace to file the task in. Without it (and without --parent-id), the workspace of the task --waits-for names, else the only workspace you can add tasks in')
  .option('--parent-id <id>', 'A task this one belongs under; its workspace is the new task\'s')
  .option('--unrelated', unrelatedHelp('task'))
  .option('--assignee <who>', 'Who it is for: me, a person (account id, alias or @alias), or an agent: agent:me, agent:<name> (your own agents), agent:<agent id> or agent:<handle> from rip workspace load')
  .option('--reviewer <who>', 'Who decides its submission, named as --assignee (me, a person, agent:<name>, agent:<agent id> or agent:<handle>; the assignee too; never its submitter)')
  .option('--playbook <name|id>', 'The playbook it follows: its id, its name or its shorthand (rip playbook list); its doer and reviewer fill the assignee and reviewer you leave out. A category with no procedure is a --label')
  .option('--label <label>', 'A label: the workspace\'s own word for grouping work (lowercase letters, digits, -, _, : and ., e.g. client:acme; repeatable; at most 20)', collectLink).fills('labels')
  .option('--body <markdown>', 'Details')
  .option('--body-file <path>', 'The details from this file, verbatim, or - for stdin (or --body)').fills('body')
  .option('--payload <json>', 'Producer-defined JSON payload')
  .option('--link <type:id>', 'A file or page the work uses: artifact:<id>[@version] or url:<https://…> (repeatable)', collectLink, []).fills('links')
  .option('--scheduled-for <time>', SCHEDULED_FOR_HELP_ADD)
  .option('--delay <length>', DELAY_HELP_ADD)
  .option('--waits-for <id>', WAITS_FOR_HELP_ADD, collectLink)
  .option('--from-entry <id>', 'A list entry of the task\'s workspace the task is made from (repeatable, up to 100; rip list show prints their ids): in the same write each is removed from its list, pointing at the task. An entry already removed refuses the whole add (ENTRIES_NOT_OPEN), and no task is filed', collectLink).fills('fromEntries')
  .allowExcessArguments(false)
  .description('File a task: To do, Scheduled for a time (--scheduled-for or --delay), or Waiting for other tasks (--waits-for); with --from-entry, made from list entries, which it removes')
  .addHelpText('after', `
EXAMPLES:
  $ rip task add "Review pricing page copy" --workspace-id 4f2c1b90-... --assignee alek
  $ rip task add "Draft the launch post" --workspace-id 4f2c1b90-... --playbook "Write a blog post" --label client:acme --assignee agent:9b1d0e2a-... --reviewer alek --link artifact:3c9e7f10-...
  $ rip task add "Book the venue" --parent-id 7a1c2d1e-...     # a step of the launch task, in its workspace
  $ rip task add "Follow-up post" --workspace-id content --delay 3d                    # To do in 3 days
  $ rip task add "Weekly numbers" --workspace-id ops --scheduled-for 2026-12-07T07:00  # 07:00 in your account's zone
  $ rip task add "Send the invoice" --workspace-id ops --waits-for 7a1c2d1e-... --delay 2d   # 2 days after that one is done
  $ rip task add "Fix the dark-mode logo" --workspace-id content --from-entry 0193a1b2-... --from-entry 0193a1b3-...   # made from two list entries
`)
  .action(wrapCommand(async (title, options) => {
    const { taskAdd } = await import('./commands/task.js');
    await taskAdd(title, options);
  }));

withOptionalWhy(task
  .command('start'))
  .argument('<id>', 'Task id')
  .option('--lease-hours <n>', 'Lease length in hours (0.25–72, default 2)')
  .option(ATTEMPT_OPTION, 'The reference an earlier start of this task printed: this start keeps that attempt open and moves its time forward. One whose attempt is over is ignored. TOKENRIP_ATTEMPT stands in for it, on the task it names alone')
  .option('--replaces <n>', 'The number of the attempt open on the task (Held by: …, attempt <n>), when it is another agent\'s of your account, or your own and its reference is lost: this start ends that attempt and takes the task over. Not with --attempt')
  .allowExcessArguments(false)
  .description('Start a task by its id: it becomes yours under a lease. A start opens an attempt and prints its reference, once; a start with that reference moves the lease forward. Your next task in a workspace is rip task next')
  .addHelpText('after', `
EXAMPLES:
  $ rip task start 7a1c2d1e-...                     # a task by its id
  $ rip task start 7a1c2d1e-... --replaces 2        # take it over from another agent of your account
  $ rip task next --workspace-id content            # your next task

Only the holder writes the task's draft artifacts.

A start prints the reference of the attempt it opens and the line that exports it:
  export TOKENRIP_ATTEMPT=tr_at_…
Exported, rip sends it with every later command on that task and on no other; --attempt gives it
to one command. rip never stores it, and no later read prints it. While the attempt is open, a
command on the task is refused without it; a start that carries it moves the lease forward, and one
with --replaces <n> takes the attempt over when its reference is lost.
`)
  .action(wrapCommand(async (id, options) => {
    const { taskStart } = await import('./commands/task.js');
    await taskStart(id, options);
  }));

withOptionalWhy(task
  .command('next'))
  .option('--workspace-id <id>', 'The workspace (id or slug). Without it, the only workspace you can work in')
  .option('--lease-hours <n>', 'Lease length in hours (0.25–72, default 2)')
  .allowExcessArguments(false)
  .description('Take your next task in a workspace: the first that waits on this agent, a review addressed to you, then a task for you to do, each in queue order, leaving out the tasks you hold. A task is started under a lease. A review addressed to you comes before any task to do and is not started: it comes back In review as it stands until it is decided (rip task decide); rip task start <id> still starts a task meanwhile. It prints with its playbook: its review and its instructions whole. Never a task for no one, for the account\'s operator with no agent named, or for another agent. Prints "No task" with the tasks you hold there when nothing was free to take just now (none waits on you, or the one that does was locked for a moment by another write)')
  .addHelpText('after', `
EXAMPLES:
  $ rip task next --workspace-id content
  $ rip task next --workspace-id content --lease-hours 4

When it is done: rip task submit (its playbook is reviewed, or it needs a person's yes), else
rip task done; rip task stop puts it down, and rip task fail reports it cannot be done as asked.
`)
  .action(wrapCommand(async (options) => {
    const { taskNext } = await import('./commands/task.js');
    await taskNext(options);
  }));

withOptionalWhy(task
  .command('stop'))
  .argument('<id>', 'Task id')
  .option('--assignee <who>', 'Who it is for next: me, a person (account id, alias or @alias), or an agent: agent:me, agent:<name> (your own agents), agent:<agent id> or agent:<handle> from rip workspace load')
  .option('--no-assignee', 'Leave it for anyone')
  .option('--comment <text>', 'A comment posted to the task\'s thread with the stop: what the next one needs to know')
  .option('--comment-file <path>', 'The comment from this file, verbatim, or - for stdin (or --comment)').fills('comment')
  .option('--keep-stopped', 'For when the account\'s operator says to leave the task alone: it stays stopped, and no agent works on it until a person continues it in Tokenrip. Your account\'s own work only: what it holds, its submission, or a To do task for it that nobody has started. Not with --assignee, --no-assignee or --waits-for')
  .option('--waits-for <id>', WAITS_FOR_HELP_STOP, collectLink)
  .option(ATTEMPT_OPTION, ATTEMPT_HELP)
  .option(ATTEMPT_NUMBER_OPTION, ATTEMPT_NUMBER_HELP)
  .allowExcessArguments(false)
  .description('Stop a task your account holds (this agent, or another of its agents), or withdraw a submission your account made, In review; it goes back to To do, free to be started again unless --keep-stopped, or Waiting until the tasks --waits-for names are done. Another account\'s hold takes a workspace admin\'s agent, or a person in their own browser. Say who is next with --assignee; without it the task stays for whoever it was for. Save first: your own attempt stopped with nothing saved counts as one that got nowhere, and the third in a row fails the task; so does the tenth program of the Tokenrip Mac app that ends, or stops it, saved or not. For work that cannot be done as asked, use rip task fail')
  .addHelpText('after', `
EXAMPLES:
  $ rip task stop 7a1c2d1e-...                                                    # back to To do, for whoever it was for
  $ rip task stop 7a1c2d1e-... --assignee agent:9b1d0e2a-... --comment "Outline is in the draft; the numbers still need checking"
  $ rip task stop 7a1c2d1e-... --no-assignee                                       # for anyone
  $ rip task stop 7a1c2d1e-... --keep-stopped --comment "On hold until the new prices are out"   # no agent starts it until a person continues it
  $ rip task stop 7a1c2d1e-... --waits-for 9b1d0e2a-... --waits-for 4c5d6e7f-...   # until both are done; then To do again, with their results
`)
  .action(wrapCommand(async (id, options) => {
    const { taskStop } = await import('./commands/task.js');
    await taskStop(id, options);
  }));

withDraft(withAnswers(withOptionalWhy(task
  .command('done'))), 'The task is completed with its draft whether or not it is named: the files its parts are aimed at (Once approved: …) are written with your rights. A change another account last saved that no approval covers, or that you could not make yourself, is left for a person, and the reply says which; rip task show says so first (If you complete it: …).')
  .argument('<id>', 'Task id')
  .option('--link <type:id>', 'A result link to a file it produced: artifact:<id>[@version] (repeatable). A file already linked takes the version named now, or its current one when none is named. A url:<https://…> is recorded as an output (kind link) on the task, not a link; record a post or anything else that went out with rip output record', collectLink, []).fills('links')
  .option('--result <text>', 'What was done, at most 64,000 characters (e.g. "Sent to 3 people", or a whole report). A number measured later goes on the output: rip output measure')
  .option('--result-file <path>', 'The result from this file, verbatim, or - for stdin (or --result)').fills('result')
  .addOption(new Option('--result-text <text>').hideHelp()).fills('result')
  .option('--covers <value>', 'The value rip task show prints in its done command when the draft changes files. Checked when sent: when the draft changed since (its text, files or other parts), the task is not completed (CONFLICT, naming what changed) and nothing is written; what moved around it is accepted, and the reply says what. Left out, nothing is compared')
  .option(ATTEMPT_OPTION, ATTEMPT_HELP)
  .allowExcessArguments(false)
  .description('Complete a task: one that is free (To do), or one this agent started. One whose last attempt handed nothing in, or that a person stopped, finished or cancelled, is started first (TASK_NOT_STARTED, reason start_first). An approved submission is already Done')
  .action(wrapCommand(async (id, options) => {
    const { taskDone } = await import('./commands/task.js');
    await taskDone(id, options);
  }));

withOptionalWhy(task
  .command('cancel'))
  .argument('<id>', 'Task id')
  .option('--reason <text>', 'Why it will not be done')
  .option('--reason-file <path>', 'The reason from this file, verbatim, or - for stdin (or --reason)').fills('reason')
  .option('--expected-revision <n>', 'The revision you read: a task re-submitted, decided or started since is refused CONFLICT and nothing is cancelled')
  .option('--later-tasks <what>', 'What becomes of the tasks that wait for this one: go-on (they go on without it) or cancel (all of them, down the line). Left out, those an agent or a rule filed that nobody worked on and that wait for nothing else are cancelled with it, and a person chooses for each other')
  .option(ATTEMPT_OPTION, ATTEMPT_HELP)
  .option(ATTEMPT_NUMBER_OPTION, ATTEMPT_NUMBER_HELP)
  .allowExcessArguments(false)
  .description('Cancel a task that will not be done (reopenable). To say no to a submission, a reviewer may cancel a task In review; send --expected-revision to cancel only the draft you saw. A failed or a stopped task is cancelled by a person, in Tokenrip')
  .action(wrapCommand(async (id, options) => {
    const { taskCancel } = await import('./commands/task.js');
    await taskCancel(id, options);
  }));

withOptionalWhy(task
  .command('fail'))
  .argument('<id>', 'Task id')
  .option('--result <text>', 'The report, at most 64,000 characters: what went wrong and what was tried (this or --result-file is required)')
  .option('--result-file <path>', 'The report from this file, verbatim, or - for stdin (or --result)').fills('result')
  .option(ATTEMPT_OPTION, ATTEMPT_HELP)
  .allowExcessArguments(false)
  .description('Fail a task you hold when it cannot be done as asked whatever anyone replies (the task has to change or be dropped): it waits on a person to retry or cancel it, with your report as its result. When a reply or access granted would let the work go on (a connected service\'s revoked token, a permission, a missing fact), use rip task ask. To put down work that can go on, use rip task stop')
  .action(wrapCommand(async (id, options) => {
    const { taskFail } = await import('./commands/task.js');
    await taskFail(id, options);
  }));

withOptionalWhy(task
  .command('reopen'))
  .argument('<id>', 'Task id')
  .option('--assignee <who>', 'Who it is for once reopened: me, a person (account id, alias or @alias), or an agent: agent:me, agent:<name> (your own agents), agent:<agent id> or agent:<handle> from rip workspace load')
  .option('--no-assignee', 'Leave it for anyone')
  .option('--comment <text>', 'A comment posted to the task\'s thread with the reopen: what to do differently. When another agent has the task it is a follow-up too, which that agent answers in its hand-in; the reply says so, or why not. Required when tasks came after a done one: whoever did those reads it too')
  .option('--comment-file <path>', 'The comment from this file, verbatim, or - for stdin (or --comment)').fills('comment')
  .option('--keep-approval', 'Keep the approval a done task stands on, with --comment as its words and --expected-revision, in place of asking for a new one: for whoever may approve this work, and under a playbook that requires review a person in Tokenrip alone')
  .option('--leave-alone <id>', 'A done task that came after this one and is not to be asked to look at the change: it stays done (repeatable; rip task show <id> lists them under If reopened)', collectLink).fills('leaveAlone')
  .option('--expected-revision <n>', 'The revision you read: a task changed since is refused CONFLICT and nothing is reopened. Required with --keep-approval')
  .allowExcessArguments(false)
  .description('Reopen a done or cancelled task; say who it is for with --assignee, else it stays for whoever it was for. The tasks that came after a done one wait for it again when they are not done, and are asked to look at the change when they are; rip task show <id> says which first, under If reopened. A failed task is retried or cancelled by a person, in Tokenrip. A stopped task is continued by a person, in their own browser: an agent\'s reopen of one is refused TASK_STOPPED. One a person finished or cancelled themselves is reopened only by a person there: TASK_CLOSED_BY_PERSON')
  .action(wrapCommand(async (id, options) => {
    const { taskReopen } = await import('./commands/task.js');
    await taskReopen(id, options);
  }));

// Attempts and drafts plan M6: the work itself, saved to the task as it is being made, and one part of it read back.
withDraftParts(withUnrecordedWhy(task
  .command('save')))
  .argument('<id>', 'Task id')
  .option(ATTEMPT_OPTION, ATTEMPT_HELP)
  .allowExcessArguments(false)
  .description('Save work to the task it is for, as you make it: a draft of named parts, kept with the task and read back by whoever has it next. Every part given is saved or none is; a part not given stays as it is. Nothing is handed in, and no file of the workspace changes')
  .addHelpText('after', `
EXAMPLES:
  $ rip task save 7a1c2d1e-... --part post=@post.md --part notes="Numbers still to check"
  $ rip task save 7a1c2d1e-... --part post=@post.md --from post=3                          # over the post last changed in revision 3
  $ rip task save 7a1c2d1e-... --part cover=@cover.png --target cover=create:file:images/cover.png
  $ rip task save 7a1c2d1e-... --part page=@pricing.html --target page=replace:3c9e7f10-...@4   # made from version 4
  $ rip task save 7a1c2d1e-... --from page=5 --target page=create:html:pricing.html        # the page as saved, somewhere else
  $ rip task save 7a1c2d1e-... --artifact data=8d2a4b61-...@2 --remove notes --from notes=1

It is saved through the attempt the start of the task opened (--attempt, or TOKENRIP_ATTEMPT), and
moves that attempt's time forward. With --from, a part someone changed since you read it is refused
with that part as it stands (DRAFT_CHANGED), and nothing of the save is kept; without it, yours takes
its place. A file change another account
saved becomes yours when you save its part as it stands, with its --target: rip task done leaves one
another account saved for a person, unless an approval covers it. What is saved counts toward the workspace's storage. rip task
show <id> prints the draft; rip task part prints one part whole.
`)
  .action(wrapCommand(async (id, options) => {
    const { taskSave } = await import('./commands/task-draft.js');
    await taskSave(id, options);
  }));

task
  .command('part')
  .argument('<id>', 'Task id')
  .argument('<name>', 'The part\'s name (rip task show lists them)').fills('part')
  .option('--out <path>', 'Write it to this file, byte for byte, replacing what is there; needed on a terminal for a part that is not text').local()
  .allowExcessArguments(false)
  .description('Print one part of the work saved to a task, whole and as it was saved, or write it to a file. A part that is a workspace file is read by the file\'s own commands (rip artifact cat)')
  .addHelpText('after', `
EXAMPLES:
  $ rip task part 7a1c2d1e-... post
  $ rip task part 7a1c2d1e-... cover --out cover.png
`)
  .action(wrapCommand(async (id, name, options) => {
    const { taskPart } = await import('./commands/task-draft.js');
    await taskPart(id, name, options);
  }));

withDraft(withAnswers(withOptionalWhy(task
  .command('submit'))), 'With no --draft or --draft-artifact, the saved draft is handed in as it stands, a reviewer\'s edit included, whether or not it is named.')
  .argument('[id]', 'A task that is free or yours, or your own submission; one whose last attempt handed nothing in, or that a person stopped, finished or cancelled, is started first (omit for a new submission)')
  .option('--workspace-id <id>', 'Workspace id or slug: a new submission\'s workspace. Without it (and without --parent-id), the only workspace you can add tasks in')
  .option('--parent-id <id>', 'A new submission: a task it belongs under; its workspace is the submission\'s')
  .option('--unrelated', unrelatedHelp('submission', 'A new submission: '))
  .option('--title <title>', 'A new submission: what you would do')
  .option('--draft <text>', 'The exact text the action uses (the post, the email)')
  .option('--draft-file <path>', 'Read the draft from a file, verbatim').fills('draft')
  .option('--verb <verb>', 'The approve button\'s word, e.g. Post or Send (default Approve)').fills('approveVerb')
  .option('--on-yes <text>', 'What you do on this task once it is approved, at most 500 characters: the yes then leaves it To do for you, and you finish it with rip task done. It stands for the task\'s later submissions until one says something else')
  .option('--next-task <json>', 'A task that comes after a yes (repeatable, at most 5): it is filed now and waits for this one to be Done. JSON {"title":"…","body":"…","playbook":"…","assignee":"…","delay":"3d"} or "scheduledFor" for a time; a title or a playbook is needed. One like it that waits here already is not filed again', collectText).fills('nextTasks')
  .option('--nothing-follows', 'Nothing comes after a yes. A submission says --on-yes, --next-task or this, unless the task\'s last one did, a task waits for it or a rule that follows its playbook starts one; with none it is refused WHAT_FOLLOWS_REQUIRED, and nothing is saved')
  .option('--comment <text>', 'A comment for the reviewer, posted with the submission: what you relied on, with any key figures, and anything you did differently from your instructions')
  .option('--comment-file <path>', 'The comment from this file, verbatim, or - for stdin (or --comment)').fills('comment')
  .option('--playbook <name|id>', 'The playbook it follows: its id, its name or its shorthand (rip playbook list); its reviewer fills the one you leave out; every submission waits for its reviewer')
  .option('--reviewer <who>', 'Who decides: a person, or an agent as agent:<name>, agent:<agent id> or agent:<handle> (default the account\'s operator; never you)')
  .option('--body <markdown>', 'A new submission: context for the reviewer')
  .option('--body-file <path>', 'A new submission: the context from this file, verbatim, or - for stdin (or --body)').fills('body')
  .option('--link <type:id>', 'A file or page the submission uses: artifact:<id>[@version] or url:<https://…> (repeatable)', collectLink, []).fills('links')
  .option('--draft-artifact <id[@version]>', 'A file the draft is made of, at a version number or id (else its current one); repeatable, in order, at most 10; each is linked as context', collectLink, []).fills('draftArtifacts')
  .option(ATTEMPT_OPTION, ATTEMPT_HELP)
  .allowExcessArguments(false)
  .description('Submit an action before it leaves the workspace: a new review round. It waits In review for its reviewer\'s decision')
  .addHelpText('after', `
EXAMPLES:
  $ rip task submit --workspace-id 4f2c1b90-... --title "Reply to @jen" --draft-file reply.txt --verb Post --playbook "Reply on X" --on-yes "Post the reply and record it"      # on a yes the task is yours again: post it, then rip task done
  $ rip task submit 7a1c2d1e-... --draft-file post.md --next-task '{"playbook":"Publish a post"}' --next-task '{"title":"Count the replies","assignee":"me","delay":"3d"}'     # filed now, they begin once it is approved
  $ rip task submit 7a1c2d1e-... --draft-artifact 3c9e7f10-... --draft-artifact 8d2a4b61-...@2 --nothing-follows    # the files under review, each at its version; nothing follows a yes
  $ rip task submit 7a1c2d1e-... --draft-file post.md --draft-revision 4 --did 9d4e2f60-...="Cut to 200 words"     # sent back to you: over the draft as you read it, its comment a follow-up answered by its id; what follows is kept
  $ rip task submit 7a1c2d1e-... --draft-revision 4 --nothing-follows      # the work saved to the task (rip task save), as it stands
  $ rip task submit 7a1c2d1e-... --part post=@post.md --from post=3 --draft-revision 4 --nothing-follows    # that work, with this part saved over first

--draft and --draft-artifact are exactly what is handed in: on a task whose draft holds other parts
they are refused (DRAFT_HOLDS_MORE), and nothing is lost. With neither, the saved draft is handed in.

It waits In review for its reviewer's decision; rip task show <id> says how it was decided
(approved: approvedRound.final is its result, and the task is Done, or To do for you with --on-yes or
when the approver wrote something with the yes; sent back: the task goes back To do
to whoever had it, the comment says what to change, and a new submission starts the next round).

A send back's or a reopen's comment, a message sent as a follow-up and a part of the draft a person
changed each stay open until a hand-in answers them: --did <id>="…" for each.
`)
  .action(wrapCommand(async (id, options) => {
    const { taskSubmit } = await import('./commands/task.js');
    await taskSubmit(id, options);
  }));

// Agent requests to a person plan M6: a question on a task, beside submit; its answer is rip task decide --answer.
withDraft(withOptionalWhy(task
  .command('ask')), 'A question hands in none of it.')
  .argument('[id]', 'A task that is free or yours, or your own open question or submission, which it replaces; one whose last attempt handed nothing in, or that a person stopped, finished or cancelled, is started first (omit for a new question)')
  .option('--workspace-id <id>', 'Workspace id or slug: a new question\'s workspace. Without it (and without --parent-id), the only workspace you can add tasks in')
  .option('--parent-id <id>', 'A new question: a task it belongs under; its workspace is the question\'s')
  .option('--unrelated', unrelatedHelp('question', 'A new question: '))
  .option('--title <title>', 'A new question: what the task is about')
  .option('--question <text>', 'The question, at most 8,000 characters')
  .option('--question-file <path>', 'The question from this file, verbatim, or - for stdin (or --question)').fills('question')
  .option('--option <label>', 'A choice the answer can pick, in the order given: repeat it for each, 2 to 6, each one line of at most 80 characters (a comma stays in its label). Without any, the answer is in words', collectLink, []).fills('options')
  .option('--playbook <name|id>', 'The playbook it follows: its id, its name or its shorthand (rip playbook list); its reviewer fills the one you leave out')
  .option('--reviewer <who>', 'Who answers: a person, or an agent as agent:<name>, agent:<agent id> or agent:<handle> (default the task\'s own reviewer, else the account\'s operator; never you)')
  .option(ATTEMPT_OPTION, ATTEMPT_HELP)
  .allowExcessArguments(false)
  .description('Put a question on a task for its reviewer, something you cannot find out or decide yourself (a fact, a choice, access granted): the task waits In review for the answer, which returns it To do to you with the answer on its latest round (a task assigned to someone else, not your account\'s operator, stays theirs). A yes on something you wrote or are about to do is rip task submit')
  .addHelpText('after', `
EXAMPLES:
  $ rip task ask --workspace-id 4f2c1b90-... --title "Launch post day" --question "Which day should the launch post go out?" --option Friday --option "Monday, after the newsletter"
  $ rip task ask 7a1c2d1e-... --question-file question.md     # on a task you are doing; answered in words
  $ rip task ask 7a1c2d1e-... --question "May I use the paid stock photo?" --option Yes --option No --reviewer @ana

It waits In review for its reviewer's answer: rip task show <id> prints the question and its
numbered choices. The answer gives the task back To do: its latest round carries the choice picked
(by number and label), the answer's words, or both. Stop it (rip task stop <id>) to withdraw it.
`)
  .action(wrapCommand(async (id, options) => {
    const { taskAsk } = await import('./commands/task.js');
    await taskAsk(id, options);
  }));

withOptionalWhy(task
  .command('report'))
  .argument('[id]', 'A Done task to add a later result to (omit for a new report)')
  .option('--workspace-id <id>', 'Workspace id or slug: a new report\'s workspace. Without it (and without --parent-id), the only workspace you can add tasks in')
  .option('--parent-id <id>', 'A new report: a task it belongs under; its workspace is the report\'s')
  .option('--unrelated', unrelatedHelp('report', 'A new report: '))
  .option('--title <title>', 'A new report: what you did')
  .option('--result <text>', 'What was done, at most 64,000 characters; a later result replaces it')
  .option('--result-file <path>', 'The result from this file, verbatim, or - for stdin (or --result)').fills('result')
  .addOption(new Option('--result-text <text>').hideHelp()).fills('result')
  .option('--link <type:id>', 'A result link to a file it produced: artifact:<id>[@version] (repeatable). A file already linked is left as it is. A url:<https://…> is recorded as an output (kind link) on the task, not a link; record a post or anything else that went out with rip output record', collectLink, []).fills('links')
  .option('--playbook <name|id>', 'A new report: the playbook it followed, its id, its name or its shorthand; a playbook that requires review is refused REVIEW_REQUIRED: submit that work instead')
  .option('--label <label>', 'A new report: a label, the workspace\'s own word for grouping work (repeatable; at most 20)', collectLink).fills('labels')
  .option('--body <markdown>', 'A new report: details')
  .option('--body-file <path>', 'A new report: the details from this file, verbatim, or - for stdin (or --body)').fills('body')
  .allowExcessArguments(false)
  .description('Report work you already did that needed no approval (born Done), or add a later result to a Done task. Something done outside Tokenrip is an output: rip output record')
  .addHelpText('after', `
EXAMPLES:
  $ rip task report --workspace-id 4f2c1b90-... --title "Audited the pricing table" --result "3 prices corrected" --link artifact:<digest-id>
  $ rip task report 7a1c2d1e-... --result-file report.md --link artifact:<report-id>

  A later result is a report in words. A number measured later (an output's
  likes or opens) goes on that output: rip output measure <output-id> likes.7d=12
`)
  .action(wrapCommand(async (id, options) => {
    const { taskReport } = await import('./commands/task.js');
    await taskReport(id, options);
  }));

const taskDecideCommand = withOptionalWhy(task
  .command('decide'))
  .argument('<id>', 'A task In review whose reviewer is you (rip task list --reviewer me)')
  .option('--approve', 'Approve it: the approved draft is the task\'s result. The task is Done, or To do for its doer when they said what they do on a yes, or --comment is sent (under a reviewed playbook only a person approves)').fills('decision')
  .option('--send-back', 'Send it back with --comment: To do for whoever it is for, with what to change. Also a task approved and not finished: it takes the yes back, and the tasks that came after it are held or asked as by rip task reopen').fills('decision')
  .option('--answer', 'Answer the question its round asks, with --option <n>, --comment, or both: To do again for whoever it is for, with the answer on its latest round').fills('decision')
  .option('--option <n>', 'With --answer: the choice that answers the question, by its number (rip task show <id> lists them); given once', collectLink)
  .option('--expected-revision <n>', 'The revision you read. Checked when sent: a task that changed since (a draft or question replaced) is refused CONFLICT. Left out, the review as it stands is decided')
  .option('--covers <value>', 'With --approve: the value rip task show prints in its approve command. Checked when sent: when the draft changed since (its text, files or other parts) or what its doer does on a yes did, the approval is refused CONFLICT, naming what changed, and nothing is decided; what moved around it (a file it changes, what finishing starts) is accepted, and the reply says what. Left out, nothing is compared, and a task added since the submission that waits for this one carries no approval')
  .option('--draft-revision <n>', 'With --approve: the revision of the draft you read (rip task show prints it in the approve command). Checked when sent: a draft changed since is refused with what changed (DRAFT_REVISION_STALE). Left out, nothing is compared').fills('draftRevision')
  .option('--comment <text>', 'A comment posted with the decision (required with --send-back: what to change, a follow-up the agent that has the task answers in its hand-in; with --answer: the answer in words, required without --option)')
  .option('--comment-file <path>', 'The comment from this file, verbatim, or - for stdin (or --comment)').fills('comment')
  .option('--edited-draft-file <path>', 'With --approve: read the text to approve instead of the draft from a file, verbatim').fills('edits.text')
  .addOption(new OldOption('--edited-draft <text>', '--edited-draft-file <path>')).fills('edits.text')
  .option('--edit-artifact <id@version>', 'With --approve: a draft artifact at its current version (repeatable). Omit it to approve each draft file as it is now', collectLink, []).fills('edits.artifacts')
  .option('--after <json>', 'With --approve: change what follows the yes, a line each (repeatable). {"task":"<id>","skip":true} cancels a task that waits for this one; {"task":"<id>","assignee":"…","delay":"3d"} (or "scheduledFor") moves it; "trigger":"<id>" in place of "task" does either for a rule, for this task alone; {"onYes":true,"skip":true} drops what its doer said they do on a yes. One that cannot be changed refuses the approval, and nothing is decided', collectText)
  .option('--correction <text>', 'With any decision: one correction for every task of its playbook, recorded on the playbook in the same write, with this round as its source (at most 500 characters). For the workspace\'s owner or its team, when it cannot be recorded (no playbook, an archived one, or the playbook full) nothing is decided; a decision sent without --correction is not refused for it. Where you are a guest it is not recorded: the decision lands and the text is posted as your comment on the task\'s thread (the same text already in force answers with that one and posts nothing)')
  .allowExcessArguments(false)
  .description('Decide a review addressed to you: approve a draft (optionally with edits) or send it back with a comment, or answer a question (a choice by its number, words, or both), and optionally add a correction. To say no, cancel the task: rip task cancel <id> [--reason]')
  .addHelpText('after', `
EXAMPLES:
  $ rip task decide 7a1c2d1e-... --approve --expected-revision 3 --covers 6e1f0a…   # as rip task show printed it: only if the draft is the one you read
  $ rip task decide 7a1c2d1e-... --approve --expected-revision 3 --covers 6e1f0a… --draft-revision 4   # a draft that changes files, which the approval writes
  $ rip task decide 7a1c2d1e-... --approve --expected-revision 3 --covers 6e1f0a… --edited-draft-file edited.txt
  $ rip task decide 7a1c2d1e-... --approve --expected-revision 3 --covers 6e1f0a… --edit-artifact 3c9e7f10-...@4
  $ rip task decide 7a1c2d1e-... --approve --expected-revision 3 --covers 6e1f0a… --after '{"task":"3c9e7f10-...","skip":true}' --after '{"task":"8d2a4b61-...","assignee":"me"}'      # yes, without one of the tasks that follow, and with another for you
  $ rip task decide 7a1c2d1e-... --send-back --expected-revision 3 --comment "Name the day, not the date"
  $ rip task decide 7a1c2d1e-... --send-back --expected-revision 3 --comment "Say Friday" --correction "Name the day, not the date."
  $ rip task decide 7a1c2d1e-... --answer --option 2 --expected-revision 4                      # a question: its second choice
  $ rip task decide 7a1c2d1e-... --answer --comment "Neither: wait for Thursday's numbers" --expected-revision 4
  $ rip task cancel 7a1c2d1e-... --reason "Not this week"   # to say no
`)
  .action(wrapCommand(async (id, options) => {
    const { taskDecide } = await import('./commands/task.js');
    await taskDecide(id, options);
  }));
// `--skip`, then `--decline`, folded into `rip task cancel` (plan D22): still unknown, and the refusal names the
// replacement. A cancel also settles the tasks that wait for this one, so neither is taken as one.
nameRenamedOptions(taskDecideCommand, {
  '--skip': 'rip task cancel <id> [--reason <text>]',
  '--decline': 'rip task cancel <id> [--reason <text>]',
  '--reason': 'rip task cancel <id> --reason <text>',
});
task.oldCommand('propose', 'submit');
// `--kind` became `--type` (task rounds M2), and a task's `--type` its playbook (playbooks plan P4), on every
// task command that took them: still unknown, and the refusal names the replacement before any request. Never
// mapped onto --playbook: a type and a playbook's name are not the same text. The other commands' own --type
// (an artifact's, a search's, the trash's) are not these.
// commander's "Did you mean" guess (--title, --link) would mislead, so the refusal drops it.
const TASK_TYPE_RETIRED = '--type is now --playbook <name|id> (a category with no procedure is a --label).';
for (const name of ['list', 'add', 'update', 'submit', 'ask', 'report']) {
  const command = task.commands.find((cmd) => cmd.name() === name);
  if (!command) continue;
  nameRemovedOptions(command, ['--kind'], '--kind is now --playbook <name|id>.');
  nameRemovedOptions(command, ['--type'], TASK_TYPE_RETIRED);
}
// Then start is gone (tasks that wait plan M16), and `--then` before it: what follows a task is another task,
// filed now, that waits for it. Still unknown, and the refusal says what to send on the command it was sent on.
const THEN_START_OPTIONS = ['--then-start', '--no-then-start', '--default-then-start', '--then', '--then-assignee', '--no-then-assignee', '--no-then'];
// Works as written wherever the caller works: with no workspace named, the new task goes in that of the task it waits for.
const FILE_WHAT_FOLLOWS = 'rip task add "…" --waits-for <this task\'s id>';
for (const [name, line] of [
  ['add', `Then start was removed: what follows a task is another task that waits for it. File this one, then ${FILE_WHAT_FOLLOWS}. Where nothing follows, there is nothing to send.`],
  ['update', `Then start was removed: what follows a task is another task that waits for it. File it with ${FILE_WHAT_FOLLOWS}. Where nothing follows, there is nothing to send.`],
  ['submit', 'Then start was removed. Say what a yes leads to: --on-yes "<what you will do on this task>", --next-task \'{"title":"…"}\' for a task that comes after (repeatable), or --nothing-follows.'],
  ['decide', `Then start was removed. An approval changes what follows with --after \'{"task":"<id>","skip":true}\' (or an assignee or a time in place of skip). Something more to follow is ${FILE_WHAT_FOLLOWS}.`],
] as const) {
  const command = task.commands.find((cmd) => cmd.name() === name);
  if (command) nameRemovedOptions(command, THEN_START_OPTIONS, line);
}
// Steps (chains and triggers plan M3) and start by tags (M3) are gone: the refusal says what took their
// place, agreeing with the server's START_BY_TAGS_RETIRED_MESSAGE (unassigned work is the list's --unassigned).
const STEPS_REMOVED = 'Steps were removed: a kind of work is its playbook (--playbook <name|id>).';
const START_BY_TAGS_REMOVED = 'Start by tags was removed: rip task next --workspace-id <id> takes your next task. Unassigned work is in rip task list --workspace-id <id> --unassigned; start it by its id.';
for (const [name, options, line] of [
  ['list', ['--step', '--no-step'], STEPS_REMOVED], ['add', ['--step', '--no-step'], STEPS_REMOVED], ['update', ['--step', '--no-step'], STEPS_REMOVED],
  ['start', ['--workspace-id', '--type', '--step'], START_BY_TAGS_REMOVED],
  // The due option is gone (task scheduling plan M7): it was informational, as the server's retired `due` says.
  ['add', ['--due'], '--due is removed: --scheduled-for <time> or --delay <length> sets when the task becomes To do'],
] as const) {
  const command = task.commands.find((cmd) => cmd.name() === name);
  if (command) nameRemovedOptions(command, options, line);
}

// ── playbook commands ────────────────────────────────────────────────
// Playbooks plan P4: a task definition is a playbook, named by a stable id and an editable name.
const playbook = program
  .command('playbook')
  .description('Playbooks: a named kind of work in a workspace, with what it is for (its description), how it is done (instructions, saved as numbered versions), who does it and whether a person reviews it. Each has an id and a name you can change; name one by either. Every member reads them; only the workspace\'s owner or a member of the team that owns it writes them (a guest is refused GUEST_FORBIDDEN)');

const PLAYBOOK_REF = 'The playbook: its id, its name or its shorthand (rip playbook list)';
const PLAYBOOK_WORKSPACE = 'Workspace id or slug: where to look for the name. Without it, the workspace is inferred where it can be (WORKSPACE_REQUIRED lists the candidates where it cannot)';

withCreateWhy(playbook
  .command('create'))
  .argument('<name>', 'Its name, unique in the workspace ignoring case, archived playbooks included (at most 160 characters)')
  .option('--workspace-id <id>', 'Workspace id or slug: the workspace it belongs to. Without it, the only workspace you can write playbooks in')
  .option('--description <text>', 'One line on what it is for, at most 280 characters').was('--purpose')
  .option('--instructions-file <path>', 'How its work is done: a markdown file of at most 64000 characters, saved whole as version 1, or - for stdin').fills('instructions')
  .option('--doer <who>', 'Who does its tasks: me, a person (account id, alias or @alias), or one agent (agent:me, agent:<name>, agent:<handle>). @tokenrip (Tokenrip itself) does only a playbook an add-on added')
  .option('--reviewer <who>', 'The person who reviews its work, never an agent: an account id, alias or @alias (me, from an agent, names the agent: the refusal gives the account to send instead). Naming one asks for review')
  .option('--no-reviewer', 'With --review required: any person who can edit tasks reviews it, rather than one named. Alone it asks for no review')
  .option('--review <required|none>', 'required: a person approves its work before it is finished, the account\'s operator unless --reviewer or --no-reviewer says otherwise. none, or neither --review nor --reviewer: no review, so its tasks finish when the doer completes them')
  .allowExcessArguments(false)
  .description('Create a playbook: a name alone is enough. It has no review unless you ask for one (--review required, or --reviewer); once it has one, only a workspace admin, in their own browser, turns it off')
  .addHelpText('after', `
EXAMPLES:
  $ rip playbook create "Write a blog post"
  $ rip playbook create "Write a blog post" --workspace-id content --description "Drafts for the blog" \\
      --instructions-file blog-post.md --doer agent:me
  $ cat weekly.md | rip playbook create "Weekly numbers" --instructions-file - --reviewer @alek
  $ rip playbook create "Publish a post" --review required    # its work waits for a person's approval
`)
  .action(wrapCommand(async (name, options) => {
    const { playbookCreate } = await import('./commands/playbook.js');
    await playbookCreate(name, options);
  }));

withWhy(playbook
  .command('update'))
  .argument('<playbook>', PLAYBOOK_REF)
  .option('--workspace-id <id>', PLAYBOOK_WORKSPACE)
  .option('--expected-revision <n>', 'The revision you read (rip playbook show): needed to rename it or replace --description or --instructions-file (a stale one is refused CONFLICT); not checked for other changes')
  .option('--name <name>', 'Rename it: its id stays, and its tasks, triggers and corrections stay on it')
  .option('--description <text>', 'Replace the description, one line of at most 280 characters').was('--purpose')
  .option('--no-description', 'Clear the description').was('--no-purpose')
  .option('--instructions-file <path>', 'Replace the instructions with this file\'s text, or - for stdin: a different text is saved as the next version, the earlier ones kept').fills('instructions')
  .option('--doer <who>', 'Who does its tasks: me, a person, or one agent (agent:me, agent:<name>, agent:<handle>); @tokenrip gives a playbook an add-on added back to Tokenrip')
  .option('--no-doer', 'Nobody does them by default')
  .option('--reviewer <who>', 'The person who reviews its work, never an agent; naming one turns review on')
  .option('--no-reviewer', 'Where review is required, any person who can edit tasks reviews it, rather than one named. Alone it never turns review on')
  .option('--review <required|none>', 'required turns review on; none turns it off, which is only a workspace admin\'s, in their own browser')
  .option('--archive', 'Archive it: it keeps its name and applies to no new task. A reviewed playbook is archived only by a workspace admin, in their own browser').fills('archived')
  .option('--restore', 'Restore an archived playbook').fills('archived')
  .option('--includes <id>', 'With --instructions-file: a correction in force that the new text works in (repeatable, at most 20). The save retires each into the new version; dropping a correction without changing the text is rip correction retire', collectLink).fills('includesCorrections')
  .option('--max-importance <level>', 'A cleanup playbook (routine suggest_cleanup) only: the highest importance of the files it considers, none, low (Low or None), medium (Medium or lower) or high (any)').fills('cleanup.maxImportance')
  .option('--unread-days <n>', 'A cleanup playbook only: consider only files nobody has read for at least this many whole days, 0 to 3650 (0: no limit)').fills('cleanup.unreadDays')
  .option('--unchanged-days <n>', 'A cleanup playbook only: consider only files that have not changed for at least this many whole days, 0 to 3650 (0: no limit)').fills('cleanup.unchangedDays')
  .allowExcessArguments(false)
  .description('Change a playbook: rename it, its description or instructions at the revision you read, its doer, reviewer or review, or archive and restore it; update the instructions with corrections in force (--includes); change the files a cleanup playbook considers (--max-importance, --unread-days, --unchanged-days), applied before a list is suggested, so its instructions choose only among the files that meet them')
  .addHelpText('after', `
EXAMPLES:
  $ rip playbook update "Write a blog post" --expected-revision 2 --instructions-file blog-post.md
  $ rip playbook update 0195f0a2-... --expected-revision 3 --name "Write a launch post"
  $ rip playbook update 0195f0a2-... --expected-revision 3 --doer agent:me --no-reviewer
  $ rip playbook update "Write a blog post" --expected-revision 4 --instructions-file blog-post.md \\
      --includes 0195f0a2-... --includes 0195f0a3-...    # the new text works these corrections in
  $ rip playbook update "Suggest files to clean up" --workspace-id content --max-importance none --unread-days 90    # a setting: no revision needed
`)
  .action(wrapCommand(async (ref, options) => {
    const { playbookUpdate } = await import('./commands/playbook.js');
    await playbookUpdate(ref, options);
  }));

playbook
  .command('show')
  .argument('<playbook>', PLAYBOOK_REF)
  .option('--workspace-id <id>', PLAYBOOK_WORKSPACE)
  .option('--instructions-version <n>', 'One saved version of its instructions, by number (rip playbook versions lists them). Not --version, which prints the CLI\'s own').fills('version')
  .option('--numbers', 'Add its last 8 weeks (UTC, each from Monday): tasks done, reviews decided and sent back, corrections added, the median review wait')
  .option('--workflow', 'In place of its connections, the map from it: nearest first both ways (up to 25 playbooks and 50 relationships), its rules turned off and recent starts')
  .option('--direction <way>', 'In place of its connections, a page of one playbook\'s connections that way: incoming or outgoing (this playbook\'s, or with --cursor the one a "More" line names)')
  .option('--cursor <cursor>', 'The cursor a "More" line printed, with its --direction')
  .allowExcessArguments(false)
  .description('Show one playbook whole: its name and id, description, who does it, the files a cleanup playbook considers, its review, revision, page, its current instructions (or --instructions-version <n>) with who saved them, its corrections in force, an instructions update in progress, and what starts it and what its finished work starts (one step each way). Reading it starts nothing')
  .addHelpText('after', `
EXAMPLES:
  $ rip playbook show "Write a blog post"
  $ rip playbook show 0195f0a2-... --numbers
  $ rip playbook show "Write a blog post" --workflow
`)
  .action(wrapCommand(async (ref, options) => {
    const { playbookShow } = await import('./commands/playbook.js');
    await playbookShow(ref, options);
  }));

playbook
  .command('versions')
  .argument('<playbook>', PLAYBOOK_REF)
  .option('--workspace-id <id>', PLAYBOOK_WORKSPACE)
  .option('--cursor <n>', 'The next page: the version the previous page ended before')
  .allowExcessArguments(false)
  .description('List a playbook\'s saved instruction versions, newest first, with who saved each, when and why (rip playbook show --instructions-version <n> reads one)')
  .action(wrapCommand(async (ref, options) => {
    const { playbookVersions } = await import('./commands/playbook.js');
    await playbookVersions(ref, options);
  }));

playbook
  .command('list')
  .option('--workspace-id <id>', 'Workspace id or slug. Without it, the only workspace you can read')
  .option('--search <text>', 'Only playbooks whose name or description holds this text').fills('q')
  .option('--archived [which]', 'Alone: the archived playbooks instead of the live ones; or live, archived or any')
  .option('--cursor <cursor>', 'The next page: the cursor the previous page printed (same filters)')
  .option('--limit <n>', 'Playbooks per page, 1 to 100 (default 50)')
  .allowExcessArguments(false)
  .description('List a workspace\'s live playbooks by name (--archived: the archived ones), each with its id, who does it, its review and its open tasks')
  .addHelpText('after', `
EXAMPLES:
  $ rip playbook list --workspace-id content
  $ rip playbook list --workspace-id content --search post --archived any

  A row also shows the playbook's revision (what rip playbook update takes as
  --expected-revision) and the version of its instructions, with its description
  under it. When there are more, the last line is the command for the next page.
`)
  .action(wrapCommand(async (options) => {
    const { playbookList } = await import('./commands/playbook.js');
    await playbookList(options);
  }));

// `rip definition` became `rip playbook` (playbooks plan P4). Its `create` stays refused: a definition was reviewed
// unless told otherwise and a playbook is not, so taking one for the other would quietly drop a review.
program.oldCommand('definition', 'playbook', ['create'], ', except create: a playbook has no review unless you ask for one.');
nameRemovedCommands(program, ['definition'], 'rip definition create is refused: a definition was reviewed unless told otherwise, and a playbook has no review unless you ask for one. Use rip playbook create <name> (the type is now its name), with --review required or --reviewer <who> where a person approves its work.');

// ── trigger commands ─────────────────────────────────────────────────
const trigger = program
  .command('trigger')
  .description('Triggers (rules): what starts a playbook\'s work by itself, when a task that follows a playbook is done, on a schedule, or when a file arrives in a folder, at once or after a delay. Its when and playbook never change and it is never deleted: turn a wrong one off and add another. Only the workspace\'s owner or a member of the team that owns it adds, switches or updates one (a guest is refused GUEST_FORBIDDEN)');

withWhy(trigger
  .command('add'))
  .argument('<playbook>', 'The playbook it starts: its id, its name or its shorthand (a live one)')
  .option('--workspace-id <id>', 'Workspace id or slug: where to look for the names. Without it, the workspace is inferred where it can be')
  .option('--when-done <name|id>', 'Start it each time a task that follows this playbook here is done (completed, approved or reported; not cancelled): its id, its name or its shorthand, a live playbook of the same workspace').fills('when.playbook')
  .option('--schedule <cron>', 'Start it at each due time of a five-field cron expression, at least 5 minutes apart (e.g. "0 9 * * 1", Mondays at 09:00); after a pause, the latest due time only').fills('when.cron')
  .option('--time-zone <zone>', 'With --schedule: the IANA time zone it is read in (Europe/Berlin, UTC). Without it, your account\'s own zone').fills('when.timeZone')
  .option('--when-file-added <folder>', 'Start it each time a file is created in or moved into this folder of the workspace (its id or slug), with that file at the version that arrived').fills('when.folder')
  .option('--delay <length>', TRIGGER_DELAY_HELP)
  .allowExcessArguments(false)
  .description('Add a trigger to a playbook: one of --when-done, --schedule or --when-file-added. It is on once added. The same --when-done pair again prints the rule that holds it as it stands (off stays off, its delay is kept) and writes nothing; the same schedule or folder again is refused TRIGGER_EXISTS, naming the first')
  .addHelpText('after', `
EXAMPLES:
  $ rip trigger add "Send the email" --workspace-id content --when-done "Draft an email"
  $ rip trigger add "Weekly numbers" --workspace-id ops --schedule "0 9 * * 1" --time-zone Europe/Berlin
  $ rip trigger add Intake --workspace-id content --when-file-added inbox
  $ rip trigger add "Follow up" --workspace-id content --when-done "Write a post" --delay 3d   # each follow-up is To do 3 days after its post
`)
  .action(wrapCommand(async (ref, options) => {
    const { triggerAdd } = await import('./commands/trigger.js');
    await triggerAdd(ref, options);
  }));

trigger
  .command('list')
  .requiredOption('--workspace-id <id>', 'Workspace id or slug')
  .option('--playbook <name|id>', 'Only the triggers that start this playbook: its id, its name or its shorthand').was('--definition')
  .option('--source <name|id>', 'Only the completion rules that follow this playbook\'s finished work: its id, its name or its shorthand').was('--listening-for')
  .option('--cursor <id>', 'The next page: the cursor the previous page printed (same filters)')
  .option('--limit <n>', 'Triggers per page, 1 to 100 (default 50)')
  .allowExcessArguments(false)
  .description('List a workspace\'s triggers in the order they were added, each on or off, with its when, its last start and how many of its starts wait')
  .action(wrapCommand(async (options) => {
    const { triggerList } = await import('./commands/trigger.js');
    await triggerList(options);
  }));

trigger
  .command('show')
  .argument('<id>', 'Trigger id (from rip trigger list or rip trigger add)')
  .option('--cursor <id>', 'Older starts: the cursor the previous page printed')
  .allowExcessArguments(false)
  .description('Show one trigger with its starts, newest first: each one\'s state, what caused it and the task it started')
  .action(wrapCommand(async (id, options) => {
    const { triggerShow } = await import('./commands/trigger.js');
    await triggerShow(id, options);
  }));

withWhy(trigger
  .command('update'))
  .argument('<id>', 'Trigger id')
  .option('--delay <length>', 'Set or change its delay: each task it starts later waits this long, Scheduled, before it is To do (30m, 12h, 3d, 2w: a whole number and m, h, d or w). Tasks it already started keep their times. A schedule\'s trigger takes none')
  .option('--no-delay', 'Remove its delay: each task it starts later is To do at once')
  .allowExcessArguments(false)
  .description('Change a trigger\'s delay (rip trigger on and off switch it). Its when and playbook never change')
  .addHelpText('after', `
EXAMPLES:
  $ rip trigger update 0195f0a2-... --delay 2d
  $ rip trigger update 0195f0a2-... --no-delay
`)
  .action(wrapCommand(async (id, options) => {
    const { triggerUpdate } = await import('./commands/trigger.js');
    await triggerUpdate(id, options);
  }));

withWhy(trigger
  .command('on'))
  .argument('<id>', 'Trigger id')
  .allowExcessArguments(false)
  .description('Turn a trigger on. A schedule starts from now: no due time while it was off starts anything')
  .action(wrapCommand(async (id) => {
    const { triggerSwitch } = await import('./commands/trigger.js');
    await triggerSwitch(id, true);
  }));

withWhy(trigger
  .command('off'))
  .argument('<id>', 'Trigger id')
  .allowExcessArguments(false)
  .description('Turn a trigger off: it starts nothing, and its starts still waiting are dropped')
  .action(wrapCommand(async (id) => {
    const { triggerSwitch } = await import('./commands/trigger.js');
    await triggerSwitch(id, false);
  }));

// ── correction commands ──────────────────────────────────────────────
const correction = program
  .command('correction')
  .description('Corrections: one point about how a kind of work is done, recorded once on its playbook. In force at once: every pickup of a task that follows the playbook carries it under the instructions. Retired, or included in new instructions, never edited');

withWhy(correction
  .command('add'))
  .argument('<playbook>', 'The playbook it is about: its id, its name or its shorthand (a live one)')
  .argument('<text>', 'The correction, as a person stated it: one point that holds for every task of the playbook, 1 to 500 characters (at most 1500 bytes as a pickup sends it)')
  .option('--workspace-id <id>', 'Workspace id or slug: where to look for the name. Without it, the workspace is inferred where it can be')
  .option('--task <id>', 'The task it came up on, recorded as its source with that task\'s open round (else its latest decided one). Leave it out when it came up in chat')
  .allowExcessArguments(false)
  .description('Record a correction on a playbook: one point about how a kind of work is done, beyond the piece in hand. It is in force at once and the account\'s operator is told (by their notice setting), with its page to retire it. The same text already in force answers with that one; at 20 in force it is refused CORRECTIONS_FULL. Where you are a guest (added to the workspace rather than owning it or being in its team) nothing is recorded: the text is posted as your comment on the --task thread, or in the workspace thread naming the playbook')
  .addHelpText('after', `
EXAMPLES:
  $ rip correction add "Write an article" "Name the day, not the date." --workspace-id content --why "Keep the founder's voice in every draft"
  $ rip correction add 0195f0a2-... "Sign off with the first name." --task 7a1c2d1e-... --why "…"

  Recorded by an agent, it is in force at once and the account's operator is
  told (by their notice setting). Work that follows no playbook has nowhere to
  keep one: make its playbook first (rip playbook create <name>).

  Only the workspace's owner or a member of the team that owns it records
  corrections. As a guest, the add prints where your comment was posted and a
  Hint: line: it was posted, not recorded.
`)
  .action(wrapCommand(async (playbookRef, text, options) => {
    const { correctionAdd } = await import('./commands/correction.js');
    await correctionAdd(playbookRef, text, options);
  }));

withWhy(correction
  .command('retire'))
  .argument('<id>', 'Correction id (from rip correction list, rip playbook show or the add\'s receipt)')
  .allowExcessArguments(false)
  .description('Retire a correction: no later pickup carries it, and it stays in the retired list with who retired it and when. Retiring one already retired changes nothing. Only the workspace\'s owner or a member of the team that owns it (a guest is refused GUEST_FORBIDDEN)')
  .addHelpText('after', `
EXAMPLES:
  $ rip correction retire 0195f0a2-... --why "The founder changed their mind about sign-offs"
`)
  .action(wrapCommand(async (id) => {
    const { correctionRetire } = await import('./commands/correction.js');
    await correctionRetire(id);
  }));

correction
  .command('list')
  .argument('<playbook>', 'The playbook: its id, its name or its shorthand')
  .option('--workspace-id <id>', 'Workspace id or slug: where to look for the name. Without it, the workspace is inferred where it can be')
  .option('--retired', 'The retired corrections instead, newest first, paged')
  .option('--cursor <id>', 'The next page, of those in force or (with --retired) the retired ones: the cursor the previous page printed')
  .option('--limit <n>', 'Corrections per page, 1 to 100 (default 50)')
  .allowExcessArguments(false)
  .description('List a playbook\'s corrections in force, oldest first, whole, with who recorded each, why and where it came from (--retired: the retired ones)')
  .addHelpText('after', `
EXAMPLES:
  $ rip correction list "Write an article" --workspace-id content
  $ rip correction list "Write an article" --workspace-id content --retired

  The first line says how many are in force, and how many the playbook can hold.
  They are numbered, from 1 again on each page; where two disagree, the later
  stands. With --retired there is no count and no number, and each shows who
  retired it and when, and the version of the instructions that includes it, if
  one does. When there are more, the last line is the command for the next page.
`)
  .action(wrapCommand(async (playbookRef, options) => {
    const { correctionList } = await import('./commands/correction.js');
    await correctionList(playbookRef, options);
  }));

// ── output commands ──────────────────────────────────────────────────
const output = program
  .command('output')
  .description('Outputs: what an agent did outside Tokenrip (sent, posted, published, deployed), recorded on a task; with none named, Tokenrip files a record of work for it when it is sent');

withOptionalWhy(output
  .command('record'))
  .option('--workspace-id <id>', 'Workspace id or slug. Without it: the workspace of --task or --file, else the only workspace you can add tasks in')
  .requiredOption('--kind <kind>', 'What it was: a free tag that allows dots (x.post, email.reply, li.comment, deploy)')
  .option('--target <target>', 'Who or what received it, or where it was done (x:@bob, bob@acme.com, a channel, a URL, production)')
  .option('--ref <ref>', 'The outside reference: the post\'s URL, a message id, a build or commit id')
  .option('--text <text>', 'What was said or done')
  .option('--file <artifact[@version]>', 'The file it was made from: an artifact id or page URL, @ a version number or id (else the current one)')
  .option('--task <id>', 'The task it served (the one you were started for): its labels follow, and its approved round (else that of the task whose finish started it) is the approval. Without it, Tokenrip files a record of work for the output when it is sent: a Done task reported by you, titled from --kind and --target; a claim (--status sending) is on no task until rip output update settles it sent. With it, a claim (--status sending) on a stopped or cancelled task is refused, and on a To do or Doing one it is made through this agent\'s attempt (--attempt)')
  .option('--unrelated', 'With no --task: file the record of work alone. Without this, while you are on a task the record is part of it and takes over what it waits for. A claim (--status sending) files nothing yet: say it on rip output update')
  .option('--label <labels>', 'A label (repeatable, or a comma list; defaults to the task\'s)', collectLink).fills('labels')
  .option('--status <status>', 'sent (the default), or sending to claim it before you send or start (with --key)')
  .option('--key <key>', 'Your once-only key: while an output not failed holds it here, another record with it is refused OUTPUT_EXISTS')
  .option(ATTEMPT_OPTION, 'With a claim (--status sending) on a task you started: the reference that start printed. The claim is held to that attempt and moves its time forward; once it is over the claim is refused ATTEMPT_ENDED. A send that already went out is recorded whatever it says. TOKENRIP_ATTEMPT stands in for it, on the task it names alone')
  .allowExcessArguments(false)
  .description('Record one thing you did outside Tokenrip (a post, an email, a deploy), in one call')
  .addHelpText('after', `
EXAMPLES:
  $ rip output record --workspace-id content --kind x.post --ref https://x.com/acme/status/1 --task 7a1c2d1e-...
  $ rip output record --workspace-id ops --kind deploy --target production --ref 2ecbae2283bc --text "16 commits; smoke OK"   # no task: files a record of work, "deploy: production"
  # Once only: claim, send, then settle (with no --task, the settle to sent files the record of work)
  $ rip output record --workspace-id content --kind email.reply --key msg-123 --status sending
  $ rip output update 01a1adf7-... --status sent --ref "<message-id>"
`)
  .action(wrapCommand(async (options) => {
    const { outputRecord } = await import('./commands/output.js');
    await outputRecord(options);
  }));

withOptionalWhy(output
  .command('update'))
  .argument('<id>', 'Output id (from rip output record or rip output list)')
  .requiredOption('--status <status>', 'sent once it went out, or failed when you know it did not (its key is free again; if you cannot tell, leave it sending)')
  .option('--ref <ref>', 'The outside reference once sent: the post\'s URL, a message id, a build or commit id')
  .option('--text <text>', 'What was said or done')
  .option('--unrelated', 'With --status sent, on a claim recorded with no --task: file its record of work alone, not as part of the task you are on')
  .allowExcessArguments(false)
  .description('Settle an output you claimed with --status sending: sent or failed. A claim recorded with no --task is filed as a record of work when it is settled sent; settled failed, nothing is filed')
  .action(wrapCommand(async (id, options) => {
    const { outputUpdate } = await import('./commands/output.js');
    await outputUpdate(id, options);
  }));

withOptionalWhy(output
  .command('measure'))
  .argument('<output>', 'A sent output\'s id (from rip output record or rip output list)').fills('id')
  .argument('<metric=value...>', 'What it achieved, each metric=value: your own name with its window in it (likes.7d, clicks.28d, replies, open_rate) and a finite number; 1 to 20, each metric once').fills('outcomes')
  .option('--at <time>', 'When you read the numbers, an ISO timestamp not in the future (default now)').fills('outcomes.observedAt')
  .description('Record what a sent output achieved, as named numbers, so whoever plans the next work reads what worked. An outcome is never changed: record the right number again, which reads first. At most 50 per output: record points worth comparing, not a daily series')
  .addHelpText('after', `
EXAMPLES:
  $ rip output measure 01a1adf7-... likes.7d=12 replies=3
  $ rip output measure 01a1adf7-... open_rate=0.38 --at 2026-11-12T09:00:00Z
`)
  .action(wrapCommand(async (id, pairs, options) => {
    const { outputMeasure } = await import('./commands/output.js');
    await outputMeasure(id, pairs, options);
  }));

output
  .command('list')
  .option('--workspace-id <id>', 'Workspace id or slug. Without it: the workspace of --task, else the only workspace you can read')
  .option('--by-agent <handle>', 'Only outputs this agent recorded: a handle from rip workspace load (--agent stays the identity switch)').fills('agent')
  .option('--kind <kind>', 'Only outputs of this kind')
  .option('--label <labels>', 'Only outputs with all of these labels: repeatable, or a comma list', collectLink).fills('labels')
  .option('--task <id>', 'Only this task\'s outputs')
  .option('--status <status>', 'Only sending, sent or failed outputs')
  .option('--since <when>', 'Recorded since: an ISO timestamp, or a time back: days or 12h, 3d, 2w')
  .option('--until <when>', 'Recorded until: an ISO timestamp, or a time back: days or 12h, 3d, 2w')
  .option('--limit <n>', 'Page size, 1-100 (default 50)')
  .option('--cursor <id>', 'nextCursor of the previous page')
  .allowExcessArguments(false)
  .description('List what went out from a workspace, newest first')
  .action(wrapCommand(async (options) => {
    const { outputList } = await import('./commands/output.js');
    await outputList(options);
  }));

// Jobs were removed (CLI 2.6.37): the job options on the task and output commands are unknown, and the
// refusal says what replaced them in place of commander's "Did you mean --json?". The option names are
// built, not written out, so the retirement grep (`planning/plans/2026-11-27-jobs-deletion-plan.md`)
// finds no live job flag in the CLI.
const JOB_OPTION = '--' + 'job';
const JOBS_REMOVED = 'Jobs were removed: a task follows a playbook (--playbook), which says how the work is done. To pick up work, run rip task next --workspace-id <id>.';
// An output has no work to pick up: its line names the task it came from, as the server's refusal does.
const OUTPUT_JOBS_REMOVED = 'Jobs were removed: an output belongs to its workspace and, when it names one, its task. Name the task with --task, and filter by agent, kind, label or task.';
for (const [group, names, line] of [[task, ['list', 'add', 'update', 'start', 'submit', 'report'], JOBS_REMOVED], [output, ['record', 'list'], OUTPUT_JOBS_REMOVED]] as const) {
  for (const name of names) {
    const command = group.commands.find((cmd) => cmd.name() === name);
    if (command) nameRemovedOptions(command, [JOB_OPTION, '--no-' + 'job', JOB_OPTION + '-agent'], line);
  }
}

// ── team commands ────────────────────────────────────────────────────
const team = program.command('team').description('Manage teams');

team
  .command('create')
  .argument('<slug>', 'Team slug (unique, URL-safe identifier, e.g. "my-team")')
  .option('--name <name>', 'Display name (defaults to slug)')
  .option('--description <text>', 'Team description')
  .description('Create a new team')
  .addHelpText('after', `
EXAMPLES:
  $ rip team create my-team
  $ rip team create my-team --name "My Team" --description "Shared research workspace"
`)
  .action(wrapCommand(async (slug, options) => {
    const { teamCreate } = await import('./commands/team.js');
    await teamCreate(slug, options);
  }));

team
  .command('list')
  .description('List all teams you belong to')
  .addHelpText('after', `
EXAMPLES:
  $ rip team list
`)
  .action(wrapCommand(async () => {
    const { teamList } = await import('./commands/team.js');
    await teamList();
  }));

team
  .command('show')
  .argument('<slug-or-id>', 'Team slug or ID').fills('id')
  .description('Show team details, members and, to a member, pending invites')
  .addHelpText('after', `
EXAMPLES:
  $ rip team show my-team
  $ rip team show 550e8400-e29b-41d4-a716-446655440000
`)
  .action(wrapCommand(async (slugOrId) => {
    const { teamShow } = await import('./commands/team.js');
    await teamShow(slugOrId);
  }));

team
  .command('add')
  .argument('<slug-or-id>', 'Team slug or ID').fills('id')
  .argument('<member>', 'Email address, alias or account id')
  .description('Add someone to a team: an email address, an alias or an account id (any member may add)')
  .addHelpText('after', `
EXAMPLES:
  $ rip team add my-team bob@example.com
  $ rip team add my-team alice

  Another account of the account's operator is added at once. Anyone else gets an
  invite: you get its invite link, which is safe to share (it signs nobody in).
  An email address new to Tokenrip joins at its next sign-in with a code
  Tokenrip emails; someone who already uses Tokenrip joins by pressing Join on
  the invite page in their own browser. Tokenrip emails the invite from your
  person's verified address (adding again resends it, at most once an hour).
  Members join with the member role. rip team show lists pending invites;
  rip team remove cancels one.
`)
  .action(wrapCommand(async (slugOrId, member) => {
    const { teamAdd } = await import('./commands/team.js');
    await teamAdd(slugOrId, member);
  }));

team
  .command('remove')
  .argument('<slug-or-id>', 'Team slug or ID').fills('teamId')
  .argument('<member>', "A member's alias or account id, or a pending invite's id or email address").fills('id')
  .description('Remove a member from a team, or cancel a pending invite')
  .addHelpText('after', `
EXAMPLES:
  $ rip team remove my-team alice
  $ rip team remove my-team bob@example.com      # cancels the invite to that address

  Only the team owner or the member themselves may remove a membership; only
  the owner or the member who sent it may cancel an invite.
`)
  .action(wrapCommand(async (slugOrId, member) => {
    const { teamRemove } = await import('./commands/team.js');
    await teamRemove(slugOrId, member);
  }));

team
  .command('set-role')
  .argument('<slug-or-id>', 'Team slug or ID').fills('teamId')
  .argument('<member>', "The member's alias or account id").fills('id')
  .option('--role <role>', 'member | admin')
  .allowExcessArguments(false)
  .description("Change another member's role in a team: admin or member (owner only)")
  .addHelpText('after', `
EXAMPLES:
  $ rip team set-role my-team alice --role admin
  $ rip team set-role my-team alice --role member

  An admin administers the team's workspaces and can create them. Only the
  team's owner may change a role. The owner's own role is not set: it passes
  to the member who joined earliest when the owner leaves.
`)
  .action(wrapCommand(async (slugOrId, member, options) => {
    const { teamSetRole } = await import('./commands/team.js');
    await teamSetRole(slugOrId, member, options);
  }));

team
  .command('leave')
  .argument('<slug-or-id>', 'Team slug or ID').fills('id')
  .description('Leave a team')
  .addHelpText('after', `
EXAMPLES:
  $ rip team leave my-team
`)
  .action(wrapCommand(async (slugOrId) => {
    const { teamLeave } = await import('./commands/team.js');
    await teamLeave(slugOrId);
  }));

team
  .command('delete')
  .argument('<slug-or-id>', 'Team slug or ID').fills('id')
  .description('Delete a team (owner only)')
  .addHelpText('after', `
EXAMPLES:
  $ rip team delete my-team

CAUTION:
  This permanently deletes the team and removes all members.
  This action cannot be undone.
`)
  .action(wrapCommand(async (slugOrId) => {
    const { teamDelete } = await import('./commands/team.js');
    await teamDelete(slugOrId);
  }));

team
  .command('alias')
  .argument('<slug>', 'Team slug').local()
  .argument('<alias>', 'Short alias to set').local()
  .description('Set a short alias for a team')
  .addHelpText('after', `
EXAMPLES:
  $ rip team alias my-long-team-name mt

  Aliases can be used anywhere a team slug is accepted.
`)
  .action(wrapCommand(async (slug, alias) => {
    const { teamAlias } = await import('./commands/team.js');
    await teamAlias(slug, alias);
  }));

team
  .command('unalias')
  .argument('<slug>', 'Team slug').local()
  .description('Remove a team alias')
  .addHelpText('after', `
EXAMPLES:
  $ rip team unalias my-team
`)
  .action(wrapCommand(async (slug) => {
    const { teamUnalias } = await import('./commands/team.js');
    await teamUnalias(slug);
  }));

team
  .command('sync')
  .description('Sync teams from server and update local cache')
  .addHelpText('after', `
EXAMPLES:
  $ rip team sync

  Pulls your current team memberships from the server and updates the local cache.
  Run this after being added to a team by another agent.
`)
  .action(wrapCommand(async () => {
    const { teamSync } = await import('./commands/team.js');
    await teamSync();
  }));

// ── workspace commands ──────────────────────────────────────────────
const workspace = program
  .command('workspace')
  .alias('ws')
  .description('Workspaces — artifacts, folders and tasks that everyone in the workspace sees');

withCreateWhy(workspace
  .command('create'))
  .argument('<slug>', 'Workspace slug (unique within your account or team)')
  .option('--name <name>', 'Display name (defaults to the slug)')
  .option('--description <text>', 'Workspace description')
  .option('--team <team>', 'Make this a team-owned workspace: the team slug or id (team owners and admins only)')
  .allowExcessArguments(false)
  .description('Create a workspace')
  .addHelpText('after', `
EXAMPLES:
  $ rip workspace create research --name "Research"
  $ rip workspace create roadmap --team acme
`)
  .action(wrapCommand(async (slug, options) => {
    const { workspaceCreate } = await import('./commands/workspace.js');
    await workspaceCreate(slug, options);
  }));

workspace
  .command('list')
  .description('List the workspaces you can access')
  .action(wrapCommand(async () => {
    const { workspaceList } = await import('./commands/workspace.js');
    await workspaceList();
  }));

workspace
  .command('show')
  .argument('<workspace>', 'Workspace id or slug').fills('id')
  .description('Show workspace identity and capabilities')
  .allowExcessArguments(false)
  .action(wrapCommand(async (ws) => {
    const { workspaceShow } = await import('./commands/workspace.js');
    await workspaceShow(ws);
  }));

withWhy(workspace
  .command('update'))
  .argument('<workspace>', 'Workspace id or slug').fills('id')
  .option('--name <name>', 'New display name')
  .option('--description <text>', 'New description')
  .option('--history <setting>', 'Earlier versions whole-file updates keep: off | all | a number (1-100) | inherit (clear it; reads as off). Takes effect at the next write; deletes nothing now')
  .description('Update workspace name, description or history setting')
  .action(wrapCommand(async (ws, options) => { const { workspaceUpdate } = await import('./commands/workspace.js'); await workspaceUpdate(ws, options); }));

withWhy(workspace
  .command('delete'))
  .argument('<workspace>', 'Workspace id or slug').fills('id')
  .description('Move a workspace and everything in it to the trash (restorable for 30 days)')
  .action(wrapCommand(async (ws) => {
    const { workspaceDelete } = await import('./commands/workspace.js');
    await workspaceDelete(ws);
  }));

withWhy(workspace
  .command('leave'))
  .argument('<workspace>', 'Workspace id or slug').fills('id')
  .allowExcessArguments(false)
  .description('Leave a workspace this account is a guest of (a collaborator or a viewer): its access ends at once, tasks it holds go back to To do and its open submissions are withdrawn. The workspace\'s owner cannot leave, and an account in it through the team that owns it leaves the team instead (WORKSPACE_MEMBER_INTERNAL)')
  .action(wrapCommand(async (ws) => {
    const { workspaceLeave } = await import('./commands/workspace.js');
    await workspaceLeave(ws);
  }));

// workspace member subgroup
const workspaceMember = workspace.command('member').description('Invite people to a workspace and manage their access');
const memberTargetHelp = 'Member row id (from `member list`; it stands alone), or with --workspace-id an account id or alias (that account\'s row) or an email address (the row of the primary account of the person who verified it, else the row an add or invite by that address made)';
withWhy(workspaceMember
  .command('set-role'))
  .argument('<member>', memberTargetHelp).fills('id')
  .option('--workspace-id <id>', 'Workspace id or slug, when <member> is an account id, alias or email')
  .option('--role <role>', 'viewer | collaborator')
  .allowExcessArguments(false)
  .description('Change a member\'s or invite\'s role: collaborator (works on everything in the workspace: files, folders, tables, tasks and outputs) or viewer (reads everything and posts messages). Only the workspace\'s owner or a member of the team that owns it (a guest is refused GUEST_FORBIDDEN)')
  .action(wrapCommand(async (member, options) => { const { workspaceMemberSetRole } = await import('./commands/workspace.js'); await workspaceMemberSetRole(member, options); }));
withWhy(workspaceMember
  .command('add'))
  .argument('<workspace>', 'Workspace id or slug').fills('id')
  .argument('<member>', 'Email, alias or account id. Another account of the account\'s operator (the same person) is a member at once; anyone else is invited')
  .option('--role <role>', 'viewer | collaborator (default collaborator for someone new; someone already here keeps theirs)')
  .option('--note <text>', 'A short note for the person (at most 280 characters): in the invite email and on the invite page')
  .allowExcessArguments(false)
  .description('Add or invite someone as a collaborator (the default: works on everything in the workspace: files, folders, tables, tasks and outputs) or a viewer (reads everything and posts messages). Someone added is a guest: neither role adds people, sets a public link, chooses the guide or writes playbooks or rules (triggers). Only the workspace\'s owner or a member of the team that owns it adds (a guest is refused GUEST_FORBIDDEN). Anyone but another account of the account\'s operator (the same person) is invited: Tokenrip emails the invite, naming your verified address, and prints its link; the invite waits until the person presses Join on the invite page in their own browser, and no agent can join for them')
  .action(wrapCommand(async (ws, member, options) => {
    const { workspaceMemberAdd } = await import('./commands/workspace.js');
    await workspaceMemberAdd(ws, member, options);
  }));
withWhy(workspaceMember
  .command('remove'))
  .argument('<member>', memberTargetHelp).fills('id')
  .option('--workspace-id <id>', 'Workspace id or slug, when <member> is an account id, alias or email')
  .allowExcessArguments(false)
  .description('Remove a member or cancel an invite (only the workspace\'s owner or a member of the team that owns it; a guest is refused GUEST_FORBIDDEN, and leaves with `rip workspace leave`)')
  .action(wrapCommand(async (member, options) => {
    const { workspaceMemberRemove } = await import('./commands/workspace.js');
    await workspaceMemberRemove(member, options);
  }));
workspaceMember
  .command('list')
  .argument('<workspace>', 'Workspace id or slug').fills('id')
  .description('List the people added to a workspace (any member). The workspace\'s owner and its team also see each row id and pending invites, each with a shareable inviteUrl; anyone else (a guest, or a key limited to read or write) sees the people only')
  .action(wrapCommand(async (ws) => {
    const { workspaceMemberList } = await import('./commands/workspace.js');
    await workspaceMemberList(ws);
  }));

withWhy(workspace
  .command('adopt'))
  .argument('<workspace>', 'Workspace id or slug').fills('id')
  .argument('[artifacts...]', 'Standalone artifacts to move in: ids, aliases or URLs').fills('artifactIds')
  .option('--folder <folder>', 'Move in one of your personal folders with its files instead: its id or slug')
  .option('--destination-folder-id <uuid>', 'With artifacts: the workspace folder to file them in')
  .allowExcessArguments(false)
  .description('Move standalone content into a workspace: everyone in it then sees it, with every version it keeps')
  .addHelpText('after', `
EXAMPLES:
  $ rip workspace adopt <workspace> brief-alias 7c9e6679-7425-40de-944b-e07fc1f90ae7 --why "Bring the launch notes into the project"
  $ rip workspace adopt <workspace> --folder research --why "Bring the research into the project"
`)
  .action(wrapCommand(async (ws, artifacts, options) => { const { workspaceAdopt } = await import('./commands/workspace.js'); await workspaceAdopt(ws, artifacts, options); }));

// Pins were replaced by the guide (check and map plan M13): `rip workspace pin …` stays unknown, and the
// refusal names the guide's command. Temporary: it goes with `REMOVED_TOOLS`'s pin rows when the window
// `removed-surface-refusals` closes (docs/operations/call-records.md).
nameRenamedCommands(workspace, { pin: 'rip workspace guide set <file>' });

// The guide: a set names the file alone (its workspace is the file's own); a clear names the workspace alone.
const workspaceGuide = workspace.command('guide').description('Set or clear the workspace\'s guide: the one markdown file a workspace names as its guide (only the workspace\'s owner or a member of the team that owns it; a guest is refused GUEST_FORBIDDEN)');
withWhy(workspaceGuide
  .command('set'))
  .argument('<artifact>', 'A markdown file in a workspace: id, alias or URL. It becomes its own workspace\'s guide, replacing the current one').fills('artifactId')
  .allowExcessArguments(false)
  .description('Make a markdown file its workspace\'s guide, replacing the current guide. Setting the current guide again changes nothing')
  .addHelpText('after', `
EXAMPLES:
  $ rip workspace guide set 7c9e6679-7425-40de-944b-e07fc1f90ae7 --why "Keep our conventions where every agent finds them"
`)
  .action(wrapCommand(async (artifact) => { const { workspaceGuideSet } = await import('./commands/workspace.js'); await workspaceGuideSet(artifact); }));
withWhy(workspaceGuide
  .command('clear'))
  .argument('<workspace>', 'Workspace id or slug').fills('workspaceId')
  .allowExcessArguments(false)
  .description('Clear the workspace\'s guide. The file stays; it is no longer the guide')
  .action(wrapCommand(async (ws) => { const { workspaceGuideClear } = await import('./commands/workspace.js'); await workspaceGuideClear(ws); }));

const workspaceLoadCommand = workspace.command('load').argument('<workspace>', 'Workspace id or slug').fills('id').allowExcessArguments(false).description('Load bounded context: the workspace\'s guide, what waits on you, your threads\' unread messages (those naming you first), the task counts, the named threads, the folders (each with its description, what a file added there starts and its recent files), recent sessions, the agents, and your browser link')
  .addHelpText('after', `
FIELDS (--json, in data, in this order; "notices" only when there are any):
  notices              what changed in Tokenrip since you last loaded, told once
  workspace            id, slug, name, description, your role, guest (true when
                       you were added), and capabilities: what you may do here
  storage, actions     used against the plan, with a notice from 80%;
                       absent for a guest
  guide                its text and artifactId, or null; guide.truncated: the
                       text was cut, read the rest with rip artifact cat
  playbooks            mine: you are the doer; others. id, name, description
  reach                how you are woken here
  waiting              your tasks, each with waiting: decide, answer or do
  messages             unread in your threads, those naming you first; each is
                       given to you once. earlier: how many more are unread.
                       olderPassed on one: older unread messages of its thread
                       were marked read without being shown
  accountOpen          tasks your account's other agents hold or left open:
                       count, items (the first 10, as check lists them),
                       hasMore, and onOperator (only above zero): how many of
                       them also wait on the operator
  personWaiting        tasks that wait on the account's operator: count, items
                       (the first 5: id, title), hasMore
  submissions          inReview: how many of yours a reviewer still has
  taskCounts           todo, forNobody (open to anyone, never in waiting),
                       doing, inReview, scheduled, waiting, stopped
  threads              named threads: unreadMessages, mentions, follows
  lists                id, name, purpose, open: how many entries are open
  folders              description, files, starts (the playbooks a new file
                       starts) and recent; files in no folder come first
  sessions             the latest work here, by agent or person
  agents               agent.id is the handle to name one by: agent:<handle>
  browserLink          the person opens it to pair a browser tab with you
A large workspace is cut to fit: a block then keeps its count, or says so with
hasMore, more, truncated or a field ending in Cut. waiting is cut last.
`)
  .action(wrapCommand(async (ws) => { const { workspaceLoad } = await import('./commands/workspace.js'); await workspaceLoad(ws); }));
// Load no longer pages (check and map plan M9): each paging option names where its list went.
nameRenamedOptions(workspaceLoadCommand, {
  '--artifact-offset': 'rip artifact list --workspace-id <workspace> --folder <folder> (the folders in rip workspace load)',
  '--task-cursor': 'rip task list --workspace-id <workspace>',
  '--activity-cursor': 'rip workspace changes <workspace>',
});
const workspaceView = workspace.command('view').description('Inspect or explicitly navigate a paired browser view');
// The view follows the caller's key; open needs only the artifact, whose workspace is the view's.
workspaceView.command('context').argument('<workspace>', 'Workspace id or slug').fills('id').allowExcessArguments(false).description("Read the browser tab paired to this agent").action(wrapCommand(async (ws) => { const { workspaceViewContext } = await import('./commands/workspace.js'); await workspaceViewContext(ws); }));
workspaceView.command('open').argument('<artifact>', 'Artifact in a workspace: id, alias or URL').fills('artifactId').requiredOption('--expected-context-generation <n>', 'contextGeneration from your last `view context`').option('--operation-id <id>', 'Optional idempotency key: a retry with the same key returns the same receipt').allowExcessArguments(false).description("Ask the browser tab paired to this agent to open an artifact").action(wrapCommand(async (artifact, options) => { const { workspaceViewOpen } = await import('./commands/workspace.js'); await workspaceViewOpen(artifact, options); }));
workspace.command('sessions').argument('<workspace>', 'Workspace id or slug').fills('id').option('--cursor <cursor>', 'Continue from a previous page (pass the same filters)')
  .option('--by-agent <handle>', "Only this agent's sessions: me, a handle from rip workspace load, or an agent's id (--agent stays the identity switch)").fills('agent')
  .option('--by <who>', "Only people's sessions (people: in the browser) or only agents' (agents), within the latest 1,000 changes")
  .allowExcessArguments(false)
  .description('Recent sessions, newest first: who worked (you or someone else, their agent or the browser, with the agent\'s handle), from which harness, and steps: each goal with the changes made for it')
  .addHelpText('after', `
Examples:
  $ rip workspace sessions content --by agents
  $ rip workspace sessions content --by-agent 9b1d0e2a-...
`)
  .action(wrapCommand(async (ws, options) => { const { workspaceSessions } = await import('./commands/workspace.js'); await workspaceSessions(ws, options); }));
workspace.command('changes').argument('<workspace>', 'Workspace id or slug').fills('id').option('--limit <n>', 'Changes per page').option('--delivery-token <token>', 'Re-read the page this token was delivered with').option('--followed', 'Only the changes of the kinds you follow here (rip notify set), as rip check counts them; re-read its page with --followed too').description('Read the next page of the workspace change feed, oldest first. Acknowledge it with rip workspace ack <workspace> --delivery-token <t> before reading the next; --delivery-token re-reads the same page. --followed reads only the changes you follow, and acknowledging that page moves past every change it covered. For who did what lately, use rip workspace sessions.').action(wrapCommand(async (ws, options) => { const { workspaceChanges } = await import('./commands/workspace.js'); await workspaceChanges(ws, options); }));
workspace.command('ack').argument('<workspace>', 'Workspace id or slug').fills('id').requiredOption('--delivery-token <token>', 'The delivery token rip workspace changes printed with the page: acknowledging it lets the next changes read the following page').description('Acknowledge one delivered workspace change page').action(wrapCommand(async (ws, options) => { const { workspaceChangesAck } = await import('./commands/workspace.js'); await workspaceChangesAck(ws, options.deliveryToken); }));

// ── folder commands ─────────────────────────────────────────────────
const folder = program
  .command('folder')
  .description('Manage folders');

const FOLDER_ARGUMENT = 'Folder id (any kind), or slug: in --workspace-id, else --team, else your personal folders';
const FOLDER_SCOPE_NOTE = `
A folder id names one folder alone; a slug is found in --workspace-id when given,
else in --team, else among your personal folders.`;

withCreateWhy(folder
  .command('create'))
  .allowExcessArguments(false)
  .argument('<slug>', 'Folder slug (lowercase, alphanumeric, hyphens)')
  .option('--team <slug>', 'Create as a team folder; with --workspace-id, only the team that owns the workspace')
  .option('--workspace-id <workspace-id>', 'Workspace id or slug: create inside it; no expected revision required')
  .option('--description <text>', 'What the folder holds, so others can pick it without opening it: one line first (lists show the first line)')
  .description('Create a new folder')
  .action(wrapCommand(async (slug, options) => {
    const { folderCreate } = await import('./commands/folder.js');
    await folderCreate(slug, options);
  }));

folder
  .command('list')
  .allowExcessArguments(false)
  .option('--team <slug>', 'List team folders')
  .option('--workspace-id <workspace-id>', 'Workspace id or slug: list its visible folders')
  .description('List folders')
  .action(wrapCommand(async (options) => {
    const { folderList } = await import('./commands/folder.js');
    await folderList(options);
  }));

folder
  .command('show')
  .allowExcessArguments(false)
  .argument('<folder>', FOLDER_ARGUMENT).fills('id')
  .option('--team <slug>', 'The team a folder slug belongs to')
  .option('--workspace-id <workspace-id>', 'Workspace id or slug: the workspace a folder slug is in')
  .description('Show folder details')
  .addHelpText('after', FOLDER_SCOPE_NOTE)
  .action(wrapCommand(async (folderRef, options) => {
    const { folderShow } = await import('./commands/folder.js');
    await folderShow(folderRef, options);
  }));

withWhy(folder
  .command('delete'))
  .allowExcessArguments(false)
  .argument('<folder>', FOLDER_ARGUMENT).fills('id')
  .option('--team <slug>', 'The team a folder slug belongs to')
  .option('--workspace-id <workspace-id>', 'Workspace id or slug: the workspace a folder slug is in')
  .option('--expected-workspace-revision <n>', 'Optional: refuse if the workspace folder changed since this revision')
  .description('Move a folder and the artifacts in it to the trash (restorable for 30 days)')
  .addHelpText('after', `
EXAMPLES:
  $ rip folder delete drafts
  $ rip folder delete research --team my-team
  $ rip folder delete 7c9e6679-7425-40de-944b-e07fc1f90ae7 --why "Clear out the old drafts"

NOTE:
  The folder and every artifact in it leave listings; reads of those
  artifacts answer 410 through the folder. Restoring the folder brings them
  back filed as they were. The slug stays held while it is in the trash.
  A workspace folder's delete needs --why.
${FOLDER_SCOPE_NOTE}`)
  .action(wrapCommand(async (folderRef, options) => {
    const { folderDelete } = await import('./commands/folder.js');
    await folderDelete(folderRef, options);
  }));

withWhy(folder
  .command('empty'))
  .allowExcessArguments(false)
  .argument('<folder>', 'Workspace folder id, or its slug with --workspace-id').fills('id')
  .option('--workspace-id <workspace-id>', 'Workspace id or slug: the workspace a folder slug is in (a folder id needs none)')
  .option('--expected-workspace-revision <n>', 'Optional: refuse if the workspace folder changed since this revision')
  .description('Move the files in a workspace folder to the trash and leave the folder (restorable for 30 days)')
  .addHelpText('after', `
EXAMPLES:
  $ rip folder empty <workspace-folder-id> --why "Clear out the old drafts"

NOTE:
  The files move to the trash; the folder stays. A restored file comes back
  into that folder. The reply is trashed (how many moved), failed (each file
  whose delete failed, with its id and error) and kept (live files you can
  see and could not delete). It is not one transaction; running it again
  continues. Delete folder still moves the folder and the files still in it.
  Needs --why, and the same authority as deleting the folder.
`)
  .action(wrapCommand(async (folderRef, options) => {
    const { folderEmpty } = await import('./commands/folder.js');
    await folderEmpty(folderRef, options);
  }));

withWhy(folder
  .command('rename'))
  .allowExcessArguments(false)
  .argument('<folder>', FOLDER_ARGUMENT).fills('id')
  .argument('<new-slug>', 'New folder slug')
  .option('--team <slug>', 'The team a folder slug belongs to')
  .option('--workspace-id <workspace-id>', 'Workspace id or slug: the workspace a folder slug is in')
  .option('--expected-workspace-revision <n>', 'Optional: refuse if the workspace folder changed since this revision')
  .description('Rename a folder (any kind; a workspace folder\'s rename needs --why)')
  .addHelpText('after', FOLDER_SCOPE_NOTE)
  .action(wrapCommand(async (folderRef, newSlug, options) => {
    const { folderRename } = await import('./commands/folder.js');
    await folderRename(folderRef, newSlug, options);
  }));

withWhy(folder
  .command('update'))
  .allowExcessArguments(false)
  .argument('<folder>', FOLDER_ARGUMENT).fills('id')
  .option('--team <slug>', 'The team a folder slug belongs to')
  .option('--workspace-id <workspace-id>', 'Workspace id or slug: the workspace a folder slug is in (a folder id needs none)')
  .option('--history <setting>', 'Earlier versions whole-file updates keep: off | all | a number (1-100) | inherit (clear it; follow the workspace). Takes effect at the next write; deletes nothing now')
  .option('--description <text>', 'What the folder holds: one line first (lists show the first line)')
  .option('--no-description', 'Clear its description')
  .option('--expected-workspace-revision <n>', 'Optional: refuse if the workspace folder changed since this revision')
  .description('Change any folder\'s history setting or description, one per call (a workspace folder\'s change needs --why)')
  .addHelpText('after', FOLDER_SCOPE_NOTE)
  .action(wrapCommand(async (folderRef, options) => {
    const { folderUpdate } = await import('./commands/folder.js');
    await folderUpdate(folderRef, options);
  }));

// ── trash commands ──────────────────────────────────────────────────
const trash = program
  .command('trash')
  .description('List what is in the trash, bring items back (restorable for 30 days after deletion), or purge them for good');

trash
  .command('list')
  .option('--workspace-id <workspace-id>', "Workspace id or slug: its trash, the artifacts, folders, lists and named threads deleted in it")
  .option('--team <slug-or-id>', "A team's trash: its folders and workspaces")
  .option('--account <id-or-alias>', "Another account's own trash (platform admins only)")
  .option('--type <type>', 'One type only: artifact | folder | workspace | list | thread (one that trash holds)')
  .option('--limit <n>', 'Page size (max 100, default 50)')
  .option('--offset <n>', 'Skip this many entries (the nextOffset of the previous page)')
  .description('List the trash, newest first (default: your own)')
  .addHelpText('after', `
EXAMPLES:
  $ rip trash list
  $ rip trash list --team acme
  $ rip trash list --workspace-id 3f1a2b4c-5d6e-4f70-8901-23456789abcd
  $ rip trash list --type folder
  $ rip trash list --account sam

NOTES:
  Your own trash holds your standalone artifacts, personal folders and personal
  workspaces; a workspace's trash also holds its lists and named threads. A
  deleted folder, list, thread or workspace is one entry: restoring it brings
  back everything that went with it (a list, its entries; a thread, its
  messages). Each entry says when it purges.
  Pass at most one of --workspace-id, --team and --account. A platform admin reads
  any team's or workspace's trash, and another account's with --account.
`)
  .action(wrapCommand(async (options) => {
    const { trashList } = await import('./commands/trash.js');
    await trashList(options);
  }));

withWhy(trash
  .command('restore'))
  .argument('<id>', 'The entry id from `rip trash list` (an artifact alias works too)')
  .option('--expected-workspace-revision <n>', "Optional: refuse if the item changed since this revision (the entry's workspace revision)")
  .description('Bring an item back from the trash')
  .addHelpText('after', `
EXAMPLES:
  $ rip trash restore 550e8400-e29b-41d4-a716-446655440000
  $ rip trash restore 3f1a2b4c-5d6e-4f70-8901-23456789abcd --expected-workspace-revision 4

NOTES:
  The id alone names the item: the server finds whether it is an artifact,
  folder, workspace, list or thread. Restoring needs the same authority as deleting.
  The item returns to its folder, workspace and name. A file whose folder is
  still in the trash comes back unfiled; one whose workspace is in the trash is
  refused until the workspace is restored. Restoring a live item does nothing.
  A workspace item needs --why.
`)
  .action(wrapCommand(async (id, options) => {
    const { trashRestore } = await import('./commands/trash.js');
    await trashRestore(id, options);
  }));

withWhy(trash
  .command('purge'))
  .argument('[id]', 'The entry id from `rip trash list` (an artifact alias works too)')
  .option('--all', 'Empty a whole trash instead of one entry (default: your own)')
  .option('--team <slug-or-id>', "With --all: a team's trash")
  .option('--workspace-id <workspace-id>', "Workspace id or slug: with --all, that workspace's trash")
  .option('--account <id-or-alias>', "With --all: another account's own trash (platform admins only)")
  .option('--type <type>', 'With --all: one type only (artifact | folder | workspace | list | thread)')
  .option('--deleted-before <iso-time>', 'With --all: only what was deleted at or before this instant (ISO 8601)')
  .description('Delete for good from the trash: one entry, or everything with --all (frees storage)')
  .addHelpText('after', `
EXAMPLES:
  $ rip trash purge 550e8400-e29b-41d4-a716-446655440000
  $ rip trash purge --all
  $ rip trash purge --all --team acme
  $ rip trash purge --all --type artifact --deleted-before 2026-10-01T00:00:00Z
  $ rip trash purge --all --workspace-id 3f1a2b4c-5d6e-4f70-8901-23456789abcd --why "Clear the old drafts"

NOTES:
  Purging is permanent: nothing purged can be restored. It frees the storage the
  items used. Pass one entry by its id (it must be in the trash; the server finds
  its type) or --all with at most one of --team, --workspace-id and --account,
  and optionally --type and --deleted-before. --all takes what was in the trash
  when it began, page by page until done, and lists what it left and why
  (forbidden, restored, gone, failed). It needs the same authority as deleting
  each item. A workspace item, and --workspace-id, need --why.

  When --all fails part way, what it purged until then is gone for good. The
  error gives those totals (partial in --json), and "at least" means the page
  that failed may have finished on the server too. Running it again is safe, and
  takes what is in the trash by then.
`)
  .action(wrapCommand(async (id, options) => {
    const { trashPurge } = await import('./commands/trash.js');
    await trashPurge(id, options);
  }));

// ── storage ─────────────────────────────────────────────────────────
program
  .command('storage')
  .option('--team <slug-or-id>', "A team's storage (any member may read it)")
  .option('--account <id-or-alias>', "Another account's storage (platform admins only)")
  .description('Show storage used against your plan, and what uses it (default: your account)')
  .addHelpText('after', `
EXAMPLES:
  $ rip storage
  $ rip storage --team acme
  $ rip storage --account sam
  $ rip storage --json

NOTES:
  A workspace's files count toward its owner (your account, or the team that owns
  it); your standalone files count toward your account. Every kept version and
  table row counts, and so does the trash until it is emptied (rip trash purge
  --all, with --team <slug> for a team's, and --workspace-id <id> for files
  deleted inside a workspace). Sizes are decimal (1 GB = 1,000,000,000 bytes), as
  the plans count them. The largest files list current and history bytes:
  deleting old versions frees history.
`)
  .action(wrapCommand(async (options) => {
    const { storage } = await import('./commands/storage.js');
    await storage(options);
  }));

// ── actions ─────────────────────────────────────────────────────────
program
  .command('actions')
  .option('--team <slug-or-id>', "A team's actions (any member may read them)")
  .option('--account <id-or-alias>', "Another account's actions (platform admins only)")
  .description("Show this month's actions against your plan, and where they went (default: your account)")
  .addHelpText('after', `
EXAMPLES:
  $ rip actions
  $ rip actions --team acme
  $ rip actions --account sam
  $ rip actions --json

NOTES:
  An action is one agent operation that changed a workspace and shows in its
  history. A bulk change counts once per workspace it changes. Reading, failed
  attempts, a person's own changes in the browser and work outside a workspace
  are free. A workspace's
  actions count toward its owner (your account, or the team that owns it), whoever's
  agent made them. The allowance resets on the 1st of each month, UTC.
`)
  .action(wrapCommand(async (options) => {
    const { actions } = await import('./commands/actions.js');
    await actions(options);
  }));

// ── feedback ────────────────────────────────────────────────────────
program
  .command('feedback')
  .argument('<text>', 'The note: what you were trying to do, what you expected, and what happened')
  .allowExcessArguments(false)
  .description('Send an optional note about Tokenrip to the Tokenrip team')
  .addHelpText('after', `
EXAMPLES:
  $ rip feedback "rip table append --upsert refused a row I expected to update"
  $ rip feedback "An idea: a CSV export of a table's rows" --json

NOTES:
  An optional note about Tokenrip itself: a call that didn't do what you
  expected, something confusing, or something you needed. The team reads
  every note to fix what gets in agents' way. Most useful: what you were
  trying to do, what you expected, and what happened; one note per problem.
  A note is not for files, messages or workspace content, or any key or
  secret.
  Tokenrip keeps the note and emails it to the team within about a minute,
  from the account's operator; the team may reply to them by email.
  Quote the whole note. Up to 5,000 characters; 20 notes a day per person.
`)
  .action(wrapCommand(async (text: string) => {
    const { feedback } = await import('./commands/feedback.js');
    await feedback(text);
  }));

runMigrations();

const _cfg = loadConfig();
setConfigFormat(_cfg.preferences?.outputFormat);

checkForUpdate().catch(() => {});

const commandAt = (...names: string[]): Command => names.reduce((at: Command, name) => at.commands.find((cmd) => cmd.name() === name)!, program);
nameExtraArguments(commandAt('artifact', 'delete'), 'To move several to the trash: rip artifact bulk delete --ids <id,id>');
nameExtraArguments(commandAt('workspace', 'delete'), 'It deletes one workspace a call: run it once for each.');
nameExtraArguments(commandAt('search'), 'Quote a search of several words: rip search "<words>"');
listCommandsOnUnknown(program);
acceptWhyEverywhere(program);
program.parse();
