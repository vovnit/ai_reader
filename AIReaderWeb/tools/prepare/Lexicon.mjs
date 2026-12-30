// What the dictionaries say about a word or an expression before anything is
// asked: its headwords, and the senses it may have. Several packs serve one
// book: the first is the one the reader sees, the others fill its gaps.
import { normalizeWord } from "../../src/Domain/Dictionary/WordNormalizer.js";
import { Dictionary } from "./Dictionary.mjs";

/** Kinds of words whose senses differ enough to choose between. */
const telling = new Set(["noun", "verb", "adj", "adv"]);
/** "simple past of go": the English packs have no table of forms, but say so in the entry. */
export const formOf = /^(?:[\p{L}-]+ )*?(?:past|participle|plural|singular|present|gerund|comparative|superlative|form|spelling)\b.*? of ([\p{L}' -]+)(?:[.:;(].*)?$/iu;
/** Says nothing about what an expression means. */
const isEmpty = (sense) => sense.startsWith("Used other than figuratively") || formOf.test(sense);
/** The longest list worth choosing from. */
const mostSenses = 14;

/** A spelling as the dictionaries have it: man's is under man. */
export const bare = (spelling) => normalizeWord(spelling).replace(/'s$/, "");

export class Lexicon {
  #dictionaries;

  /** `files` are the packs for a book in `language`; without any, the bundled one, if it is of that language. */
  static async open(language, files) {
    const lexicon = new Lexicon();
    lexicon.#dictionaries = (await Promise.all((files.length ? files : [undefined]).map((file) => Dictionary.open(language, file)))).filter(Boolean);
    return lexicon;
  }

  /** The word itself and the headwords it may be a form of. */
  async headwords(spelling) {
    const word = bare(spelling);
    const found = new Set([word]);
    for (const dictionary of this.#dictionaries) {
      for (const { lemma, senses } of await dictionary.articles(word)) {
        // A letter's own entry is what "didn't" finds after its apostrophe.
        if (lemma.length > 1) found.add(normalizeWord(lemma));
        senses.forEach((sense) => found.add(sense.match(formOf)?.[1] ?? word));
      }
    }
    return [...found].slice(0, 4);
  }

  /** The senses worth choosing between, `{ word, partOfSpeech, sense }`, from the first dictionary that has the word. */
  async senses(spelling) {
    const headwords = await this.headwords(spelling);
    for (const dictionary of this.#dictionaries) {
      const found = [];
      for (const word of headwords) {
        for (const { partOfSpeech, senses } of await this.#under(dictionary, word)) {
          found.push(...senses.filter((sense) => !isEmpty(sense)).map((sense) => ({ word, partOfSpeech, sense })));
        }
      }
      // Known only as a pronoun or an article: another dictionary would only add its rare uses as a noun.
      if (found.length) return found.filter(({ partOfSpeech }) => telling.has(partOfSpeech)).slice(0, mostSenses);
    }
    return [];
  }

  /** Whether no dictionary tells what the word means: it has none, or is there only as a name. */
  async isUnknown(spelling) {
    const articles = await Promise.all(this.#dictionaries.map((dictionary) => dictionary.articles(bare(spelling))));
    return articles.flat().every(({ partOfSpeech }) => partOfSpeech === "name");
  }

  /** What an expression means, its first senses in one line; "" when no dictionary has it. */
  async expression(name) {
    for (const dictionary of this.#dictionaries) {
      const senses = (await this.#under(dictionary, name)).flatMap((article) => article.senses).filter((sense) => !isEmpty(sense));
      if (senses.length) return senses.slice(0, 3).join("; ");
    }
    return "";
  }

  async #under(dictionary, word) {
    return (await dictionary.articles(word)).filter(({ lemma }) => normalizeWord(lemma) === word);
  }
}
