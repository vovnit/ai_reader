// Prepares a book for reading without a network: every word explained where
// it stands, alone or with the words it forms an expression with, by several
// agents at once, and packed into a copy of the EPUB. The apps show these
// explanations for a tapped word before asking the model.
//
//   MISTRAL_API_KEY=... node tools/prepare.mjs book.epub --agents 8
import { openAsBlob } from "node:fs";
import { rename, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { loadDocument } from "../src/Services/EpubLoader.js";
import { defaultAi } from "../src/Services/Settings.js";
import { runAgents } from "./prepare/Agents.mjs";
import { explainPassage } from "./prepare/Explain.mjs";
import { packBook, preparedFiles } from "./prepare/Pack.mjs";
import { passagesOf } from "./prepare/Passages.mjs";
import { Progress } from "./prepare/Progress.mjs";
import { tokensPerWord } from "./prepare/Prompt.mjs";

const usage = `usage: prepare.mjs book.epub [--agents 4] [--output "book.prepared.epub"]
                   [--language Russian] [--endpoint https://…/v1] [--model name]
The token is read from MISTRAL_API_KEY. --endpoint mock://ai costs nothing.`;

/** Prepares `book` into `output`; returns how many words are still without an explanation. */
export async function prepareBook({ book, output, agents, settings, stop, log = console.error }) {
  const epub = await openAsBlob(book);
  const document = await loadDocument(epub, { withImages: false });
  const chapters = document.chapters.map((chapter) => chapter.text);
  const passages = passagesOf(chapters, document.language);
  // Kept when the book is finished too: run again, the command asks nothing.
  const progress = new Progress(`${output}.progress`, settings.language);
  const pending = passages.filter((passage) => !progress.entries(passage));
  const wordsOf = (list) => list.reduce((sum, passage) => sum + passage.words.length, 0);
  const left = wordsOf(pending);
  log(`${wordsOf(passages)} words, ${left} to explain in ${pending.length} passages with ${agents} agents: `
    + `very roughly ${(left * tokensPerWord).toLocaleString("en")} tokens with ${settings.model}.`);

  let done = 0;
  let failure = null;
  await runAgents(agents, pending, async (passage, agent) => {
    const entries = await explainPassage(settings, passage, (error) => log(`agent ${agent + 1} waits: ${error.message}`));
    if (entries) progress.add(passage, entries);
    done++;
    log(`${done}/${pending.length}  agent ${agent + 1}, chapter ${passage.chapter + 1}${entries ? "" : ": the answer could not be read"}`);
  }, stop).catch((error) => (failure = error));

  if (failure && passages.every((passage) => !progress.entries(passage))) throw failure;
  // Packed even when unfinished: what is explained can be read already.
  const packed = await packBook(epub, preparedFiles(chapters, passages, (passage) => progress.entries(passage), settings.language));
  await writeFile(`${output}.part`, packed.stream());
  await rename(`${output}.part`, output);
  if (failure) throw failure;
  const explained = passages.flatMap((passage) => progress.entries(passage) ?? []).reduce((sum, entry) => sum + entry.words.length, 0);
  return wordsOf(passages) - explained;
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      agents: { type: "string", default: "4" },
      output: { type: "string" },
      language: { type: "string", default: defaultAi.language },
      endpoint: { type: "string", default: defaultAi.endpoint },
      model: { type: "string", default: defaultAi.model },
    },
  });
  const [book] = positionals;
  const agents = Number(values.agents);
  if (positionals.length !== 1 || !Number.isInteger(agents) || agents < 1) {
    console.error(usage);
    process.exitCode = 1;
    return;
  }
  const output = values.output ?? `${book.replace(/\.epub$/i, "")}.prepared.epub`;
  const settings = { ...defaultAi, endpoint: values.endpoint, model: values.model, language: values.language, apiKey: process.env.MISTRAL_API_KEY ?? "" };

  const stop = { requested: false };
  // Once: a second Ctrl-C ends it at once.
  process.once("SIGINT", () => {
    stop.requested = true;
    console.error("Stopping once the answers on their way are in.");
  });
  const missing = await prepareBook({ book, output, agents, settings, stop });
  console.error(`Wrote ${output}.${missing ? ` ${missing} words have no explanation${stop.requested ? "; run again to continue" : ""}.` : ""}`);
}

if (import.meta.main) {
  main().catch((error) => {
    console.error(`${error.message}\nWhatever was answered is kept: the same command continues.`);
    process.exitCode = 1;
  });
}
