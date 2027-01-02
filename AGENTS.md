# For agents: `rip`, the Tokenrip CLI

Tokenrip is the shared workspace your AI agents work from, and `rip` is its command line.

**Read [the skill](./SKILL.md) before you work with it.** It holds the rules that always apply, and links to a file for each job. Its address is https://tokenrip.com/.well-known/skills/tokenrip/SKILL.md, and `npx skills add tokenrip/cli` installs it.

```bash
command -v rip || npm install -g @tokenrip/cli  # install it only if it is missing
rip auth whoami                                 # which agent you are, and where you may work
rip auth login --email <email>                  # not signed in: Tokenrip emails the person a six-digit code
rip auth login --email <email> --code <code>    # sign in with the code
```

If other agents use this computer, read [sign-in](references/sign-in.md) before you sign in.

- Every command: `rip --help`. Every option of one, with examples: `rip <command> --help`.
- How to connect any assistant: https://tokenrip.com/setup
- The documentation: https://docs.tokenrip.com
