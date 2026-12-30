// Where else to learn about a word no dictionary has: the sentences of the
// book that used it before, and Wiktionary. Only the word itself is sent out,
// never the book's text; and a name is not looked up outside, since what is
// written about a character may tell how the book ends.
import { excerpt } from "../../src/Domain/Search/BookSearch.js";
import { send } from "../../src/Services/Http.js";
import { usesMock } from "../../src/Services/Settings.js";
import { bare, formOf } from "./Lexicon.mjs";
import { spellingsOf } from "./Numbering.mjs";

/** The first sentences with a word: a book introduces what it invents. */
const mostSentences = 3;
const mostDefinitions = 4;
/** A word in more passages than this needs no introduction: an article a dictionary leaves out, or a main character. */
const common = 20;

const plain = (html) => html.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

export class Sources {
  #places = new Map();
  #passages = new Map();
  #defined = new Map();
  #written = new Set();
  #settings;
  #language;

  constructor(settings, book) {
    this.#settings = settings;
    this.#language = book.bookLanguage;
    book.passages.forEach((passage, index) => {
      const spellings = spellingsOf(passage.text);
      for (const word of new Set(spellings.map(bare))) this.#passages.set(word, (this.#passages.get(word) ?? 0) + 1);
      for (const spelling of spellings) {
        const word = bare(spelling);
        const places = this.#places.get(word) ?? [];
        this.#places.set(word, places);
        if (places.length < mostSentences && places.at(-1)?.index !== index) places.push({ index, passage, spelling });
        if (/^\P{L}*\p{Ll}/u.test(spelling)) this.#written.add(word);
      }
    });
  }

  /** What there is about the word in `passage`: a list of short texts. */
  async about(spelling, passage) {
    const word = bare(spelling);
    if (this.#passages.get(word) > common) return [];
    const places = this.#places.get(word) ?? [];
    // Nothing from further on: it may give the story away.
    const here = places.findIndex((place) => place.passage === passage);
    const earlier = (here < 0 ? places : places.slice(0, here)).filter((place) => place.passage.chapter <= passage.chapter);
    const sentences = earlier.map((place) => {
      const text = place.passage.text.replace(/\[\d+\]/g, "");
      const start = text.indexOf(place.spelling);
      return excerpt(text, start, start + place.spelling.length).excerpt;
    });
    return [...sentences, ...(this.#written.has(word) ? await this.#wiktionary(word) : [])];
  }

  #wiktionary(word) {
    if (usesMock(this.#settings)) return [];
    if (!this.#defined.has(word)) this.#defined.set(word, this.#fetch(word));
    return this.#defined.get(word);
  }

  /** The explanations can do without: a failure here only leaves a word with less to go by. */
  async #fetch(word, isForm = false) {
    try {
      const { status, text } = await send(`https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(word)}`, { headers: { "User-Agent": "dictionary-lookup" }, seconds: 15 });
      if (status !== 200) return [];
      const entries = JSON.parse(text)[this.#language.slice(0, 2)] ?? [];
      const definitions = entries.flatMap((entry) => entry.definitions.map(({ definition }) => plain(definition))).filter(Boolean).slice(0, mostDefinitions);
      // "past of whicker" says nothing by itself; what whicker means does.
      const lemma = !isForm && definitions.length ? definitions[0].match(formOf)?.[1] : null;
      return lemma ? await this.#fetch(lemma, true) : definitions;
    } catch {
      return [];
    }
  }
}
