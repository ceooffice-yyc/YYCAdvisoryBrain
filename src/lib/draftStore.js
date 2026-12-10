// Holds the answer while it is being written, outside the chat screen's state, so a new word redraws only the bubble that shows it.
export function createDraftStore() {
  let text = "";
  const listeners = new Set();
  return {
    get: () => text,
    set(next) { text = next; listeners.forEach((f) => f()); },
    subscribe(f) { listeners.add(f); return () => listeners.delete(f); },
  };
}
