// Cuts a book into the passages the model is asked about, one a request:
// whole sentences, about sixty words, never across a chapter. Every word is
// numbered in the text itself, so an answer can only be about a place.
import { letterCount } from "../../src/Domain/Reading/PreparedChapter.js";
import { wordsIn } from "../../src/Domain/Reading/WordContext.js";

const passageWords = 60;
/** A sentence longer than this is cut: the answer about it would not fit. */
const longestPassage = 90;
/** Characters of the text before a passage, shown so its first words have a context. */
const contextBefore = 400;

/** The chapter's words in order: where each is in the text, its paragraph, its range in the paragraph's letters, and how many words its sentence has if it starts one. */
function chapterWords(text, language) {
  const sentences = new Intl.Segmenter(language || undefined, { granularity: "sentence" });
  const words = [];
  let paragraphStart = 0;
  text.split("\n").forEach((paragraph, index) => {
    const found = wordsIn(paragraph, language).filter(({ start, end }) => /\p{L}/u.test(paragraph.slice(start, end)));
    const starts = [...sentences.segment(paragraph)].map((sentence) => sentence.index);
    let letters = 0;
    let counted = 0;
    let sentence = -1;
    for (const { start, end } of found) {
      const from = letters + letterCount(paragraph.slice(counted, start));
      const to = from + letterCount(paragraph.slice(start, end));
      const now = starts.findLastIndex((at) => at <= start);
      const next = starts[now + 1] ?? paragraph.length;
      const sentenceLength = now === sentence ? 0 : found.filter((word) => word.start >= start && word.start < next).length;
      words.push({ start: paragraphStart + start, end: paragraphStart + end, paragraph: index, at: [from, to], sentenceLength });
      [letters, counted, sentence] = [to, end, now];
    }
    paragraphStart += paragraph.length + 1;
  });
  return words;
}

function passage(chapter, text, words, end) {
  let numbered = "";
  words.forEach((word, index) => {
    numbered += `${text.slice(word.start, word.end)}[${index + 1}]${text.slice(word.end, words[index + 1]?.start ?? end)}`;
  });
  const before = text.slice(Math.max(0, words[0].start - contextBefore), words[0].start);
  return {
    // Where it is; with its text, enough to know it again on the next run.
    id: `${chapter}:${words[0].start}`,
    chapter,
    text: numbered.replaceAll("\uFFFC", "").trim(),
    before: before.length === contextBefore ? before.slice(before.search(/\s/) + 1).trim() : before.trim(),
    words: words.map(({ paragraph, at }) => ({ paragraph, at })),
  };
}

/** `chapters` are the texts of the book's chapters. */
export function passagesOf(chapters, language) {
  return chapters.flatMap((text, chapter) => {
    const groups = [];
    for (const word of chapterWords(text, language)) {
      const group = groups.at(-1);
      const full = !group || group.length >= longestPassage || (word.sentenceLength && group.length + word.sentenceLength > passageWords);
      if (full) groups.push([word]);
      else group.push(word);
    }
    return groups.map((words, index) => passage(chapter, text, words, groups[index + 1]?.[0].start ?? text.length));
  });
}
