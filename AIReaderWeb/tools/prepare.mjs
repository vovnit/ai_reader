// Prepares a book for reading without a network: every word explained where
// it stands, alone or with the words it forms an expression with, by several
// agents at once, and packed into a copy of the EPUB. The apps show these
// explanations for a tapped word before asking the model.
//
//   MISTRAL_API_KEY=... node tools/prepare.mjs book.epub --agents 8
//
// Agents that are a model themselves need no endpoint: they use the
// commands `rules`, `next`, `answer`, `status` and `pack` (ByHand.mjs).
import { readFileSync } from "node:fs";
import { text } from "node:stream/consumers";
import { parseArgs } from "node:util";
import { noReasoning } from "../src/Domain/AI/RequestQuirks.js";
import { learnQuirk } from "../src/Services/RequestQuirkStore.js";
import { defaultAi } from "../src/Services/Settings.js";
import { runAgents } from "./prepare/Agents.mjs";
import { Book } from "./prepare/Book.mjs";
import { answer, next, rules } from "./prepare/ByHand.mjs";
import { explainPassage } from "./prepare/Explain.mjs";
import { Notes } from "./prepare/Notes.mjs";
import { tokensPerWord } from "./prepare/Prompt.mjs";

const usage = `usage: prepare.mjs book.epub [--agents 4] [--endpoint https://…/v1] [--model name]
The token is read from MISTRAL_API_KEY, or from the file given with --key-file.
--endpoint mock://ai costs nothing.
  --decide        first look every word up, and let the endpoint's decision model
                  (/systemone) pick expressions and senses to pass on
  --no-thinking   for models that would think about every word before answering

Without an endpoint, for agents that explain the words themselves:
       prepare.mjs rules                                 what to answer, and how
       prepare.mjs next book.epub --agent 3 --agents 8   the next passages of agent 3
       prepare.mjs answer book.epub < answer.txt         checks an answer and keeps it
       prepare.mjs status book.epub                      how much is left
       prepare.mjs pack book.epub                        writes the prepared book

Every form takes --language Russian and --output book.prepared.epub; give the same ones each time.
What packs the book also takes --dictionary pack.sqlite3, to link the words to a
dictionary other than the French one the apps ship with. Given again, the further
ones are only looked in by --decide.`;

/** Prepares `path` into `output` with the model in `settings`; returns how many words are still without an explanation. */
export async function prepareBook({ book: path, output, dictionaries = [], agents, settings, stop, log = console.error }) {
  const book = await Book.open(path, output, settings.language, dictionaries[0]);
  const notes = settings.decide ? await Notes.open(settings, book, dictionaries) : null;
  const asked = { ...settings, bookLanguage: book.bookLanguage };
  const pending = book.pending();
  log(`${book.words} words, ${book.wordsLeft} to explain in ${pending.length} passages with ${agents} agents: `
    + `very roughly ${(book.wordsLeft * tokensPerWord).toLocaleString("en")} tokens with ${settings.model}.`);

  let done = 0;
  let failure = null;
  await runAgents(agents, pending, async (passage, agent) => {
    const free = book.left(passage);
    const waiting = (error) => log(`agent ${agent + 1} waits: ${error.message}`);
    const entries = await explainPassage(asked, passage, free, waiting, await notes?.about(passage, waiting));
    if (entries.length) book.add(passage, entries);
    done++;
    log(`${done}/${pending.length}  agent ${agent + 1}, chapter ${passage.chapter + 1}${free.size ? `: ${free.size} words got no explanation` : ""}`);
  }, stop).catch((error) => (failure = error));

  if (failure && book.wordsLeft === book.words) throw failure;
  await book.pack();
  if (failure) throw failure;
  return book.wordsLeft;
}

const token = (file) => (file ? readFileSync(file, "utf8").trim() : process.env.MISTRAL_API_KEY ?? "");

async function prepareWithModel(path, output, agents, values) {
  const settings = { ...defaultAi, endpoint: values.endpoint, model: values.model, language: values.language, apiKey: token(values["key-file"]), decide: values.decide };
  // Told beforehand, since a service does not refuse what only wastes its time.
  if (values["no-thinking"]) learnQuirk(noReasoning, `${settings.endpoint}|${settings.model}`);
  const stop = { requested: false };
  // Once: a second Ctrl-C ends it at once.
  process.once("SIGINT", () => {
    stop.requested = true;
    console.error("Stopping once the answers on their way are in.");
  });
  const missing = await prepareBook({ book: path, output, dictionaries: values.dictionary, agents, settings, stop });
  console.error(`Wrote ${output}.${missing ? ` ${missing} words have no explanation; run again to ask about them.` : ""}`);
}

const commands = {
  next: (book, { agent, agents }) => next(book, agent, agents) || "This stretch is done.",
  answer: async (book) => answer(book, await text(process.stdin)).join("\n"),
  status: (book) => `${book.words} words in ${book.passages.length} passages; ${book.wordsLeft} words in ${book.pending().length} passages to explain.`,
  pack: async (book) => {
    await book.pack();
    return `Wrote ${book.output}.${book.wordsLeft ? ` ${book.wordsLeft} words have no explanation yet.` : ""}`;
  },
};

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      agents: { type: "string", default: "4" },
      agent: { type: "string", default: "1" },
      output: { type: "string" },
      dictionary: { type: "string", multiple: true, default: [] },
      decide: { type: "boolean", default: false },
      "no-thinking": { type: "boolean", default: false },
      "key-file": { type: "string" },
      language: { type: "string", default: defaultAi.language },
      endpoint: { type: "string", default: defaultAi.endpoint },
      model: { type: "string", default: defaultAi.model },
    },
  });
  if (positionals.join() === "rules") return console.log(rules(values.language));
  const command = Object.hasOwn(commands, positionals[0]) ? positionals.shift() : null;
  const [path] = positionals;
  const [agent, agents] = [Number(values.agent), Number(values.agents)];
  if (positionals.length !== 1 || !Number.isInteger(agents) || !Number.isInteger(agent) || agent < 1 || agent > agents) {
    console.error(usage);
    process.exitCode = 1;
    return;
  }
  const output = values.output ?? `${path.replace(/\.epub$/i, "")}.prepared.epub`;
  if (!command) return prepareWithModel(path, output, agents, values);
  console.log(await commands[command](await Book.open(path, output, values.language, values.dictionary[0]), { agent, agents }));
}

if (import.meta.main) {
  main().catch((error) => {
    console.error(`${error.message}\nWhatever was answered is kept: the same command continues.`);
    process.exitCode = 1;
  });
}
