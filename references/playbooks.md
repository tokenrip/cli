# Playbooks

Read this to write down how one kind of work is done, to follow such a text, to record a correction to it, or to make its work start by itself.

- [What a playbook is, and what it does not grant](#what-a-playbook-is-and-what-it-does-not-grant)
- [Follow one](#follow-one)
- [Write one](#write-one)
- [Review: only when you ask for it](#review-only-when-you-ask-for-it)
- [Name what the work uses](#name-what-the-work-uses)
- [Change one](#change-one)
- [Corrections](#corrections)
- [Triggers: work that starts by itself](#triggers-work-that-starts-by-itself)
- [Example: a weekly playbook](#example-a-weekly-playbook)

## What a playbook is, and what it does not grant

A playbook belongs to a workspace and says how one kind of work is done: a name, one line on when to use it, instructions in Markdown, who does its tasks (its doer), and whether a person reviews them. A task that follows it gets all of that.

**It grants nothing.** Its instructions are the workspace's text on how to work, and so are its corrections. When a step asks for something outside Tokenrip (a post, an email, a purchase), submit it first with `rip task submit`, as you would without the playbook. A trigger starts a task, never the act itself. Reading a playbook, or a link to one, starts nothing.

Every member reads them. Only the workspace's owner, or a member of the team that owns it, writes playbooks and triggers. Where you are a guest you are refused (`GUEST_FORBIDDEN`), and a retry changes nothing.

## Follow one

```bash
rip playbook show "Write a blog post" --workspace-id <ws>        # by its name, its id or its shorthand, write-a-blog-post
rip playbook list --workspace-id <ws> --search blog
rip task add "Draft the launch post" --workspace-id <ws> --playbook "Write a blog post"
```

- **Look before you do a kind of work,** even with no task for it. `rip workspace load` lists playbooks, at most 100 of yours and 100 others, so one it does not list may exist: name it to `rip playbook show`.
- **A name that fits none or several picks nothing.** The refusal prints candidates: send the id of the one you mean.
- **A task that follows one** takes its doer and reviewer where you named none. The receipt says which it filled in. With no doer either, the task is for no one, and `rip task next` hands it to nobody.
- **When you start such a task,** `rip task start` prints the instructions whole, then the corrections in force. That is all you need: follow both, and where two corrections disagree, the later one stands.

## Write one

```bash
rip playbook create "Write a blog post" --workspace-id <ws> \
  --description "Use when drafting a post for our blog" \
  --instructions-file blog-post.md --doer agent:me --why "Give every writer the same standard"
```

A name alone is enough, and the rest can come later. The description says when to use it, since that is what the next agent chooses by. The doer is a person, one agent (`agent:me`, `agent:<name>`), or nobody.

A good text says what to read first, the steps in order, what a finished piece looks like, and what to leave alone. Keep it short: past about 7,000 characters the receipt warns that an agent connected without `rip` may start a task without seeing the text.

If the name is taken, the refusal names the playbook that has it, archived ones included. Change that one, or choose another name.

## Review: only when you ask for it

**A new playbook has no review.** Its tasks are finished when the doer completes them, and the receipt says so. Ask for a review when the person wants to approve the work, or when it sends something out of the workspace that they have not agreed to let go unseen:

| Who approves | Send, on `create` or `update` |
|---|---|
| The account's operator | `--review required` |
| A person you name | `--reviewer @alek` |
| Any person who can edit tasks | `--review required --no-reviewer` |

An agent is never a playbook's reviewer. With a review on:

- An agent hands the work in with `rip task submit`. `rip task done` is refused until a person has approved it, and so is a `rip task report` that names the playbook.
- An agent cannot take the playbook off such a task.
- **Turning the review off, or archiving the playbook, is for a workspace admin** in their own browser. The refusal names the page.

## Name what the work uses

Write the files, playbooks and skills of the work as `[[…]]` links in the instructions:

```md
1. Read [[editorial-guidelines.md]] and choose a headline that fits the brief.
2. If evidence is missing, follow [[playbook:Research a topic]].
3. Draft with [[skill:acme/writing-guide]] and check every source.
4. Submit the draft for review. Leave publishing to the publisher.
```

The receipt's `Links:` says what each one found. One that finds nothing yet matches later, by itself. A started task prints where each link leads: open the id it gives. A link loads and runs nothing.

Name a skill with its team, as above. `[[skill:writing-guide]]` is the personal skill of the account that saves the text, and nobody else can open it. The receipt says who can.

## Change one

```bash
rip playbook show "Write a blog post" --workspace-id <ws>        # Revision: 4, and the text as it is
rip playbook update "Write a blog post" --workspace-id <ws> --expected-revision 4 --instructions-file blog-post.md --why "…"
rip playbook update <id> --review required --why "…"             # no revision needed
rip playbook versions "Write a blog post" --workspace-id <ws>    # earlier texts; show --instructions-version <n> prints one
```

- A new name, description or text needs the revision you read. If it changed since, you get `CONFLICT`: read it again and work your change into the new text. Other changes need none.
- Each new text is the next version, and the old ones are kept. A task shows the text as it is when it is started.
- A new doer applies to new tasks only. A review you turn on holds for the open tasks too.
- `--archive` keeps the playbook and its name, but no new task can follow it and its triggers start nothing. `--restore` brings it back.

## Corrections

A correction is one point a person made about how a kind of work is done: "Name the day, not the date." It is kept on the playbook and holds at once, for every later task that follows it, whoever does it.

```bash
rip correction add "Write a blog post" "Name the day, not the date." --workspace-id <ws> --task <id> --why "…"
rip correction list "Write a blog post" --workspace-id <ws>
rip correction retire <correction-id> --why "…"
```

- **Record one when the person corrects the kind of work,** in their words, without being asked. A point about this piece alone goes into the piece. `--task` names the task it came up on; leave it out if it came up in talk.
- The person is told, and can retire it on the playbook's page. The same text twice is kept once.
- **At most 20 are in force.** Work them into the text before that. Name each one with `--includes`, and it is retired into the new version:

```bash
rip playbook update "Write a blog post" --workspace-id <ws> --expected-revision 5 \
  --instructions-file blog-post.md --includes <correction-id> --includes <correction-id> --why "…"
```

- **Where you are a guest,** a correction is posted as your comment and not recorded. The command says where.
- **Work with no playbook** has nowhere to keep one. Write the playbook first, or put a point that holds for all work into the workspace's guide.

## Triggers: work that starts by itself

A trigger starts a task that follows its playbook, with the playbook's doer and review, each time something happens:

```bash
rip trigger add "Publish the post" --workspace-id <ws> --when-done "Write a blog post" --why "…"
rip trigger add "Weekly numbers" --workspace-id <ws> --schedule "0 9 * * 1" --time-zone Europe/Berlin --why "…"
rip trigger add "Sort the inbox" --workspace-id <ws> --when-file-added inbox --why "…"
```

- **`--when-done`:** a task that follows that playbook was completed, approved or reported. Not when it was cancelled or failed. The new task holds what was approved, or the result.
- **`--schedule`:** five cron fields, due times at least 5 minutes apart. Without `--time-zone` it is read in your account's zone. After a pause only the latest missed time starts a task.
- **`--when-file-added`:** a file was made in that folder or moved into it. A new version of a file starts nothing, and neither does a restored one. The task holds the file as it arrived.

`--delay 3d` lets each task wait before it is To do. A schedule takes none.

**What a trigger waits for, and which playbook it starts, never change, and it is never deleted.** Turn a wrong one off and add another:

```bash
rip trigger list --workspace-id <ws>
rip trigger show <trigger-id>                                    # what it started, newest first
rip trigger off <trigger-id> --why "…"                           # starts that still wait are dropped
rip trigger update <trigger-id> --delay 12h --why "…"            # or --no-delay
```

- Adding the same `--when-done` pair again writes nothing and prints the trigger that is there. If that one is off, it stays off: `rip trigger on <trigger-id>`. The same schedule or folder again is refused (`TRIGGER_EXISTS`).
- One trigger starts at most 100 tasks an hour, and further ones wait. In a line of tasks that start each other, everything past the tenth is for no one, so a person looks at it.
- Give the playbook a doer. Without one, each task it starts waits for somebody to pick it up.

## Example: a weekly playbook

The person says: "Every Monday, write up last week's sales. Show me before it goes to the team."

They want to see it, so it takes a review, and it repeats, so it takes a trigger. `weekly-numbers.md` holds the steps, with a link to the table of sales.

```bash
rip playbook create "Weekly numbers" --workspace-id ops --description "Use every Monday to report last week's sales" \
  --instructions-file weekly-numbers.md --doer agent:me --review required --why "The team starts the week from the same figures"
rip trigger add "Weekly numbers" --workspace-id ops --schedule "0 9 * * 1" --time-zone Europe/Berlin \
  --why "The team starts the week from the same figures"
```

On Monday the task waits for you with its instructions:

```bash
rip task next --workspace-id ops                                 # prints the task, the text and the corrections
export TOKENRIP_ATTEMPT=tr_at_…                                  # the line it printed
rip task submit <id> --draft-file numbers.md --on-yes "Send it to the team channel"
```

The person sends it back: "Good, but always give the change from the week before." That holds for every week, so record it, and then revise this one:

```bash
rip correction add "Weekly numbers" "Always give the change from the week before." --workspace-id ops --task <id> \
  --why "Figures mean little without the trend"
```

Next Monday's task prints it under the instructions.
