// What is known about a passage's words before the model explains them:
// which neighbours are one expression, which dictionary sense fits, and for
// a word no dictionary has, what else was found. Code gathers the choices, a
// decision model picks between them, and the model that writes is given only
// what was picked.
import { decide } from "./Decisions.mjs";
import { Lexicon, bare } from "./Lexicon.mjs";
import { persist } from "./Persist.mjs";
import { Sources } from "./Sources.mjs";

const longestExpression = 4;
/** How sure a decision has to be to count. Measured on a finished book: below these it is wrong too often to help. */
const sureExpression = 0.6;
const sureSense = 0.7;
const longestNote = 160;

/** The words of a numbered passage, `{ spelling, joined }`; `joined` tells how a word follows the one before it: " ", "-", or "" when something stands between them. */
function wordsOf(text) {
  let end = 0;
  return [...text.matchAll(/([^\s[\]]+)\[\d+\]/g)].map(({ 0: whole, 1: spelling, index }) => {
    const between = text.slice(end, index);
    end = index + whole.length;
    const joined = between === "" && spelling.startsWith("-") ? "-" : /^[ \u00A0]$/.test(between) && /^\p{L}/u.test(spelling) ? " " : "";
    return { spelling, joined };
  });
}

export class Notes {
  #settings;
  #lexicon;
  #sources;

  static async open(settings, book, dictionaries) {
    const notes = new Notes();
    notes.#settings = settings;
    notes.#lexicon = await Lexicon.open(book.bookLanguage, dictionaries);
    notes.#sources = new Sources(settings, book);
    return notes;
  }

  /** What was found, in the order of the text: `{ words, lemma, note }`, the numbers of the words, their headword and what is known. */
  async about(passage, waiting = () => {}) {
    const text = passage.text.replace(/\[\d+\]/g, "");
    const words = wordsOf(passage.text);
    const ask = (questions) => persist(() => decide(this.#settings, text, questions), waiting);
    const expressions = await this.#expressions(words, ask);
    const taken = new Set(expressions.flatMap(({ at }) => at));
    const single = await this.#singleWords(words, passage, taken, ask);
    return [...expressions, ...single].sort((a, b) => a.at[0] - b.at[0])
      .map(({ at, name, note }) => ({ words: at.map((index) => index + 1), lemma: name, note: note.slice(0, longestNote) }));
  }

  /** The expressions the dictionaries have that begin at each word, told from words that only happen to meet. */
  async #expressions(words, ask) {
    const found = [];
    for (let first = 0; first < words.length; first++) {
      let names = [""];
      for (let index = first; index < Math.min(words.length, first + longestExpression); index++) {
        const { spelling, joined } = words[index];
        if (index > first && !joined) break;
        const headwords = await this.#lexicon.headwords(spelling);
        names = names.flatMap((name) => headwords.map((word) => name + (index > first ? joined : "") + word));
        if (index === first) continue;
        for (const name of names) {
          const note = await this.#lexicon.expression(name);
          if (!note) continue;
          const at = Array.from({ length: index - first + 1 }, (_, offset) => first + offset);
          found.push({ at, name, note });
          break;
        }
      }
    }
    const answers = await ask(found.map(({ at, name, note }) => ({
      ask: `What are the words “${at.map((index) => words[index].spelling).join(" ")}” in this text?`,
      options: { expression: `the expression “${name}”, meaning: ${note.slice(0, longestNote)}`, separate: "separate words that only happen to stand side by side, each in its own usual meaning" },
    })));
    const sure = found.map((candidate, index) => ({ ...candidate, ...answers[index] })).filter(({ choice, sure }) => choice === "expression" && sure >= sureExpression);
    // Two that share a word cannot both be right; the longer one says more.
    const taken = new Set();
    return sure.sort((a, b) => b.at.length - a.at.length || b.sure - a.sure).filter(({ at }) => {
      if (at.some((index) => taken.has(index))) return false;
      at.forEach((index) => taken.add(index));
      return true;
    });
  }

  /** The sense of every other word, or what else there is about it. */
  async #singleWords(words, passage, taken, ask) {
    const questions = [];
    for (const [index, { spelling }] of words.entries()) {
      if (taken.has(index)) continue;
      const near = words.slice(Math.max(0, index - 3), index + 4).map((word) => word.spelling).join(" ");
      const senses = await this.#lexicon.senses(spelling);
      if (senses.length) {
        questions.push({
          at: [index],
          found: senses.map(({ word, sense }) => ({ name: word, note: sense })),
          ask: `Which meaning does “${spelling}” have in this text, where it stands in “${near}”?`,
          options: { ...Object.fromEntries(senses.map(({ word, partOfSpeech, sense }, option) => [`m${option}`, `${word}, ${partOfSpeech}: ${sense.slice(0, longestNote)}`])), none: "none of these: here it is a name, a function word, or means something else" },
        });
      } else if (await this.#lexicon.isUnknown(spelling)) {
        const texts = await this.#sources.about(spelling, passage);
        if (!texts.length) continue;
        questions.push({
          at: [index],
          found: texts.map((note) => ({ name: bare(spelling), note })),
          ask: `Which of these says best who or what “${spelling}” is in this text?`,
          options: { ...Object.fromEntries(texts.map((note, option) => [`m${option}`, note])), none: "none of these says what it is" },
        });
      }
    }
    const answers = await ask(questions);
    return questions.flatMap(({ at, found }, index) => {
      const { choice, sure } = answers[index];
      return choice === "none" || sure < sureSense ? [] : [{ at, ...found[Number(choice.slice(1))] }];
    });
  }
}
