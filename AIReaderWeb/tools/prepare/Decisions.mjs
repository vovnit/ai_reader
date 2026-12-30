// A "System One" model, which writes nothing: it picks one of the answers it
// is given, in hundredths of a second, and says how sure it is. The request
// is the one TypeSafe's Jev defined and local servers of such models copy.
import { bearer, errorMessage, send } from "../../src/Services/Http.js";
import { usesMock } from "../../src/Services/Settings.js";

/**
 * One question for each of `questions`, `{ ask, options }`, about `text`;
 * `options` describes each answer under its name. Returns, in order,
 * `{ choice, sure }`, `sure` being the probability of the choice.
 */
export async function decide(settings, text, questions) {
  if (!questions.length) return [];
  // The mock agrees to whatever is offered first.
  if (usesMock(settings)) return questions.map(({ options }) => ({ choice: Object.keys(options)[0], sure: 1 }));
  const body = {
    state: text,
    questions: Object.fromEntries(questions.map(({ ask, options }, index) => [`q${index}`, { type: "choice", instructions: ask, criteria: options }])),
  };
  const { status, text: reply } = await send(`${settings.endpoint.replace(/\/+$/, "")}/systemone`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...bearer(settings.apiKey) },
    body: JSON.stringify(body),
    seconds: 180,
  });
  if (status !== 200) throw Object.assign(new Error(`The decision failed (${status}): ${errorMessage(reply)}`), { status });
  const { answers } = JSON.parse(reply);
  return questions.map((_, index) => {
    const { choice, probabilities } = answers[`q${index}`];
    return { choice, sure: probabilities[choice] };
  });
}
