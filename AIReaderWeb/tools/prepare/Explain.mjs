// One passage put to the model until every word in it is explained, or it
// is clear that some will not be.
import { system, user } from "../../src/Domain/AI/ChatMessage.js";
import { chat } from "../../src/Services/ChatApi.js";
import { usesMock } from "../../src/Services/Settings.js";
import { isMisnumbered, spellingsOf } from "./Numbering.mjs";
import { persist } from "./Persist.mjs";
import { longestEntry, maxTokens, mockAnswer, question, readAnswer, systemPrompt, withHeadwords } from "./Prompt.mjs";

/** The first question, and two more about the words an answer left out. */
const rounds = 3;
/** What the last answer may join: an idiom the model will not take apart is better explained whole than not at all. */
const longestAtLast = 8;

async function ask(settings, text, instructions, waiting) {
  if (usesMock(settings)) return mockAnswer(text);
  const reply = await persist(() => chat(settings, [system(instructions), user(text)], [], false, maxTokens), waiting);
  return reply.content ?? "";
}

/** Entries for the words of a passage numbered in `free`; what is left in it afterwards got none. Throws when the service cannot be used; `waiting(error)` is told of a refusal that may pass; `notes` are what `Notes` found about the passage. */
export async function explainPassage(settings, passage, free, waiting = () => {}, notes = []) {
  const instructions = systemPrompt(settings.language, settings.bookLanguage, notes.length > 0);
  const entries = [];
  for (let round = 0; round < rounds && free.size; round++) {
    const missing = free.size < passage.words.length ? [...free] : null;
    const found = readAnswer(await ask(settings, question(passage, missing, notes), instructions, waiting), free, round === rounds - 1 ? longestAtLast : longestEntry);
    // With the earlier answers: a slip can be spread over several.
    if (isMisnumbered(passage.text, [...entries, ...found])) found.flatMap((entry) => entry.words).forEach((word) => free.add(word));
    else entries.push(...withHeadwords(found, notes, spellingsOf(passage.text)));
  }
  return entries;
}
