// One passage put to the model until every word in it is explained, or it
// is clear that some will not be.
import { system, user } from "../../src/Domain/AI/ChatMessage.js";
import { chat } from "../../src/Services/ChatApi.js";
import { usesMock } from "../../src/Services/Settings.js";
import { maxTokens, mockAnswer, question, readAnswer, systemPrompt } from "./Prompt.mjs";

/** The first question, and two more about the words an answer left out. */
const rounds = 3;
const attempts = 6;

/** A refusal waiting will not mend: a wrong key, an unknown model. */
const isFinal = ({ status }) => status >= 400 && status < 500 && status !== 408 && status !== 429;

async function ask(settings, text, waiting) {
  if (usesMock(settings)) return mockAnswer(text);
  for (let attempt = 1; ; attempt++) {
    try {
      const reply = await chat(settings, [system(systemPrompt(settings.language)), user(text)], [], true, maxTokens);
      return reply.content ?? "";
    } catch (error) {
      if (isFinal(error) || attempt === attempts) throw error;
      waiting(error);
      // Many agents at once meet the service's rate limit together; the
      // random part keeps them from coming back together.
      await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt * (0.5 + Math.random())));
    }
  }
}

/** The passage's entries, or null when no answer could be read. Throws when the service cannot be used; `waiting(error)` is told of a refusal that may pass. */
export async function explainPassage(settings, passage, waiting = () => {}) {
  const free = new Set(passage.words.map((_, index) => index + 1));
  let entries = null;
  for (let round = 0; round < rounds && free.size; round++) {
    const found = readAnswer(await ask(settings, question(passage, entries ? [...free] : null), waiting), free);
    if (found) entries = [...(entries ?? []), ...found];
  }
  return entries?.length ? entries : null;
}
