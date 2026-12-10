// What Ask the Brain is doing, as it does it. Each stage reports when it starts and when it finishes (how long it took, and a few facts about
// what it found), so the chat can show live progress and, afterwards, "How this answer was made". PURE JavaScript: it runs on the server and in
// the browser-only mode.

export function stepLog(onStep, now = Date.now) {
  const done = [];
  const open = new Map();
  const tell = (event) => { try { onStep?.(event); } catch { /* showing progress must never break the answer */ } };
  return {
    done,
    start(id) { open.set(id, now()); tell({ id, state: 'start' }); },
    end(id, info = {}) {
      const step = { id, ms: Math.max(0, now() - (open.get(id) ?? now())), info };
      open.delete(id);
      done.push(step);
      tell({ ...step, state: 'done' });
    },
  };
}
