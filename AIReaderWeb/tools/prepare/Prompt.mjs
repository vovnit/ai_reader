// What the model is asked about one passage, and how its answer is read:
// every word explained where it stands, together with the words it forms an
// expression with.

/** Room for a passage's entries. */
export const maxTokens = 6000;
/** What a word costs, question and answer together: an estimate, not a measurement. */
export const tokensPerWord = 60;
const longestEntry = 4;

/** `language` is the one the explanations are written in. */
export function systemPrompt(language) {
  return `Ты готовишь книгу на иностранном языке для читателя, который этот язык учит. Он нажмёт на любое слово и увидит, что оно значит именно в этом месте.

Тебе дают отрывок, где после каждого слова стоит его номер: Il[1] avait[2] l'air[3] content[4]. Раздели слова отрывка на записи и объясни каждую.

Запись — это одно слово или два, три, четыре слова, которые здесь понимаются только вместе:
- устойчивое выражение (avoir l'air, tout à coup, by the way);
- составная форма глагола (avait mangé, will have gone), возвратный или фразовый глагол (se souvenir, give up);
- глагол или прилагательное с предлогом, если предлог меняет смысл (tenir à);
- отрицание вместе с тем, что оно окружает (ne sait pas).
Слова записи могут стоять не подряд. Свободные сочетания не объединяй: каждое слово в них — отдельная запись. Больше четырёх слов в записи не бывает.

Для каждой записи напиши:
- w — номера её слов;
- lemma — начальная (словарная) форма слова или всего выражения, на языке книги;
- form_note — коротко, в какой форме это стоит в тексте («мн. ч.», «прош. вр., 3 л. ед. ч.»); пусто, если это и есть начальная форма;
- meaning — что это значит здесь, в этом предложении, коротко, как в карманном словаре. Не перечисляй других значений.

Одно и то же слово в разных местах отрывка — разные записи: в каждом месте своё значение.
Слово с апострофом (l'homme, qu'il) объясни целиком.
Имя или название объясни только по отрывку, а не по тому, что ты знаешь о книге. Не рассказывай, что случится дальше.

Ответ — только JSON-объект, без пояснений вокруг; form_note и meaning — на языке «${language}»:
{"entries": [{"w": [2, 3], "lemma": "...", "form_note": "...", "meaning": "..."}]}
Каждый номер отрывка должен войти ровно в одну запись, ни одного не пропускай.`;
}

/** `missing`, when an answer left words out, are the numbers still to explain. */
export function question(passage, missing = null) {
  return [
    passage.before ? `Перед отрывком (только для понимания, не объясняй):\n${passage.before}\n` : null,
    `Отрывок:\n${passage.text}`,
    missing ? `\nОбъясни только слова с номерами: ${missing.join(", ")}.` : null,
  ].filter((part) => part !== null).join("\n");
}

const clean = (value) => (typeof value === "string" ? value.split(/\s+/).filter(Boolean).join(" ") : "");

/** The entries in a reply, or null when it cannot be read; `free` as in `readEntries`. */
export function readAnswer(content, free) {
  try {
    return readEntries(JSON.parse(content.slice(content.indexOf("{"), content.lastIndexOf("}") + 1)).entries, free);
  } catch {
    return null;
  }
}

/**
 * The entries as `{ words, lemma, form_note, meaning }`, or null when `items`
 * is no list. `free` is the set of numbers not explained yet; the
 * ones an entry takes are removed from it, so no word gets two. An entry
 * that breaks the rules is left out, and its words stay free.
 */
export function readEntries(items, free) {
  if (!Array.isArray(items)) return null;

  const entries = [];
  for (const item of items) {
    const words = [...new Set([item?.w].flat().map(Number))].sort((a, b) => a - b);
    const [lemma, form_note, meaning] = [item?.lemma, item?.form_note, item?.meaning].map(clean);
    if (!lemma || !meaning || !words.length || words.length > longestEntry || !words.every((word) => free.has(word))) continue;
    words.forEach((word) => free.delete(word));
    entries.push({ words, lemma, form_note, meaning });
  }
  return entries;
}

/** Stands in for the model at `mock://ai`: every word asked about explained by its spelling, the first two of a passage together. */
export function mockAnswer(text) {
  const asked = text.match(/^Объясни только слова с номерами: (.+)\.$/m)?.[1].split(", ").map(Number);
  const words = [...text.matchAll(/([^\s[\]]+)\[(\d+)\]/g)].map(([, spelling, number]) => ({ spelling, number: Number(number) }));
  const groups = asked ? words.filter(({ number }) => asked.includes(number)).map((word) => [word])
    : [words.slice(0, 2), ...words.slice(2).map((word) => [word])];
  return JSON.stringify({
    entries: groups.map((group) => {
      const spelling = group.map((word) => word.spelling).join(" ");
      return { w: group.map((word) => word.number), lemma: spelling.toLowerCase(), form_note: "", meaning: `«${spelling}» на этом месте (макет)` };
    }),
  });
}
