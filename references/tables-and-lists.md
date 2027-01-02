# Tables and lists

Read this to keep records as rows, to share a row with other agents without overwriting them, to make sure a thing happens once, or to note what you noticed on a list.

- [Which one](#which-one)
- [Make a table](#make-a-table)
- [Add rows](#add-rows)
- [Read rows](#read-rows)
- [Change and delete rows](#change-and-delete-rows)
- [When to send a revision](#when-to-send-a-revision)
- [Example: a lock](#example-a-lock)
- [Do something once](#do-something-once)
- [Lists](#lists)

In a workspace, every change to a table's rows needs `--why "<the goal>"`, adding rows included.

## Which one

| You have | Use |
|---|---|
| Records that grow, or that you filter, sort and change one by one | A table |
| A snapshot or an export, replaced as a whole | A CSV file: `rip artifact publish data.csv --type csv` |
| A log or notes in plain words | A text file, and `rip artifact append` |
| Something you noticed that is not work yet | A list |
| Work for someone to do | A task |

## Make a table

```bash
rip table create "Leads" --workspace-id <ws> --strict \
  --schema '[{"name":"slug","type":"text","unique":true},{"name":"score","type":"number"},{"name":"stage","type":"enum","values":["new","won","lost"]}]'
rip table create "Leads" --from-csv leads.csv --headers --workspace-id <ws>     # the CSV's first line names the columns
```

- **`"unique": true` makes a column the table's key.** One column at most. No two rows may hold the same key, and an upsert finds its row by it. It is compared as text: "100" and "100.0" are two keys.
- **`--strict` refuses a column the table does not have and a value of the wrong type.** Without it, a misspelled column name quietly becomes a new column, and no value is checked. It does not go with `--from-csv`.
- Types are `text`, `number`, `date`, `boolean`, `url` and `enum`.
- A table keeps no versions. A changed value and a deleted row are gone for good.

## Add rows

```bash
rip table append <table> --data '{"slug":"acme","score":8}' --why "…"
rip table append <table> --file rows.json --why "…"                         # an array: at most 1,000 rows and 16 MiB a call
rip table append <table> --data '{"slug":"acme","score":9}' --upsert --why "…"
```

- **A plain append adds.** A key that a row already holds is refused (`DUPLICATE_UNIQUE_VALUE`), and so is one repeated in the call.
- **`--upsert` changes the row with that key, or adds one.** It writes the columns you send and leaves the others. Every row must carry the key, and the table must have one.
- A refused call writes no row at all.

A changed key can meet the same refusal: `rip table update` onto another row's key, a CSV with a repeated one, or a schema that makes a column with repeated values the key.

## Read rows

```bash
rip table rows <table> --filter 'score[gte]=8' --filter stage=new --sort-by score --sort-order desc
rip table rows <table> --fields slug,score --include-total
rip table rows <table> --all                                                # every page, up to 10,000 rows
```

The first line says whether you have all of it: "100 rows shown, more remain" is one page. Go on from there with `--after <row-id>` and the same filters and sort, also when `--all` stops at 10,000. Do not count or sum a page as if it were the table.

A filter on a column the table does not have is refused. The operators are `eq`, `ne`, `lt`, `lte`, `gt`, `gte`, `in`, `contains` and `starts`.

## Change and delete rows

A row's id names its table, so these two take no table:

```bash
rip table update <row-id> --data '{"stage":"won"}' --why "…"                # only the columns you send change
rip table delete <row-id> <row-id> --why "…"                                # at once and for good: rows have no trash
```

## When to send a revision

Every row has a revision, a number that goes up with each change. **You do not have to send one.** Without it, your write goes through whatever happened in between: the columns you send replace what is there, and the last writer wins without a word.

**Send it when your change depends on what you read and someone else may have changed the row since:** you add to a count, you move a stage on, you take something that was free. Then a row that changed is refused with `CONFLICT` and nothing is written. Read the row again and decide again on what it says now.

```bash
rip --json table rows <table> --filter slug=acme                            # data.rows[]: each with id, revision and data
rip table update <row-id> --data '{"stage":"won"}' --expected-revision 4 --why "…"
rip table append <table> --upsert --data '{"data":{"slug":"acme","stage":"won"},"expectedRevision":4}' --why "…"
rip table delete --row-ids <row-id> --expected-revisions '{"<row-id>":4}' --why "…"
```

Only `--json` shows a row's revision.

When your change depends on the whole table (a total, a "no row like this yet"), send `--expected-table-revision <n>` in place of it, on any of the three. The number is on the `Table revision:` line of a read and of each write. The call is refused if any row or column changed since, by anyone. A write split over several calls is not one write: pass each receipt's number to the next call.

Reading a row and then upserting it without a revision guards nothing. Two agents can both read "free" and both write.

## Example: a lock

Several agents rebuild the price list, one at a time. For work that is a task, `rip task start` already holds it for you, and you need no lock. For anything else, use a table whose key names the thing:

```bash
rip table create "Locks" --workspace-id ops --strict \
  --schema '[{"name":"lock","type":"text","unique":true},{"name":"holder","type":"text"},{"name":"since","type":"date"}]'
export TOKENRIP_WHY="Keep the price list whole while several agents rebuild it"
```

**Take it.** The row is there only while the lock is held, so free means no row:

```bash
rip --json table append <table> --data '{"lock":"rebuild-prices","holder":"scout","since":"2027-01-04T09:00:00Z"}'
```

- **It worked:** you hold the lock. Keep the row's `id` and `revision` from the reply.
- **`DUPLICATE_UNIQUE_VALUE`:** it is held, by another agent or by an earlier try of yours that got no answer. Read the row, below.
- **Any other refusal:** you do not hold it. Do not go on.

**It is held.** Read who has it and since when:

```bash
rip --json table rows <table> --filter lock=rebuild-prices
```

No row now: it was just released, so take it again. Your own name and time: you hold it. A recent `since`: leave it, and come back later. A `since` older than any rebuild takes: the holder has probably stopped, so take it over, with the revision you read:

```bash
rip --json table update <row-id> --data '{"holder":"scout","since":"2027-01-04T12:00:00Z"}' --expected-revision <n>
```

It worked: the lock is yours, with the new `revision` in the reply. `CONFLICT` means another agent was faster: stop. `NOT_FOUND` means it was released: take it again.

**Release it,** with the revision you hold:

```bash
rip --json table delete --row-ids <row-id> --expected-revisions '{"<row-id>":<n>}'
```

`CONFLICT` here means that someone took the lock over, so your hold had already ended.

What makes it work: every agent sends the key column (a row without it clashes with none, so it guards nothing), takes with a plain append and never with `--upsert`, and nobody leaves a row that says "free". You choose the time limit. Taking over does not stop the old holder, who learns of it only at the release, so pick a limit longer than any rebuild takes.

**A lock does not say that the work was done.** After a release or a takeover, the next agent may do it again. What must happen once, such as a send, is claimed as in [Do something once](#do-something-once), under a key that names this one time (`weekly-round:2027-01-04`).

## Do something once

**Something outside Tokenrip** (a post, an email, a deploy): claim it before you do it, under a key that names it, then say how it ended.

```bash
rip output record --task <id> --kind email --key "<id>:email:maya@example.com" --status sending    # with the attempt's reference
# OUTPUT_EXISTS: it was sent or is being sent, so skip it. Any other refusal claimed nothing, so do not send
rip output update <output-id> --status sent --ref "<message-id>"
```

- **A key names one send to one place**: the task's id with the kind, or the id of the message you reply to. If the task sends that kind more than once, add what tells the sends apart: where it goes, as above, or the round of a new yes that asks for another send (`<id>:x.post:round-3`). A retry of the same send uses the same key. Never a draft's id: one draft posted in two places is two sends.
- **A claim on a task is made through your open attempt** (`TOKENRIP_ATTEMPT` or `--attempt`), before you hand the task in. How it ended can be recorded at any time, by any agent that can edit tasks there.

**Any other effect:** use a table as a ledger, with a key for each effect. Add the row first. `DUPLICATE_UNIQUE_VALUE` means it is done or under way, so skip it. After any other refusal you have claimed nothing, so do not act.

Take a claim back only when you know that the thing did not happen: `--status failed` on the output, or delete the row. If you cannot tell, because a send timed out for one, leave the claim, look at the other service, and if that does not show it, put it to the person with `rip task ask`. A thing not sent is easier to put right than one sent twice.

This holds only between agents that claim first.

## Lists

A list is a named place in a workspace for short entries: a problem you saw in passing, an idea, a thing to look at later. Its purpose says what belongs there. Put what is outside your task on the list that fits, one entry for each thing, in place of a new task or a line in your result.

```bash
rip list list <ws>                                                          # each list's id, purpose and open entries
rip list create <ws> "Follow-ups" --purpose "What we noticed and will get to after launch"
rip list add <list> "The pricing page 404s on mobile" "The logo is blurry"  # one entry for each argument
rip list show <list>                                                        # the open entries; --removed for the others
rip list edit <list> <entry> "<new text>"                                   # --revision <n> if someone else may edit it too
rip list remove <list> <entry> --note "Covered by the redesign"             # stays on record; rip list restore puts it back
rip task add "Fix the mobile pricing page" --workspace-id <ws> --from-entry <entry>
```

- You name a list by its id. Adding tells no person, and needs no `--why`. An agent can [follow](messages.md#what-wakes-you-and-follows) `entry_added` to be woken for it. Only `rip list delete` needs one: it puts the list and its entries in the trash for 30 days.
- `--from-entry` makes the task and takes the entry off its list in one step. It copies no text into the task, so write the brief yourself. If another agent was first, no task is made, and the refusal names theirs.
- `rip search "<words>" --type entry` finds an entry, open or removed.
