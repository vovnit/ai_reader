# The prepare-book skill

Lets Claude Code, or another AI harness that reads
[Agent Skills](https://agentskills.io), prepare a book for AIReader: its own
agents go through the book in parallel, each in its own stretch, and explain
every word where it stands. The
[main README](../README.md#preparing-a-whole-book) says what a prepared book is.
No API key is needed, since the harness is the model; the work counts against
its usage instead, and a whole book is a lot of it: try a short story first. A
58-word test with two agents cost $0.93 at Claude Opus 5.5's list prices, most
of it the fixed cost of starting a session and its agents. It needs Node 22.12
or later.

## Installing

**Claude Code**, as a plugin:

```bash
claude plugin marketplace add vovnit/ai_reader
```

```bash
claude plugin install aireader@aireader
```

Then ask for it in words, or type `/aireader:prepare-book book.epub 8`, 8 being
the number of agents.

**Codex and others** that read `~/.agents/skills`, from a copy of this
repository:

```bash
Skill/install.sh
```

For a harness that keeps its skills elsewhere, give the folder:
`Skill/install.sh ~/.claude/skills`.

## How it is made

`skills/prepare-book/SKILL.md` is what the harness reads. The command it runs is
`AIReaderWeb/tools/prepare.mjs`: `src` and `tools` here are links to the web
app's code, so there is one copy to maintain, and installing puts the files
themselves in place. Copy the folder with `install.sh` or `cp -RL`; a plain copy
leaves the links behind.
