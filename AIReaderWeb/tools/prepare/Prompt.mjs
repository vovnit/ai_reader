// What the model is asked about one passage, and how its answer is read:
// every word explained where it stands, together with the words it forms an
// expression with.
import { normalizeWord } from "../../src/Domain/Dictionary/WordNormalizer.js";

/** Room for a passage's entries. */
export const maxTokens = 6000;
/** What a word costs, question and answer together: an estimate, not a measurement. */
export const tokensPerWord = 60;
export const longestEntry = 4;

const languageNames = new Intl.DisplayNames("ru", { type: "language" });

/** What to do with the dictionary notes that come with a passage. */
const aboutNotes = `

К отрывку приложены выписки: номера слов, словарная форма, значение. Слова, выписанные вместе, — одна запись. Значение скажи так, как оно звучит в этом предложении; если выписка к месту не подходит, не следуй ей.`;

/** `language` is the one the explanations are written in, `bookLanguage` the code of the book's, if known. */
export function systemPrompt(language, bookLanguage = "", withNotes = false) {
  return `Ты готовишь книгу на иностранном языке для читателя, который этот язык учит. Он нажмёт на любое слово и увидит, что оно значит именно в этом месте.

Тебе дают отрывок, где после каждого слова стоит его номер: Il[1] avait[2] l'air[3] content[4]. У чисел, записанных цифрами, номера нет: их пропускай, номер всегда бери тот, что стоит сразу после слова. Раздели слова отрывка на записи и объясни каждую.

Запись — это одно слово или два, три, четыре слова, которые здесь понимаются только вместе:
- устойчивое выражение (avoir l'air, tout à coup, by the way);
- составная форма глагола (avait mangé, will have gone), возвратный или фразовый глагол (se souvenir, give up);
- глагол или прилагательное с предлогом, если предлог меняет смысл (tenir à);
- отрицание вместе с тем, что оно окружает (ne sait pas).
Слова записи могут стоять не подряд. Свободные сочетания не объединяй: каждое слово в них — отдельная запись. Больше четырёх слов в записи не бывает.

Для каждой записи напиши:
- номера её слов через запятую;
- начальную (словарную) форму слова или всего выражения, на языке книги${bookLanguage ? ` (${languageNames.of(bookLanguage)}), а не примеров` : ""};
- коротко, в какой форме это стоит в тексте («мн. ч.», «прош. вр., 3 л. ед. ч.»); пусто, если это и есть начальная форма;
- что это значит здесь, в этом предложении, коротко, как в карманном словаре. Не перечисляй других значений.

Одно и то же слово в разных местах отрывка — разные записи: в каждом месте своё значение.
Слово с апострофом (l'homme, qu'il) объясни целиком.
Имя или название объясни только по отрывку, а не по тому, что ты знаешь о книге. Не рассказывай, что случится дальше.

Ответ — только записи, каждая на своей строке, четыре поля через «|», без пояснений вокруг; форма и значение — на языке «${language}». Для примера выше по-русски:
1 | il | | он
2,3 | avoir l'air | имперф., 3 л. ед. ч. | выглядел
4 | content | | довольным
Каждый номер отрывка должен войти ровно в одну запись, ни одного не пропускай.${withNotes ? aboutNotes : ""}`;
}

/** `missing`, when an answer left words out, are the numbers still to explain; `notes` are what `Notes` found about the words. */
export function question(passage, missing = null, notes = []) {
  return [
    passage.before ? `Перед отрывком (только для понимания, не объясняй):\n${passage.before}\n` : null,
    `Отрывок:\n${passage.text}`,
    notes.length ? `\nВыписки:\n${notes.map(({ words, lemma, note }) => `${words.join(",")} ${lemma}: ${note}`).join("\n")}` : null,
    // Said again: an entry refused for its length would only come back.
    missing ? `\nБольше четырёх слов в записи не бывает: длинное выражение раздели.\nОбъясни только слова с номерами: ${missing.join(", ")}.` : null,
  ].filter((part) => part !== null).join("\n");
}

/**
 * The entries in an answer, `{ words, lemma, form_note, meaning }`, a line
 * each: JSON would more than double what the model has to write. `free` is
 * the set of numbers not explained yet; the ones an entry takes are removed
 * from it, so no word gets two. A line that breaks the rules is left out,
 * and its words stay free; so is one of more than `longest` words.
 */
export function readAnswer(content, free, longest = longestEntry) {
  const entries = [];
  for (const line of content.split("\n")) {
    const [numbers, lemma, ...rest] = line.split("|").map((field) => field.trim());
    // A model may leave the empty note out altogether.
    const [form_note, meaning] = rest.length > 1 ? [rest[0], rest.slice(1).join("|")] : ["", rest[0]];
    if (!/^\d+(\s*,\s*\d+)*$/.test(numbers) || !lemma || !meaning) continue;
    const words = [...new Set(numbers.split(",").map(Number))].sort((a, b) => a - b);
    if (words.length > longest || !words.every((word) => free.has(word))) continue;
    words.forEach((word) => free.delete(word));
    entries.push({ words, lemma, form_note, meaning });
  }
  return entries;
}

/** The entries with the headword from the notes where the model only copied the word as it stands: "knives" is under "knife". */
export function withHeadwords(entries, notes, spellings) {
  const headwords = new Map(notes.map(({ words, lemma }) => [words.join(), lemma]));
  return entries.map((entry) => {
    const headword = headwords.get(entry.words.join());
    const written = entry.words.map((number) => normalizeWord(spellings[number - 1])).join(" ");
    const lemma = normalizeWord(entry.lemma);
    return headword && lemma === written && lemma !== headword ? { ...entry, lemma: headword } : entry;
  });
}

/** Stands in for the model at `mock://ai`: every word asked about explained by its spelling, the first two of a passage together. */
export function mockAnswer(text) {
  const asked = text.match(/^Объясни только слова с номерами: (.+)\.$/m)?.[1].split(", ").map(Number);
  const words = [...text.matchAll(/([^\s[\]]+)\[(\d+)\]/g)].map(([, spelling, number]) => ({ spelling, number: Number(number) }));
  const groups = asked ? words.filter(({ number }) => asked.includes(number)).map((word) => [word])
    : [words.slice(0, 2), ...words.slice(2).map((word) => [word])];
  return groups.map((group) => {
    const spelling = group.map((word) => word.spelling).join(" ");
    return `${group.map((word) => word.number).join(",")} | ${spelling.toLowerCase()} | | «${spelling}» на этом месте (макет)`;
  }).join("\n");
}
