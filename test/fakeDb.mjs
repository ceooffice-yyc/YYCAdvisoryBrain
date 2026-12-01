// A small in-memory stand-in for the Supabase client, shared by tests that run the real server operations (all data in the tests is invented).
// Supports what the server code uses: select / insert / update / upsert / delete with eq, in, lt, not, order, limit, range, maybeSingle; and auth.admin.listUsers.
export function fakeDb(seed = {}, { users = [] } = {}) {
  const tables = {};
  for (const [name, rows] of Object.entries(seed)) tables[name] = rows.map((r) => ({ ...r }));
  const table = (name) => {
    const rows = tables[name] || (tables[name] = []);
    const filters = []; let op = 'select', patch = null, lim = Infinity, wantBack = false, order = null, from = 0, to = Infinity, single = false;
    const q = {
      select() { wantBack = true; return q; },
      eq(c, v) { filters.push((r) => r[c] === v); return q; },
      in(c, arr) { filters.push((r) => arr.includes(r[c])); return q; },
      lt(c, v) { filters.push((r) => r[c] < v); return q; },
      not(c, o, v) { filters.push((r) => (o === 'is' && v === null ? r[c] !== null && r[c] !== undefined : true)); return q; },
      order(c, { ascending = true } = {}) { order = [c, ascending]; return q; },
      limit(n) { lim = n; return q; },
      range(a, b) { from = a; to = b; return q; },
      maybeSingle() { single = true; return q; },
      insert(row) { op = 'insert'; patch = Array.isArray(row) ? row : [row]; return q; },
      upsert(row) { op = 'upsert'; patch = Array.isArray(row) ? row : [row]; return q; },
      update(p) { op = 'update'; patch = p; return q; },
      delete() { op = 'delete'; return q; },
      then(resolve, reject) {
        try {
          let out = rows.filter((r) => filters.every((f) => f(r)));
          if (op === 'insert') { for (const p of patch) rows.push({ id: p.id || `row${rows.length + 1}`, at: new Date().toISOString(), ...p }); out = []; }
          else if (op === 'upsert') { for (const p of patch) { const hit = rows.find((r) => r.id === p.id); if (hit) Object.assign(hit, p); else rows.push({ ...p }); } out = []; }
          else if (op === 'update') out.forEach((r) => Object.assign(r, patch));
          else if (op === 'delete') { for (const r of out) rows.splice(rows.indexOf(r), 1); }
          if (order) out = [...out].sort((a, b) => (String(a[order[0]]) < String(b[order[0]]) ? -1 : 1) * (order[1] ? 1 : -1));
          const data = (op === 'select' || wantBack) ? out.slice(from, Math.min(to + 1, from + lim)).map((r) => ({ ...r })) : null;
          resolve({ data: single ? (data && data[0]) || null : data, error: null });
        } catch (e) { (reject || resolve)(e); }
      },
    };
    return q;
  };
  return {
    tables, from: table,
    auth: { admin: { listUsers: async ({ page }) => ({ data: { users: page === 1 ? users : [] }, error: null }) } },
  };
}
