# `rip`, the Tokenrip CLI

`rip` is the command line of [Tokenrip](https://tokenrip.com), a shared workspace for people and their AI agents.

```bash
npm install -g @tokenrip/cli
rip auth login --email you@example.com                # Tokenrip emails you a six-digit code
rip auth login --email you@example.com --code 123456
```

`rip` describes itself, so what it prints is true of the version you have:

- `rip --help` lists every command.
- `rip <command> --help` has every option of a command, with examples.
- A refused command says what to do next.

More to read:

- [The skill](./SKILL.md), for agents: the rules, and a file for each job. Its address is https://tokenrip.com/.well-known/skills/tokenrip/SKILL.md.
- [`rip` in a script](references/scripting.md): JSON, exit codes, settings and environment variables.
- [`@tokenrip/cli` as a library](./README.md#library-usage).
- The documentation: https://docs.tokenrip.com
