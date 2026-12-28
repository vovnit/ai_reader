// Preparing a book by the agents of an AI harness, such as Claude Code,
// which are themselves the model: each takes the next passages of its own
// stretch, and hands its answers back to be checked and kept. Every call is
// a process of its own; what they share is the progress file, a line an
// answer. `Skill/skills/prepare-book/SKILL.md` tells the agents how.
import { stretches } from "./Agents.mjs";
import { question, readEntries, systemPrompt } from "./Prompt.mjs";

/** Passages handed out at a time: about three hundred words. */
const batch = 5;

/** What an agent has to know before its first passage. */
export function rules(language) {
  return `${systemPrompt(language)}

Отрывков даётся несколько, у каждого свой ключ вида 3:120. Ответ — один JSON-объект, где под ключом каждого отрывка стоит список его записей:
{"3:120": [{"w": [2, 3], "lemma": "...", "form_note": "...", "meaning": "..."}], "3:455": [...]}`;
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
  let json = null;
  try {
    json = JSON.parse(content.slice(content.indexOf("{"), content.lastIndexOf("}") + 1));
  } catch (error) {
    throw new Error(`The answer is not JSON, so nothing was kept: ${error.message}`);
  }
  return Object.entries(json).map(([id, items]) => {
    const passage = book.passages.find((candidate) => candidate.id === id);
    if (!passage) return `${id}: no such passage`;
    const free = book.left(passage);
    const entries = readEntries(Array.isArray(items) ? items : items?.entries, free);
    if (entries?.length) book.add(passage, entries);
    return `${id}: ${free.size ? `still to explain: ${[...free].join(", ")}` : "done"}`;
  });
}
