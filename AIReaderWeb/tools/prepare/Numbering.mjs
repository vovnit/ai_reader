// Notices an answer whose numbers have slipped: a model that miscounts gives
// every word after that its neighbour's explanation, and nothing else about
// the answer looks wrong. The lemma shows it, being the neighbour's too.

const letters = (word) => word.toLowerCase().replace(/[^\p{L}]/gu, "");
/** How far a number slips, in words. */
const reach = 2;
/** One entry may name its neighbour rightly, as "had" does in "had to go"; a slip goes on. */
const slipped = 3;

/** The spellings of a passage's words, the first being number 1. */
export const spellingsOf = (text) => [...text.matchAll(/([^\s[\]]+)\[\d+\]/g)].map(([, spelling]) => spelling);

/** The entries whose lemma is a word beside theirs and unlike their own. */
export function strays(text, entries) {
  const spellings = spellingsOf(text).map(letters);
  return entries.filter(({ words, lemma }) => {
    const named = lemma.split(/[\s()…-]+/).map(letters).filter(Boolean);
    const own = words.map((number) => spellings[number - 1] ?? "");
    if (named.some((name) => own.some((word) => word[0] === name[0]))) return false;
    const [first, last] = [words[0] - 1, words.at(-1) - 1];
    const beside = [...spellings.slice(Math.max(0, first - reach), first), ...spellings.slice(last + 1, last + 1 + reach)];
    return named.some((name) => beside.includes(name));
  });
}

/** Whether the numbers of these entries have slipped, so that none of them can be trusted. */
export const isMisnumbered = (text, entries) => strays(text, entries).length >= slipped;
