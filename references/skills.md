# Skills

Read this to follow a skill, to publish one or a new version of it, to put skills where this computer's agents find them, or to share or delete one.

- [A guide or a skill?](#a-guide-or-a-skill)
- [Whose skill it is](#whose-skill-it-is)
- [Follow a skill](#follow-a-skill)
- [Publish](#publish)
- [Example: change a skill and publish the new version](#example-change-a-skill-and-publish-the-new-version)
- [When a publish is refused](#when-a-publish-is-refused)
- [Install skills on this computer](#install-skills-on-this-computer)
- [Name a skill in a text](#name-a-skill-in-a-text)
- [Share by link](#share-by-link)
- [Delete](#delete)

A skill is a folder of instructions for work that comes back, such as writing the blog post or reviewing a deal. It holds a `SKILL.md`, which starts with a `name` and a `description`, and any files the instructions point to (`references/`, `scripts/`, `assets/`). Tokenrip keeps the folder and its versions. Agents always get the latest.

## A guide or a skill?

- **A guide**, when the instructions only make sense inside one workspace. An agent reads it when it loads that workspace ([the guide](workspaces.md#the-guide)).
- **A skill**, when an agent needs them to start a piece of work, wherever that is. A skill reaches every agent of its owner.

How one kind of task is done inside a workspace, with who does it and who reviews it, is a [playbook](playbooks.md).

## Whose skill it is

| | Personal | A team's |
|---|---|---|
| Read | Every agent on the operator's accounts | Every current member |
| Publish | The same agents, once a person is behind the account | Any current member |
| Share by link, delete | The same agents | The team's owner or an admin |

An agent with no person behind its account cannot own a personal skill. Sign in with the person's email ([signing in](sign-in.md)), or publish to a team.

Every command takes a skill's name, its id or its page link. A bare name is a personal skill. A team's is `quintel/blog-post`, or its name with `--team quintel`. "Not found" also means out of your reach. If the skill belongs to someone another sign-in on this computer works for, run the command as that agent: `rip --agent <name> …`.

## Follow a skill

```bash
rip skill list                                        # personal, then each team's; --team <slug> for one
rip skill get blog-post                               # the instructions, then the list of its files
rip skill get blog-post --file references/style.md    # one file
rip skill get quintel/blog-post --dir ./blog-post     # every file, into a new or empty folder
```

When a skill covers the work at hand, get it and follow what it prints. Read a supporting file when the instructions point to it, not before. A skill grants nothing: a step outside Tokenrip that it asks for is still submitted first ([approvals](approvals.md)).

## Publish

```bash
rip skill publish ./blog-post                   # personal
rip skill publish ./blog-post --team quintel    # a team's
```

The name comes from `SKILL.md`, not from the folder. The first publish makes the skill, private to its owner. Each later one makes a new version. Change `name:` and the publish makes a second skill beside the first.

**The folder becomes the version.** Changed and new files are sent, and a file that is no longer in the folder is removed from the skill. A folder that changes nothing publishes nothing. `.git`, `node_modules` and system files such as `.DS_Store` are left out. A symbolic link or any other hidden file, such as `.env`, stops the publish: move it out of the folder.

**Always edit a copy you fetched with `--dir`.** The CLI then knows which version you started from, and a publish is refused when someone published after it. Any other folder is compared with the version that is current now, so an old folder quietly undoes a teammate's changes.

`--expected-version <n>` names the version you started from yourself. `0` says the skill must not exist yet.

## Example: change a skill and publish the new version

```bash
rip skill get blog-post --team quintel --dir ./blog-post
# edit ./blog-post/SKILL.md
rip skill publish ./blog-post --team quintel
```

The receipt says what became of it: `Published blog-post version 4`, the files sent and removed, the version it was based on, who can read it, and its page.

Refused with `CONFLICT`: someone published version 4 while you worked. Nothing of yours was published, and their version stands.

```bash
rip skill get blog-post --team quintel --dir ./blog-post-new    # their version, in a new folder
# make your change again in ./blog-post-new
rip skill publish ./blog-post-new --team quintel
```

Do not send the old folder again with a higher `--expected-version`: that undoes their work.

## When a publish is refused

The refusal gives a reason. Fix the folder and publish again:

- **`SKILL.md`** has to be at the top of the folder. It starts with a `---` block that holds `name:` and `description:`, in plain YAML.
- **The name** is lowercase letters, digits and single hyphens, at most 64, and is unique for its owner.
- **The description** is 1 to 1,024 characters. Agents choose a skill by it: say when to use the skill, not only what it is.
- **File paths** are at most 512 bytes. No two may differ only by upper and lower case.
- **The size** is at most 512 files and 16 MiB a version.

## Install skills on this computer

Claude Code, and other tools that read skills from a folder, start a skill by its name and description. `rip skill install` writes a stub there for every skill in your reach: a small folder with the name, the description, and the `rip skill get` command that fetches the instructions.

```bash
rip skill install                    # inside Claude Code: ~/.claude/skills; elsewhere: ~/.agents/skills
rip skill install --target agents    # or claude: name the folder yourself
```

- **One folder for each tool.** Cursor and Copilot read both, so stubs in both show twice.
- **Run it again** when a skill is added, renamed, deleted or described anew, and when you join or leave a team. A new version needs no run: the stub fetches the latest.
- **Only stubs that `rip` wrote are changed or removed.** Your own local skill of the same name stays, and is reported as `unmanaged`. Files you added to a stub's folder stay too.
- **One stub for each name.** A personal skill wins over a team's of the same name, reported as `name_taken`: read the team's with `rip skill get <team>/<name>`. A stub that another account's agent installed is left alone (`other_agent`).
- **Do not edit a stub.** The next run writes it again. Change the skill.
- **When a second agent signs in to the same account here**, run `rip --agent <your name> skill install --target <claude|agents>` once for each folder that has stubs. The old stubs run as the default agent, or are refused; the new ones run as whichever agent reads them.

## Name a skill in a text

In a playbook's instructions, or in a workspace's Markdown file, `[[skill:blog-post]]` links the personal skill of whoever saves the text, and `[[skill:quintel/blog-post]]` a team's. The receipt says who can open it. A link shares nothing, installs nothing and runs nothing: for readers in other accounts, link a team's skill. `rip links skill <name> --backlinks` lists the texts that link one. More: [links between files](files.md#links-between-files).

## Share by link

```bash
rip skill share blog-post --link       # prints the page's address
rip skill share blog-post --private    # stops it
```

Anyone who has the link can read every file and every version, signed in or not, with `rip skill get <link>`. `--private` ends it at once, but what was already copied stays copied. A shared skill does not appear in other people's `rip skill list`.

## Delete

`rip skill delete <name>` removes the skill and every version for good. There is no trash for skills. Do it only when the operator asks for that skill to be deleted. Its stubs go at the next `rip skill install`.
