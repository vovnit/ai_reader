// Several agents working through one list without meeting: each begins with
// a stretch of its own, spread evenly from the first page to the last, and
// goes through it in order. One that finishes takes over the far half of
// the longest stretch left, so nobody waits for the slowest.

/** `items` in `count` stretches of about the same length, in order. */
export function stretches(items, count) {
  const size = items.length / count;
  return Array.from({ length: count }, (_, index) => items.slice(Math.round(index * size), Math.round((index + 1) * size)));
}

/**
 * Runs `work(item, agent)` once for every item. `stop.requested` ends the
 * run once what is in hand is done; so does a failure, which is then thrown.
 */
export async function runAgents(count, items, work, stop = { requested: false }) {
  const queues = stretches(items, count);
  let failure = null;
  const agent = async (number) => {
    while (!failure && !stop.requested) {
      if (!queues[number].length) {
        const longest = queues.reduce((best, queue) => (queue.length > best.length ? queue : best));
        if (!longest.length) return;
        queues[number] = longest.splice(Math.floor(longest.length / 2));
      }
      try {
        await work(queues[number].shift(), number);
      } catch (error) {
        failure ??= error;
      }
    }
  };
  await Promise.all(queues.map((_, number) => agent(number)));
  if (failure) throw failure;
}
