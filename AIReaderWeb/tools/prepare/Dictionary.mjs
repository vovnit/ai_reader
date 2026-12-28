// Points an explained word to its entry in the dictionary the apps ship
// with, and to the sense it has in its place. The explanation already says
// what the word means there, so the sense is the one worded most like it: a
// model asked to choose from a list thinks about every word, costs three
// times as much and leaves more of them out.
import { openAsBlob } from "node:fs";
import { normalizeWord } from "../../src/Domain/Dictionary/WordNormalizer.js";
import { DictionaryDatabase, packMetadata } from "../../src/Services/DictionaryDatabase.js";

const file = new URL("../../dictionary.sqlite3", import.meta.url);
const pack = { id: 0, name: "", kind: "bundled" };

/** What a French lemma may carry before its headword: ne pas savoir, se tromper, l'air. */
const carried = /^(?:ne pas |se |s'|l'|la |les? |une? )+/;
/** The words an expression can be looked up under; its ne, à and y say nothing about it. */
const telling = new Set(["noun", "verb", "adj"]);

const wordsOf = (text) => text.toLowerCase().replace(/ё/g, "е").match(/\p{L}+/gu) ?? [];

/** How alike two words are, from 0 to 1, by how they begin: endings change with the grammar. */
function likeness(a, b) {
  if (a === b) return 1;
  let same = 0;
  while (same < a.length && a[same] === b[same]) same++;
  return same < 3 ? 0 : same / Math.max(a.length, b.length);
}

/** The likeness of the most alike words of a meaning and a sense; the meaning's не and в count only when there is nothing longer. */
function closeness(meaning, sense) {
  const words = wordsOf(meaning);
  const long = words.filter((word) => word.length > 2);
  return Math.max(0, ...(long.length ? long : words).flatMap((a) => wordsOf(sense).map((b) => likeness(a, b))));
}

export class Dictionary {
  #database;
  #found = new Map();

  /** The dictionary for books in `language`, or null when the bundled one is of another. */
  static async open(language) {
    const blob = await openAsBlob(file);
    if ((await packMetadata(blob)).target_language !== language) return null;
    const dictionary = new Dictionary();
    dictionary.#database = new DictionaryDatabase(null, async () => blob);
    return dictionary;
  }

  /**
   * The entry for an explanation of the words `spellings`: `{ word, sense }`,
   * the headword and the sense in the dictionary's words, "" when none is
   * clearly the one; or null when there is no such entry.
   */
  async reference(spellings, { lemma, meaning }) {
    const articles = (await Promise.all(spellings.map((spelling) => this.#articles(spelling)))).flat();
    const name = normalizeWord(lemma.replace(/\(.*?\)/g, ""));
    const under = (headword) => articles.filter((article) => normalizeWord(article.lemma) === headword);
    const own = [under(name), under(name.replace(carried, ""))].find((found) => found.length);
    // Of an expression, the word that shares its meaning; it has to be closer, being only a part.
    const candidates = own ?? articles.filter(({ partOfSpeech }) => telling.has(partOfSpeech));

    let best = { word: own?.[0].lemma, sense: "", score: own ? 0.5 : 0.6 };
    for (const article of candidates) {
      for (const sense of article.senses) {
        const score = closeness(meaning, sense);
        if (score > best.score || (!best.sense && score === best.score)) best = { word: article.lemma, sense, score };
      }
    }
    return best.word ? { word: best.word, sense: best.sense } : null;
  }

  async #articles(spelling) {
    if (!this.#found.has(spelling)) {
      const search = async (word) => (await this.#database.lookup(word, [pack])).articles;
      const whole = await search(spelling);
      // l'air, s'écria: the word after the apostrophe.
      this.#found.set(spelling, whole.length ? whole : await search(spelling.split(/['’]/).pop()));
    }
    return this.#found.get(spelling);
  }
}
