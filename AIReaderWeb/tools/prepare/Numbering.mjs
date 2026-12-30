// Notices an answer that belongs to other words: its numbers have slipped, so
// that every word gets a neighbour's explanation, or it is another passage's
// altogether. Nothing else about such an answer looks wrong. The lemma shows
// it, being unlike the words it is given for.

const letters = (word) => word.toLowerCase().replace(/[^\p{L}]/gu, "");
/** "went" is rightly unlike "go", and "was" unlike "be"; but not one word after another. So many out of so many neighbours are too many. */
const tooMany = 4;
const neighbours = 8;

/** The spellings of a passage's words, the first being number 1. */
export const spellingsOf = (text) => [...text.matchAll(/([^\s[\]]+)\[\d+\]/g)].map(([, spelling]) => spelling);

/** Whether an entry's lemma has nothing in common with its words. */
function isUnlike({ words, lemma }, spellings) {
  const named = lemma.split(/[\s()…'’-]+/).map(letters).filter(Boolean);
  const own = words.map((number) => letters(spellings[number - 1] ?? "")).filter(Boolean);
  return named.length > 0 && own.length > 0
    && !named.some((name) => own.some((word) => word[0] === name[0] || word.includes(name) || name.includes(word)));
}

/** The entries unlike their words, where they come so close together that the answer cannot be trusted; empty when it can. */
export function strays(text, entries) {
  const spellings = spellingsOf(text);
  const inOrder = [...entries].sort((a, b) => a.words[0] - b.words[0]);
  for (let first = 0; first < inOrder.length; first++) {
    const unlike = inOrder.slice(first, first + neighbours).filter((entry) => isUnlike(entry, spellings));
    if (unlike.length >= tooMany) return unlike;
  }
  return [];
}

/** Whether these entries belong to other words, so that none of them can be trusted. */
export const isMisnumbered = (text, entries) => strays(text, entries).length > 0;
