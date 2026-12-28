# The prepare-book skill

Lets Claude Code, or another AI harness that reads
[Agent Skills](https://agentskills.io), prepare a book for AIReader: its own
agents go through the book in parallel, each in its own stretch, and explain
every word where it stands. The
[main README](../README.md#preparing-a-whole-book) says what a prepared book is.
No API key is needed, since the harness is the model; the work counts against
its usage instead. In Claude Code the work goes to Haiku at low effort: 1,535
words of *Le Petit Prince* cost $0.09 at Claude Haiku 5.5's list prices, the
main session on Haiku too, so about $6 for 100,000 words. It needs Node 22.12 or
later.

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

To spend least, start the session itself on Haiku (`claude --model haiku`): it
only sends the agents out. For better explanations, ask for a larger model.

## How it is made

`skills/prepare-book/SKILL.md` is what the harness reads, and
`agents/explain-words.md` the agent Claude Code sends out: low effort, because
most of what a model writes here is otherwise thinking nobody sees. The command
it runs is `AIReaderWeb/tools/prepare.mjs`: `src`, `tools` and
`dictionary.sqlite3` here are links into the web app, so there is one copy to
maintain, and installing puts the files themselves in place. Copy the folder
with `install.sh` or `cp -RL`; a plain copy leaves the links behind. The
dictionary is made from Lexique 4 and the Russian Wiktionary, under CC BY-SA 4.0
([credits](../README.md#dictionaries)).
