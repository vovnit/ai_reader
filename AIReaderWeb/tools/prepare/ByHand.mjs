// Preparing a book by the agents of an AI harness, such as Claude Code,
// which are themselves the model: each takes the next passages of its own
// stretch, and hands its answers back to be checked and kept. Every call is
// a process of its own; what they share is the progress file, a line an
// answer. `Skill/skills/prepare-book/SKILL.md` tells the agents how.
import { stretches } from "./Agents.mjs";
import { isMisnumbered, spellingsOf, strays } from "./Numbering.mjs";
import { question, readAnswer, systemPrompt } from "./Prompt.mjs";

/** Passages handed out at a time: about three hundred words. */
const batch = 5;

/** What an agent has to know before its first passage. */
export function rules(language) {
  return `${systemPrompt(language)}

Отрывков даётся несколько, над каждым строка с его ключом. Повтори её над записями этого отрывка:
=== 3:120
1 | il | | он
=== 3:455
...`;
}

/** The next passages of agent `agent` out of `agents`, counted from 1; "" when its stretch is done. The stretches are of the whole book, so they stay put as it fills. */
export function next(book, agent, agents) {
  const pending = book.pending(stretches(book.passages, agents)[agent - 1]);
  return pending.slice(0, batch).map((passage) => {
    const left = book.left(passage);
    return `=== ${passage.id}\n${question(passage, left.size < passage.words.length ? [...left] : null)}`;
  }).join("\n\n");
}

/** Keeps what is right in an answer; returns a line about each passage, naming the words still to explain. */
export function answer(book, content) {
  const parts = content.split(/^===\s*/m).slice(1);
  if (!parts.length) throw new Error("No line like \"=== 3:120\" says which passage this answers, so nothing was kept.");
  return parts.map((part) => {
    const [id] = part.split(/\s/, 1);
    const passage = book.passages.find((candidate) => candidate.id === id);
    if (!passage) return `${id}: no such passage`;
    const free = book.left(passage);
    const entries = readAnswer(part, free);
    if (isMisnumbered(passage.text, entries)) {
      const [{ words: [number], lemma }] = strays(passage.text, entries);
      return `${id}: not kept, the numbers slipped or it answers another passage: ${number} is “${spellingsOf(passage.text)[number - 1]}”, not “${lemma}”. Answer again: ${[...book.left(passage)].join(", ")}`;
    }
    if (entries.length) book.add(passage, entries);
    return `${id}: ${free.size ? `still to explain: ${[...free].join(", ")}` : "done"}`;
  });
}
