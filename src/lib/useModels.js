// The AI model a person writes with in Ask the Brain (Phase 6). The server owns the list and the rules (server/ask/catalog.js); this hook only keeps what the screen needs:
// the models that are on, which one is Recommended, and this person's own choice. Everything fails soft: if the list cannot be read the picker stays hidden and every
// message goes to the server without a model, so the Recommended one answers. A choice that cannot be remembered still applies to the messages of this visit.
import { useCallback, useEffect, useRef, useState } from "react";

const valid = (out) => !!out && Array.isArray(out.models) && out.models.every((m) => m && typeof m.id === "string" && typeof m.label === "string") && typeof out.recommended === "string";

export function useModels(flash) {
  const [data, setData] = useState(null); // { models: [{ id, label, desc, via, google, ready }], recommended, mine, canManage }
  const [mine, setMine] = useState(null);
  const live = useRef(true);

  const adopt = useCallback((out) => {
    if (!live.current || !valid(out)) return;
    setData(out);
    setMine(typeof out.mine === "string" ? out.mine : null);
  }, []);
  /* the picker stays as it was (or hidden) if this fails; the answers still come from the Recommended model */
  const load = useCallback(() => (window.db && window.db.aiModelGet ? window.db.aiModelGet().then(adopt).catch(() => {}) : Promise.resolve()), [adopt]);
  useEffect(() => { live.current = true; load(); return () => { live.current = false; }; }, [load]);

  const usable = (id) => !!data && data.models.some((m) => m.id === id && m.ready !== false);
  const chosen = mine && usable(mine) && mine !== data.recommended ? mine : null; // null: following the admin's Recommended model
  const effective = data ? data.models.find((m) => m.id === (chosen || data.recommended)) || data.models.find((m) => m.ready !== false) || null : null;

  /* the choice applies from the next message; picking the Recommended one again goes back to following it */
  const choose = useCallback(async (id) => {
    if (!data) return;
    const next = id === data.recommended ? null : id;
    setMine(next);
    try { await window.db.aiModelPrefSet(next); }
    catch { if (flash) flash("Used for your next questions, but it could not be remembered for next time.", "error"); }
  }, [data, flash]);

  return { data, chosen, effective, choose, reload: load };
}
