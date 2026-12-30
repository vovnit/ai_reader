// A prepared book: finding a word's entry by its place — the Kindle check's
// cases, with the same expectations — then the preparation itself: how the
// agents share a book, how an answer is read, and a run against the mock
// that stops, resumes and is read back through a lookup.
import { createServer } from "node:http";
import { mkdtempSync, openAsBlob, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { preparedExplanation, preparedPath } from "../../src/Domain/Reading/PreparedChapter.js";
import { LookupFeature } from "../../src/Features/Lookup/LookupFeature.js";
import { ReaderFeature } from "../../src/Features/Reader/ReaderFeature.js";
import { mockEndpoint } from "../../src/Services/Settings.js";
import { ZipArchive } from "../../src/Support/ZipArchive.js";
import { ZipWriter } from "../../src/Support/ZipWriter.js";
import { prepareBook } from "../prepare.mjs";
import { runAgents, stretches } from "../prepare/Agents.mjs";
import { explainPassage } from "../prepare/Explain.mjs";
import { Book } from "../prepare/Book.mjs";
import { answer, next } from "../prepare/ByHand.mjs";
import { Dictionary } from "../prepare/Dictionary.mjs";
import { isMisnumbered } from "../prepare/Numbering.mjs";
import { passagesOf } from "../prepare/Passages.mjs";
import { mockAnswer, question, readAnswer } from "../prepare/Prompt.mjs";
import { check } from "./Check.mjs";
import { freshEnv } from "./Env.mjs";

const entry = (at, lemma, meaning, dictionary) => ({ at, lemma, form_note: "", meaning, dictionary });
const sample = {
  language: "Russian",
  paragraphs: [
    { letters: "Oui", entries: [entry([[0, 3]], "oui", "первое")] },
    { letters: "Ilnavaitpaslairgai", entries: [entry([[2, 8], [8, 11]], "ne pas avoir", "не имел"), entry([[11, 15]], "l'air", "вид", { word: "air", sense: "воздух" })] },
    { letters: "Oui", entries: [entry([[0, 3]], "oui", "второе")] },
  ],
};
const text = "— Oui.\nIl n’avait pas l’air gai.\n«\u00A0Oui\u00A0!\u00A0»\nNon.";
const meaningOf = (word, from = 0) => {
  const start = text.indexOf(word, from);
  return preparedExplanation(sample, text, start, start + word.length)?.meaning;
};

function checkPlaces() {
  check("a prepared word is found by its place", meaningOf("n’avait") === "не имел" && meaningOf("l’air") === "вид", `${meaningOf("n’avait")} ${meaningOf("l’air")}`);
  check("any word of an expression finds it, however the app splits words", meaningOf("avait") === "не имел" && meaningOf("pas") === "не имел" && meaningOf("air") === "вид");
  check("the same words elsewhere in the chapter are another place", meaningOf("Oui") === "первое" && meaningOf("Oui", 10) === "второе");
  const reference = (word) => preparedExplanation(sample, text, text.indexOf(word), text.indexOf(word) + word.length).reference;
  check("a prepared word points to its dictionary entry, when it has one", reference("air").word === "air" && reference("air").sense === "воздух" && reference("pas") === null);
  check("a word not prepared is not found", meaningOf("gai") === undefined && meaningOf("Non") === undefined);
}

async function checkAgents() {
  check("agents begin spread through the book", JSON.stringify(stretches([1, 2, 3, 4, 5, 6, 7], 3)) === "[[1,2],[3,4,5],[6,7]]", JSON.stringify(stretches([1, 2, 3, 4, 5, 6, 7], 3)));
  const items = Array.from({ length: 40 }, (_, index) => index);
  for (const count of [1, 3, 8, 60]) {
    const seen = [];
    let running = 0;
    let most = 0;
    await runAgents(count, items, async (item, agent) => {
      most = Math.max(most, ++running);
      // The first agent is slow, so the others must take over from it.
      await new Promise((resolve) => setTimeout(resolve, agent === 0 ? 4 : 1));
      running--;
      seen.push(item);
    });
    check(`${count} agents do every passage once`, seen.sort((a, b) => a - b).join() === items.join() && most <= count, `${seen.length} done, ${most} at once`);
  }
  let begun = 0;
  const error = await runAgents(4, items, async () => {
    begun++;
    throw new Error("no");
  }).catch((failure) => failure);
  check("a failure stops every agent", error?.message === "no" && begun === 4, `${begun}`);
}

function checkPassages() {
  const [first] = passagesOf(["Il n’avait pas 3 ans.\nOui."], "fr");
  check("a passage numbers its words, not its numbers", first.text === "Il[1] n’avait[2] pas[3] 3 ans[4].\nOui[5].", first.text);
  check("a word's place is counted in letters", JSON.stringify(first.words[3]) === '{"paragraph":0,"at":[12,15]}' && first.words[4].paragraph === 1, JSON.stringify(first.words));
  const long = passagesOf([`${"Le petit chat dort bien. ".repeat(30)}\n${"mot ".repeat(200)}`], "fr");
  check("passages end with a sentence, and cut one only when it is too long", long.slice(0, 2).every((passage) => passage.words.length === 60)
    && long.reduce((sum, passage) => sum + passage.words.length, 0) === 350 && long.every((passage) => passage.words.length <= 90), long.map((passage) => passage.words.length).join());
  check("a later passage is shown what came before", long[1].before.endsWith("dort bien.") && question(long[1]).startsWith("Перед отрывком"));

  const free = new Set([1, 2, 3, 4, 5, 6]);
  const entries = readAnswer("```\n3, 1 | ne pas | |  a b \n3 | x | | taken\n2 | avoir | иметь\n4,5,6,7,8 | x | | too long\n9 | x | | no such\n4 | x |\n4-5 | x | | a range\n```", free);
  check("an answer is read, and what breaks the rules is asked again", entries.length === 2 && entries[0].words.join() === "1,3" && entries[0].meaning === "a b" && entries[1].meaning === "иметь"
    && [...free].join() === "4,5,6", `${JSON.stringify(entries)} ${[...free]}`);
  const [slip] = passagesOf(["No one was there when the old dog came home."], "en");
  const lemmas = ["no", "one", "be", "there", "when", "the", "old", "dog", "come", "home"];
  const numbered = (names) => names.map((lemma, index) => ({ words: [index + 1], lemma, form_note: "", meaning: "x" }));
  check("numbers that slipped are noticed", isMisnumbered(slip.text, numbered(["no one", ...lemmas.slice(2)])) && !isMisnumbered(slip.text, numbered(lemmas)));
  const [other] = passagesOf(["Maybe they deserved it and maybe they didn’t."], "en");
  check("an answer to another passage is noticed", isMisnumbered(other.text, numbered(lemmas.slice(0, 9))));
  const [irregular] = passagesOf(["I’m sure he went home, but you’re not; she was."], "en");
  check("irregular forms are not taken for a slip", !isMisnumbered(irregular.text, numbered(["be", "sure", "he", "go", "home", "but", "be", "not", "she", "be"])));
  check("an unreadable answer is no answer", readAnswer("Sorry", new Set([1])).length === 0);
}

async function checkDictionary() {
  check("a book in another language has no dictionary", (await Dictionary.open("en")) === null);
  const wrong = await Dictionary.open("en", fileURLToPath(new URL("../../dictionary.sqlite3", import.meta.url))).catch((error) => error.message);
  check("a dictionary given for another language is refused", `${wrong}`.includes("dictionary of “fr”"), `${wrong}`);
  const dictionary = await Dictionary.open("fr");
  const cases = [
    ["son", "son", "звук", "son: звук, звучание"],
    ["son", "son", "его", "son: его (её)"],
    ["est", "être", "является", "être: "],
    ["me trompe", "se tromper", "обманываю", "tromper: обманывать, вводить в заблуждение"],
    ["ne sais pas", "savoir (ne … pas)", "не умею", "savoir: уметь, мочь"],
    ["grandes personnes", "grande personne", "взрослые", "grand: взрослый; старший"],
    ["à peine", "à peine", "едва", null],
    ["Marie", "Marie", "Мари (имя)", null],
  ];
  for (const [words, lemma, meaning, expected] of cases) {
    const found = await dictionary.reference(words.split(" "), { lemma, meaning });
    check(`“${words}”, “${meaning}”, ${expected ? "has its dictionary entry" : "has no dictionary entry"}`, (found && `${found.word}: ${found.sense}`) === expected, JSON.stringify(found));
  }
}

/** A service that is busy at first, then leaves words out of its first answer. */
async function checkService() {
  const requests = [];
  const server = createServer(async (request, response) => {
    let body = "";
    for await (const part of request) body += part;
    const { messages, max_tokens, model } = JSON.parse(body);
    const text = messages[1].content;
    requests.push({ text, max_tokens, token: request.headers.authorization });
    const status = request.headers.authorization !== "Bearer good" ? 401 : requests.length === 1 ? 429 : 200;
    const whole = mockAnswer(text);
    const content = model === "idiom" ? "1,2,3,4,5 | il avoir l'air très content | | x" : requests.length === 2 ? whole.split("\n").slice(0, 2).join("\n") : whole;
    response.writeHead(status, { "Content-Type": "application/json" });
    response.end(JSON.stringify(status === 200 ? { choices: [{ message: { role: "assistant", content } }] } : { message: "no" }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const settings = { endpoint: `http://127.0.0.1:${server.address().port}/v1`, model: "m", language: "Russian", apiKey: "good" };
  const [passage] = passagesOf(["Il avait l’air très content."], "fr");
  let waits = 0;
  const free = () => new Set([1, 2, 3, 4, 5]);
  const entries = await explainPassage(settings, passage, free(), () => waits++);
  check("a busy service is waited for, and asked again only about the words left out", waits === 1 && requests.length === 3
    && requests[2].text.endsWith("Объясни только слова с номерами: 4, 5.") && entries.flatMap((found) => found.words).join() === "1,2,3,4,5", JSON.stringify(entries));
  const stubborn = await explainPassage({ ...settings, model: "idiom" }, passage, free());
  check("an idiom the model will not take apart is kept whole in the end", stubborn.length === 1 && stubborn[0].words.length === 5 && requests.length === 6, JSON.stringify(stubborn));
  const refused = await explainPassage({ ...settings, apiKey: "bad" }, passage, free(), () => waits++).catch((error) => error);
  check("a wrong token ends the run at once", refused?.status === 401 && waits === 1 && requests.length === 7, `${refused}`);
  server.closeAllConnections();
  server.close();
}

async function madeBook() {
  const zip = new ZipWriter();
  await zip.add("mimetype", "application/epub+zip", { compress: false });
  await zip.add("META-INF/container.xml", '<container><rootfiles><rootfile full-path="content.opf"/></rootfiles></container>');
  await zip.add("content.opf", `<package><metadata><dc:title>Le Livre</dc:title></metadata><manifest><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/>
<item id="b" href="b.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="a"/><itemref idref="b"/></spine></package>`);
  const prose = "Le petit prince regarda les étoiles et dit que la nuit était belle. ".repeat(30);
  for (const name of ["a", "b"]) await zip.add(`${name}.xhtml`, `<html><body><p>${prose}</p><p>Il avait l’air content.</p></body></html>`);
  return zip.finish();
}

async function checkRun() {
  const folder = mkdtempSync(join(tmpdir(), "aireader-prepare-"));
  try {
    const book = join(folder, "livre.epub");
    const output = join(folder, "out.epub");
    writeFileSync(book, Buffer.from(await (await madeBook()).arrayBuffer()));
    const env = await freshEnv();
    const settings = { ...env.settings.ai(), endpoint: mockEndpoint, decide: true };
    const stop = { requested: false };
    const lines = [];
    const run = (log) => prepareBook({ book, output, agents: 3, settings, stop, log });
    const left = await run((line) => {
      lines.push(line);
      if (line.startsWith("2/")) stop.requested = true;
    });
    const answered = readFileSync(`${output}.progress`, "utf8").trim().split("\n").length;
    check("a stopped preparation keeps what was answered", left > 0 && answered >= 2 && answered <= 4, `${left} words left, ${answered} passages answered`);
    stop.requested = false;
    lines.length = 0;
    const missing = await run((line) => lines.push(line));
    const passages = readFileSync(`${output}.progress`, "utf8").trim().split("\n").map((line) => JSON.parse(line).id);
    check("the next run asks only about the rest", missing === 0 && lines.length - 1 + answered === passages.length && new Set(passages).size === passages.length, lines[0]);
    lines.length = 0;
    await run((line) => lines.push(line));
    check("a finished book asks nothing more", lines.length === 1 && lines[0].includes(" 0 to explain"), lines.join(" | "));

    const file = await openAsBlob(output);
    const names = (await ZipArchive.open(file)).names();
    check("the words are packed in the EPUB, a file a chapter, once", names[0] === "mimetype" && names.includes("a.xhtml")
      && names.filter((name) => name.startsWith("META-INF/aireader-words/")).join() === `${preparedPath(0)},${preparedPath(1)}`, names.join());

    // The same book by agents that are the model themselves, a process a call.
    const open = () => Book.open(book, join(folder, "hand.epub"), "Russian");
    const byHand = await open();
    const ids = (shown) => [...shown.matchAll(/^=== (.+)$/gm)].map(([, id]) => id);
    const both = [1, 2].map((agent) => ids(next(byHand, agent, 2)));
    check("two agents are handed different passages", both[0].length === 5 && both[1].length === 5 && !both[0].some((given) => both[1].includes(given)), both.join(" | "));
    const [first] = byHand.passages;
    const short = answer(byHand, `=== ${first.id}\n1,2 | le petit | | маленький\n=== 9:9\n1 | x | | x`);
    check("an answer that leaves words out says which", short[0].startsWith(`${first.id}: still to explain: 3, 4, 5`) && short[1] === "9:9: no such passage", short.join(" | "));
    check("the rest of the passage is asked for again", next(await open(), 1, 2).includes("Объясни только слова с номерами: 3, 4, 5"));
    const second = byHand.passages[1];
    const spelled = [...second.text.matchAll(/([^\s[\]]+)\[/g)].map(([, word]) => word);
    const slipped = spelled.slice(1).map((word, index) => `${index + 1} | ${word} | | x`).join("\n");
    check("an answer whose numbers slipped is not kept, and says where", answer(byHand, `=== ${second.id}\n${slipped}`)[0].includes(`not kept, the numbers slipped or it answers another passage: 1 is “${spelled[0]}”, not “${spelled[1]}”`) && byHand.left(second).size === spelled.length);
    byHand.progress.add(second, spelled.slice(1).map((lemma, index) => ({ words: [index + 1], lemma, form_note: "", meaning: "x" })));
    check("one kept before is asked for again", (await open()).left(second).size === spelled.length);
    check("an answer that names no passage keeps nothing", (() => { try { answer(byHand, "1 | le | | x"); } catch (error) { return error.message.includes("nothing was kept"); } })());
    for (const agent of [1, 2]) {
      // Bounded, so that answers going astray fail the check rather than hang it.
      for (let turn = 0; turn < 20; turn++) {
        const shown = next(await open(), agent, 2);
        if (!ids(shown).length) break;
        answer(await open(), shown.split(/^=== /m).slice(1).map((part) => `=== ${part.slice(0, part.indexOf("\n"))}\n${mockAnswer(part)}`).join("\n"));
      }
    }
    const finished = await open();
    await finished.pack();
    check("between them they explain every word", finished.wordsLeft === 0 && (await ZipArchive.open(await openAsBlob(finished.output))).has(preparedPath(1)), `${finished.wordsLeft} left`);

    // Read back the way the reader does, with no model to ask.
    env.settings.saveAi({ ...settings, endpoint: "http://127.0.0.1:9" });
    const id = await env.library.add({ title: "Le Livre", author: "", language: "fr" }, file, null);
    const reader = new ReaderFeature(env, await env.library.find(id), { chapter: 1, offset: 0 });
    await reader.load();
    const lookup = new LookupFeature(env, reader.wordAt(reader.chapterText.indexOf("content")));
    await lookup.start();
    check("a tapped word is explained from the book, without the model", lookup.explanation?.meaning === "«content» на этом месте (макет)" && !lookup.error, lookup.error || lookup.explanation?.meaning);
    const { reference } = lookup.explanation;
    check("its dictionary entry opens", reference?.word === "content" && lookup.entry.length > 0 && lookup.entry.every((article) => article.lemma === "content"), JSON.stringify(reference));
    check("a prepared word joins the words met", (await env.lookups.all(id)).some((met) => met.word === "content"));
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

export async function checkPrepared() {
  checkPlaces();
  await checkAgents();
  checkPassages();
  await checkDictionary();
  await checkService();
  await checkRun();
}
