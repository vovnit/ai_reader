// What a prepared book says about the words of one chapter: each entry is
// an expression of one to four words with its meaning, at its own place, so
// the same word elsewhere can mean something else. The files are made by
// `tools/prepare.mjs` and travel inside the EPUB. The reader of them is the
// other apps' `PreparedChapter`, rule for rule.
//
// A place is a paragraph and a range in its letters. The apps count
// characters differently, keep spaces differently and split words
// differently, but they agree on a paragraph's letters and digits.

/** Where a chapter's file is in the EPUB. */
export const preparedPath = (chapter) => `META-INF/aireader-words/${chapter}.json`;

/** A text's letters and digits alone. */
export const lettersOf = (text) => text.replace(/[^\p{L}\p{N}]+/gu, "");
/** How many there are, a character outside the basic plane counting once, as in the other apps. */
export const letterCount = (text) => [...lettersOf(text)].length;

/**
 * The explanation for the word at `start`..`end` of the chapter's text, or
 * null when the file has none. `file` is the parsed JSON:
 * `{ paragraphs: [{ letters, entries: [{ at: [[from, to]], lemma, form_note, meaning, dictionary }] }] }`,
 * `dictionary` being its entry there and the sense it has here, `{ word, sense }`, if any.
 */
export function preparedExplanation(file, chapterText, start, end) {
  if (!Array.isArray(file?.paragraphs)) return null;
  const paragraphStart = chapterText.lastIndexOf("\n", start - 1) + 1;
  const newline = chapterText.indexOf("\n", start);
  const letters = lettersOf(chapterText.slice(paragraphStart, newline < 0 ? undefined : newline));
  const alike = file.paragraphs.filter((paragraph) => paragraph.letters === letters);
  if (!letters || !alike.length) return null;
  // “— Oui.” may stand in a chapter many times; the first here is the first there.
  const before = alike.length > 1
    ? chapterText.slice(0, paragraphStart).split("\n").filter((paragraph) => lettersOf(paragraph) === letters).length
    : 0;
  const { entries } = alike[Math.min(before, alike.length - 1)];
  const from = letterCount(chapterText.slice(paragraphStart, start));
  const to = from + letterCount(chapterText.slice(start, end));
  const entry = entries.find(({ at }) => at.some(([first, last]) => first < to && from < last));
  // Written from the book itself, not guessed for want of a dictionary entry.
  return entry ? { lemma: entry.lemma, formNote: entry.form_note, meaning: entry.meaning, guessed: false, confidence: 1, reference: entry.dictionary ?? null } : null;
}
