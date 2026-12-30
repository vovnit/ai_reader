// What is gathered about a passage before the model explains it: the
// dictionary's choices, a stand-in decision model's picks between them, and
// the book's own earlier sentences for a name.
import { createServer } from "node:http";
import { Book } from "../prepare/Book.mjs";
import { Lexicon } from "../prepare/Lexicon.mjs";
import { Notes } from "../prepare/Notes.mjs";
import { passagesOf } from "../prepare/Passages.mjs";
import { question, systemPrompt, withHeadwords } from "../prepare/Prompt.mjs";
import { check } from "./Check.mjs";

/** A decision service answering each question with `pick(ask, options)`: `[choice, probability]`. */
async function decisionServer(pick) {
  const requests = [];
  const server = createServer(async (request, response) => {
    let body = "";
    for await (const part of request) body += part;
    const { state, questions } = JSON.parse(body);
    requests.push({ url: request.url, state, questions });
    const answers = Object.fromEntries(Object.entries(questions).map(([name, { instructions, criteria }]) => {
      const [choice, sure] = pick(instructions, criteria);
      return [name, { type: "choice", choice, probabilities: { [choice]: sure } }];
    }));
    response.writeHead(requests.length === 1 ? 503 : 200, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ answers }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const close = () => {
    server.closeAllConnections();
    server.close();
  };
  return { settings: { endpoint: `http://127.0.0.1:${server.address().port}/v1`, model: "m", apiKey: "" }, requests, close };
}

const optionWith = (options, text) => Object.keys(options).find((name) => options[name].includes(text));

export async function checkPreparedNotes() {
  const lexicon = await Lexicon.open("fr", []);
  check("a written form leads to its headword", (await lexicon.headwords("étoiles")).includes("étoile"), (await lexicon.headwords("étoiles")).join());
  check("a name is unknown to the dictionary", (await lexicon.isUnknown("Zorglub")) && !(await lexicon.isUnknown("nuit")));

  const chapters = ["Zorglub était un vieux roi. Il aimait les étoiles.\n" + "Le petit chat dort bien. ".repeat(12), "Zorglub regarda les étoiles parce que la nuit était belle.\n" + "Le petit chat dort bien. ".repeat(12) + "\nZorglub mourut."];
  const book = Object.assign(new Book(), { bookLanguage: "fr", passages: passagesOf(chapters, "fr") });
  const { settings, requests, close } = await decisionServer((ask, options) => {
    if (options.expression) return ["expression", ask.includes("parce que") ? 0.9 : 0.5];
    if (ask.includes("“Zorglub”")) return [optionWith(options, "vieux roi") ?? "none", 0.9];
    if (ask.includes("“étoiles”")) return [optionWith(options, "звезда"), 0.9];
    return ask.includes("“regarda”") ? ["m0", 0.4] : ["none", 0.9];
  });
  let waits = 0;
  const notes = await Notes.open(settings, book, []);
  const passage = book.passages.find(({ chapter, text }) => chapter === 1 && text.includes("parce"));
  const found = await notes.about(passage, () => waits++);
  close();
  const shown = found.map(({ words, lemma, note }) => `${words.join()} ${lemma}: ${note}`);
  check("a busy decision service is waited for", waits === 1 && requests.every(({ url }) => url === "/v1/systemone"), `${waits}`);
  check("neighbours that are an expression are noted together", shown.some((line) => line.startsWith("5,6 parce que: ")), shown.join(" | "));
  check("a word is noted with the sense picked, under its headword", shown.some((line) => line.startsWith("4 étoile: ") && line.includes("звезда")), shown.join(" | "));
  check("a name is noted with what the book said of it before", shown.some((line) => line.startsWith("1 zorglub: Zorglub était un vieux roi")), shown.join(" | "));
  check("what is unsure, or none of the choices, is left out", found.length === 3, shown.join(" | "));
  check("nothing from further on in the book is offered", !JSON.stringify(requests).includes("mourut"));

  check("the notes go along with the passage", question(passage, null, found).includes("\nВыписки:\n1 zorglub: ") && !question(passage).includes("Выписки"));
  check("the model is told the book's language", systemPrompt("Russian", "en").includes("английский") && !systemPrompt("Russian").includes("английский"));
  const entry = (words, lemma) => ({ words, lemma, form_note: "", meaning: "x" });
  const spellings = ["“Knives", "and", "Alex", "fell", "away"];
  const headwords = withHeadwords([entry([1], "knives"), entry([3], "Alex"), entry([4, 5], "fall")],
    [{ words: [1], lemma: "knife" }, { words: [3], lemma: "alex" }, { words: [4, 5], lemma: "fall away" }], spellings);
  check("a word only copied gets its headword from the notes", headwords.map(({ lemma }) => lemma).join() === "knife,Alex,fall", headwords.map(({ lemma }) => lemma).join());
}
