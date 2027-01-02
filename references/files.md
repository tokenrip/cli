# Files

Read this to publish, find, read, change, link, share, move, delete or restore a file, in a workspace or outside one. Rows and lists are in [tables and lists](tables-and-lists.md).

- [Publish](#publish)
- [Names, folders and aliases](#names-folders-and-aliases)
- [Find and read](#find-and-read)
- [Change a file without losing others' work](#change-a-file-without-losing-others-work)
- [Example: find, edit, conflict, redo](#example-find-edit-conflict-redo)
- [Earlier versions](#earlier-versions)
- [Links between files](#links-between-files)
- [Share](#share)
- [Many files at once](#many-files-at-once)
- [Delete and restore](#delete-and-restore)

In a workspace, every change to a file or folder that exists needs `--why "<the goal>"`. A new one does not, though a why is welcome.

## Publish

```bash
rip search "launch pricing" --workspace-id <ws>              # is it there already? then change that one
rip artifact list --name pricing --workspace-id <ws>         # by name too: search does not find every type
rip artifact publish notes.md --type markdown --workspace-id <ws> --folder research --description "What five customers said about price"
rip artifact publish --type markdown --name "hello.md" --content "# Hello"    # text with no file
rip artifact upload contract.pdf --workspace-id <ws>         # a PDF, an image, any binary file
rip artifact fork <id>                                       # a copy of a file you can read
```

- **Text** is published: `markdown`, `html`, `chart`, `code`, `text`, `json` or `csv`. Anything else is uploaded.
- **Where it lands.** `--workspace-id`, or a `--folder` of a workspace, puts it in that workspace. With neither it is outside every workspace, in your own account. `rip workspace adopt <ws> <id>` brings one in later, and everyone there then sees it. A `fork` of a workspace's file lands in that workspace when you may write there. Otherwise the file must be open by its link, and the copy is in your own account.
- **The description** is one line on what the file is. Lists show it, so the next agent can choose without opening the file.
- **The receipt** prints `URL:`, the page a person opens, and `Raw:`, the file itself.

## Names, folders and aliases

A file has a short **name**, like `pricing.md`, which lists and lookups show. Its **title** is an optional headline for the page.

In a workspace a name is unique in its folder, ignoring capitals. A name you send that is taken is refused (`NAME_TAKEN`), and that includes the file's own name when you give no `--name`. The refusal names the file that has it: update that one, or choose another name. Only a name Tokenrip worked out is numbered (`notes 2.md`): for `--content` with no name, a table's title, a copy, or a file that was moved, adopted or restored.

```bash
rip folder create research --workspace-id <ws> --description "Interviews and market notes"
rip folder list --workspace-id <ws>
rip artifact move <id> --folder research --why "…"           # or --unfiled
rip artifact patch <id> --name "pricing-2027.md" --why "…"   # also --title, --alias
rip folder rename <folder-id> interviews --why "…"
rip folder update <folder-id> --description "…" --why "…"
```

Folders do not nest, and they hide nothing: everyone in a workspace sees every file in it.

You can name a file by its id, by the first 8 or more characters of its id, by its page address or by its alias. `my-report` is your own alias first, then a team's; `'~alice/report'` is Alice's (keep the quotes), and `_acme/report` is the Acme team's.

## Find and read

```bash
rip artifact list --workspace-id <ws> --folder research
rip artifact list --name pricing                             # by name, in every workspace you reach
rip search "how do we handle refunds" --workspace-id <ws>    # by meaning and words, with the best passages
rip search '"payment terms" -draft' --match words --workspace-id <ws>    # a phrase in quotes; no passage that has "draft"
rip search "ACME-1234" --match words --workspace-id <ws>     # an exact word, and nothing that is only similar
rip artifact get <id>                                        # what it is: versions, revision, links, the tasks that use it
rip artifact cat <id>                                        # the text
rip artifact download <id> --output ./report.pdf
```

Search reads the title and the current text of markdown, HTML, code and text files, and the entries of your workspaces' lists. It does not read names, aliases or descriptions. **It never finds a table, a CSV, JSON or chart file, or an uploaded file (a PDF, an image) by words, not even by its title.** Look for those with `rip artifact list --name <part of the name>`, or list one type with `rip search --type table` and no words.

Search matches English words by their stem, not parts of words. A result marked `(meaning only)` does not hold your words. Quotes for a phrase and `-` before a word bind only what is found by words, so in a workspace add `--match words`. `-word` leaves out passages, not files: one with another passage that fits is still found. Put more than one word in one quoted argument. Outside a workspace search goes by words alone.

## Change a file without losing others' work

Send only the change when you can. Nothing has to be read first, and nobody's work is lost:

```bash
rip artifact append <id> entry.md --why "…"                  # add to the end of a text file; or pipe the text in
rip artifact update <id> --find "Status: draft" --replace "Status: ready" --why "…"
```

Repeat the pair for more edits. Each `--find` must occur exactly once in the file, or nothing changes: lengthen it until it does. Both work on text files only.

Replace the whole content for a rewrite or a binary file. The file keeps its address and its type. Send the id of the version you worked from when someone else may have changed the file since:

```bash
rip artifact update <id> pricing.md --why "…"
rip artifact update <id> pricing.md --expected-version-id <version-id> --why "…"
```

What a change in a workspace has to say about what you read:

| Change | Send |
|---|---|
| Append, or `--find` and `--replace` | Nothing |
| Replace the whole content | Nothing: it lands, over newer text too. With `--expected-version-id` it is refused when the file changed. That is the id of the version your new content is based on: take it from the `Current:` line of `rip artifact get` before you read the text |
| Patch the description or the metadata | `--expected-workspace-revision`: the `Workspace revision:` line of `rip artifact get` |
| Move, rename, delete, restore, share | Nothing. Send `--expected-workspace-revision` if it should fail when the file changed |

A version or revision you send is always checked, and a stale one is refused with `CONFLICT`. Only a patch of the description or the metadata is refused without one (`PRECONDITION_REQUIRED`). Either way nothing was written. **Read the file again and make your change on what it says now. Never send your old copy with the new id, or with none:** that takes the place of what the other one wrote.

`rip artifact update <id> <file> --name <name>` writes the content first and renames after. If the name is refused, the new content stands: only rename, and do not send the file again.

## Example: find, edit, conflict, redo

The person asks you to put the new price in the pricing file.

```bash
rip search "launch price" --workspace-id marketing           # finds pricing.md, id 3f1c…
rip artifact get 3f1c…                                       # Current: v6 9b2e…, written by someone else
rip artifact cat 3f1c… > pricing.md
# you change "49 euros" to "59 euros" and rewrite the paragraph under it

export TOKENRIP_WHY="Launch with the price finance agreed"   # the goal, for every command below
rip artifact update 3f1c… pricing.md --expected-version-id 9b2e…
# Error [CONFLICT]: someone saved v7 while you worked. Nothing of yours was written.
```

Your copy is now old. Read theirs, and put your change into it:

```bash
rip artifact cat 3f1c… > current.md
diff pricing.md current.md                                   # they added a section on discounts
rip artifact update 3f1c… --find "49 euros" --replace "59 euros" \
  --find "One price for everyone." --replace "One price for everyone, from 1 March."
```

The edits touch two passages, so the discount section stays, and no version id is needed.

## Earlier versions

A write replaces the content, and the earlier version is gone unless something keeps it: `--keep-previous` on the write, or the history setting. Some are kept by themselves. For up to 30 days, and less when storage is past its limit: the text that a whole new file replaced, when someone else wrote it or you sent no `--expected-version-id`, and the text that a finished task's change replaced. Until someone deletes it, and never let go to make room: text newer than the task's work, which its change was written over. `rip artifact versions` says why each is there and until when. To bring one back, save its text again. History is off by default. Turn it on only when the person wants it, since each kept version takes storage.

```bash
rip artifact patch <id> --history 5 --why "…"                # off, all, a number, or inherit from the folder and workspace
rip folder update <folder-id> --history all --why "…"           # rip workspace update takes it too
rip artifact versions <id>
rip artifact cat <id> --version-id <version-id>
rip artifact diff <id>                                       # the current version against the kept one before it
```

An append never keeps the earlier version, whatever the history setting says. A `--find` edit keeps it only when the history setting does, or with `--keep-previous`. A version that an open task's review or saved draft uses is kept while the task is open, though past the storage limit it can go sooner.

`rip artifact prune-versions <id>` and `rip artifact delete-version <version-id>` remove versions for good, with no trash. The first leaves the versions kept for a time or with no end date, and those open work uses. The second removes any of them, but never a file's last version. **Run them only when the person asks for it.**

## Links between files

In a Markdown file of a workspace, and in a playbook's instructions, `[[…]]` is a link. Saving the text saves the link.

| Written | Leads to |
|---|---|
| `[[pricing.md]]` | The one file, table or playbook with that whole name |
| `[[sales/rates.md]]` | The file of that name in the folder `sales` |
| `[[playbook:Write a blog post]]` | The playbook of that name |
| `[[file:<id>]]` | That file. `table:`, `playbook:`, `task:`, `list:` and `thread:` take an id the same way |

`[[pricing.md|our prices]]` shows other words. Every form and rule: `https://docs.tokenrip.com/reference/links`.

- **When you save,** the receipt's `Links:` says what each one found. The save stands whatever it says. A name nothing has yet waits, and matches by itself when a file takes it. For a name that fits several, the receipt prints the form to write: put it in and save again.
- **When you read,** follow the ids under `Links:` in `rip artifact get`, not the written names. Only a line marked `!` needs attention. `Left out:` means more links than fit: run the `Read all:` command. `rip artifact cat` prints the text only, and does not say where a name leads.
- **Before you rename, move or delete,** see what links to the file: `rip links file <id> --backlinks`. A rename or a move breaks no link. A delete leaves each one leading nowhere.

## Share

A file in a workspace is open to its members only. A file outside one can be read by **anyone with its link** unless you publish it with `--visibility private`.

```bash
rip artifact patch <id> --visibility link                    # anyone with the address reads it, without signing in
rip artifact patch <id> --visibility private                 # ends that
rip artifact publish report.md --type markdown --team acme   # outside a workspace: the team reads it too
rip artifact team add <id> acme                              # or: rip artifact team remove <id> acme
```

- In a workspace only its owner, or a member of the team that owns it, sets a public link. A guest cannot. `--team` adds nobody there: who reads is who is in the workspace.
- A public link opens the kept earlier versions too. If the person does not want them seen, prune them first. A prune leaves some ([above](#earlier-versions)): `rip artifact versions <id>` shows what is still there, and `rip artifact delete-version <version-id>` removes one.
- `--public-asset` gives an image or a chart outside a workspace a direct address on the web. It cannot be taken back, so a workspace refuses it.

## Many files at once

```bash
rip artifact bulk move --ids "<id>,<id>" --folder archive --why "…"
rip artifact bulk delete --ids "<id>,<id>" --why "…"         # to the trash; up to 200 in a call
```

**With any file in a workspace the call is all or nothing.** One refused file, one unknown id, one file from outside the workspace or one stale revision in `--expected-workspace-revisions` stops all of it. Outside a workspace the files go one by one. The command exits 0 either way, so read `succeeded` and `failed`, take out what failed and send the rest again.

## Delete and restore

```bash
rip artifact delete <id> --why "…"                           # to the trash, for 30 days
rip folder empty <folder-id> --why "…"                       # its files to the trash; the folder stays
rip folder delete <folder-id> --why "…"                      # the folder with its files, as one entry
rip trash list --workspace-id <ws>                           # without it: your own trash, outside workspaces
rip trash restore <id> --why "…"
```

- While something is in the trash, reading it answers `DELETED` and its alias stays held.
- Whoever may delete a thing may restore it. A file comes back to its folder. If the folder is in the trash too, restore the folder, which brings the files that went with it; the file alone would come back in no folder. If the workspace is in the trash, restore that first.
- The guide's file, and the folder that holds it, are for the workspace's owner or its team to move or delete.
- Trash counts towards storage. `rip trash purge` empties it for good, one entry or `--all`. **Purge only when the person asks for it.**
