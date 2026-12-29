// What has been answered so far, a line of JSON per passage, written as the
// answers arrive: a run that stops keeps what it paid for. A passage is
// known again by its place, its text and the language, so a changed book or
// another language is asked about afresh, and so is a passage whose answer was
// kept with its numbers slipped.
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { isMisnumbered } from "./Numbering.mjs";

export class Progress {
  #path;
  #language;
  #answers = new Map();

  constructor(path, language) {
    this.#path = path;
    this.#language = language;
    if (!existsSync(path)) return;
    const saved = readFileSync(path, "utf8");
    for (const line of saved.split("\n")) {
      try {
        const { id, text, language: written, entries } = JSON.parse(line);
        if (written !== language) continue;
        if (isMisnumbered(text, entries)) this.#answers.delete(id);
        else this.#answers.set(id, { text, entries });
      } catch {}
    }
    // A run killed while writing leaves half a line; the next starts below it.
    if (saved && !saved.endsWith("\n")) appendFileSync(path, "\n");
  }

  /** The passage's entries, or null when it has not been answered. */
  entries({ id, text }) {
    const answer = this.#answers.get(id);
    return answer?.text === text ? answer.entries : null;
  }

  add({ id, text }, entries) {
    appendFileSync(this.#path, `${JSON.stringify({ id, language: this.#language, text, entries })}\n`);
    this.#answers.set(id, { text, entries });
  }
}
