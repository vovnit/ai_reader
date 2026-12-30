// Asks a service again when it is busy. A book takes hours, and one refusal
// must not end the run.
const attempts = 6;

/** A refusal waiting will not mend: a wrong key, an unknown model. */
const isFinal = ({ status }) => status >= 400 && status < 500 && status !== 408 && status !== 429;

/** The result of `work()`, tried again after a refusal that may pass; `waiting(error)` is told of each. */
export async function persist(work, waiting) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await work();
    } catch (error) {
      if (isFinal(error) || attempt === attempts) throw error;
      waiting(error);
      // Many agents at once meet the service's rate limit together; the
      // random part keeps them from coming back together.
      await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt * (0.5 + Math.random())));
    }
  }
}
