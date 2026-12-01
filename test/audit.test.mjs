import test from 'node:test';
import assert from 'node:assert/strict';
import * as acct from '../server/accounts.js';
import { _test } from '../server/db.js';

// The Activity table (Users screen): who (name - id), what, when. An in-memory stand-in for the database; all names here are invented.
function fakeSb({ events = [], users = [], usersFail = false, docs = [], records = [] } = {}) {
  const tables = { account_events: events, documents: docs, records };
  const from = (name) => {
    const rows = tables[name] || (tables[name] = []);
    const filters = []; let op = 'select', patch = null, lim = Infinity, back = false;
    const q = {
      select() { if (op === 'update') back = true; return q; },
      eq(c, v) { filters.push((r) => r[c] === v); return q; },
      order() { return q; },
      limit(n) { lim = n; return q; },
      insert(row) { op = 'insert'; patch = row; return q; },
      update(p) { op = 'update'; patch = p; return q; },
      then(resolve) {
        if (op === 'insert') { rows.push({ id: 'e' + (rows.length + 1), at: '2026-11-26T08:00:00.000Z', ...patch }); return resolve({ data: null, error: null }); }
        const out = rows.filter((r) => filters.every((f) => f(r)));
        if (op === 'update') out.forEach((r) => Object.assign(r, patch));
        return resolve({ data: op === 'update' && !back ? null : out.slice(0, lim).map((r) => ({ ...r })), error: null });
      },
    };
    return q;
  };
  return { tables, from, auth: { admin: { listUsers: async ({ page }) => (usersFail ? { data: null, error: { message: 'auth is down' } } : { data: { users: page === 1 ? users : [] }, error: null }) } } };
}
const quiet = async (fn) => { const e = console.error; console.error = () => {}; try { return await fn(); } finally { console.error = e; } };
const ev = (id, actor, action, target = null, detail = {}) => ({ id, at: '2026-11-25T10:00:00.000Z', actor, action, target, detail });

test('each trail row says who acted as a name and an id', async () => {
  const sb = fakeSb({
    events: [ev('e1', 'amira@yycadvisors.com', 'role', 'lee@yycadvisors.com', { role: 'admin' }), ev('e2', 'Amira@YYCAdvisors.com', 'disable', 'sam@yycadvisors.com')],
    users: [{ id: 'aaaa1111-2222-3333-4444-555566667777', email: 'amira@yycadvisors.com', user_metadata: { full_name: '  Amira   Tan ' } }],
  });
  const out = await acct.listEvents(sb);
  assert.deepEqual(out.map((e) => [e.actorName, e.actorId]), [['Amira Tan', 'aaaa1111-2222-3333-4444-555566667777'], ['Amira Tan', 'aaaa1111-2222-3333-4444-555566667777']], 'the lookup ignores capital letters and extra spaces');
  assert.equal(out[0].action, 'role'); assert.equal(out[0].target, 'lee@yycadvisors.com'); assert.equal(out[0].detail.role, 'admin');
});

test('an account with no name still gets its id, and an account that no longer exists keeps just the email', async () => {
  const sb = fakeSb({ events: [ev('e1', 'nameless@yycadvisors.com', 'enable', 'x@yycadvisors.com'), ev('e2', 'gone@yycadvisors.com', 'approve', 'y@yycadvisors.com')], users: [{ id: 'u-nameless-1', email: 'nameless@yycadvisors.com' }] });
  const [a, b] = await acct.listEvents(sb);
  assert.deepEqual([a.actorName, a.actorId], ['', 'u-nameless-1']);
  assert.deepEqual([b.actorName, b.actorId, b.actor], ['', '', 'gone@yycadvisors.com']);
});

test('if the accounts cannot be read, the trail is still shown (email only)', async () => {
  const sb = fakeSb({ events: [ev('e1', 'amira@yycadvisors.com', 'reset', 'z@yycadvisors.com')], usersFail: true });
  const out = await quiet(() => acct.listEvents(sb));
  assert.equal(out.length, 1); assert.equal(out[0].actor, 'amira@yycadvisors.com'); assert.equal(out[0].actorId, '');
});

test('an empty trail needs no account lookup', async () => {
  const sb = fakeSb({ usersFail: true });
  assert.deepEqual(await acct.listEvents(sb), []);
});

test('restoring a material and a strategy is written to the trail with the admin and the title', async () => {
  const docs = [{ id: 'd1', status: 'deleted', title: 'Acme Bakery', deleted_at: '2026-11-10T10:00:00.000Z' }];
  const records = [{ id: 'r1', doc_id: 'd1', claim_en: 'Smart fees: A.', status: 'deleted', deleted_at: '2026-11-10T10:00:00.000Z' }, { id: 'r2', doc_id: 'd1', claim_en: 'Bundles: B.', status: 'deleted', deleted_at: '2026-01-01T00:00:00.000Z' }];
  const sb = fakeSb({ docs, records });
  const user = { email: 'amira@yycadvisors.com' };
  await quiet(() => _test.restoreDoc(sb, user, {}, 'd1'));
  await _test.restoreRecord(sb, user, 'r2');
  const trail = sb.tables.account_events;
  assert.deepEqual(trail.map((e) => [e.actor, e.action, e.target]), [['amira@yycadvisors.com', 'doc_restore', 'Acme Bakery'], ['amira@yycadvisors.com', 'record_restore', 'Bundles: B.']]);
  assert.equal(trail[0].detail.records, 1, 'how many strategies came back with the material');
  await quiet(() => _test.restoreDoc(sb, user, {}, 'd1')); // pressing it again changes nothing, so nothing new is written
  assert.equal(sb.tables.account_events.length, 2);
});

// ── the real server operations, run against an in-memory database: every change an admin makes to the library leaves an entry ──
import { handleDb, _test as dbTest } from '../server/db.js';
import { _test as authTest } from '../server/auth.js';
import { fakeDb } from './fakeDb.mjs';

const T = 1_700_000_000_000;
const ENV = { SUPABASE_URL: 'http://127.0.0.1:9', SUPABASE_SERVICE_ROLE_KEY: 'x', SUPABASE_ANON_KEY: 'y', ALLOWED_EMAIL_DOMAINS: 'yycadvisors.com' };
const ADMIN = { id: 'a1', email: 'amira@yycadvisors.com', email_confirmed_at: '2026-01-01T00:00:00Z', app_metadata: { role: 'admin' } };
const docRow = (id, extra = {}) => ({ id, title: `Material ${id}`, doc_type: 'case_study', industry: 'Food', status: 'active', ...extra });
const recRow = (id, doc_id, extra = {}) => ({ id, doc_id, doc_title: `Material ${doc_id}`, lever: 'price', claim_en: `Strategy ${id}.`, status: 'active', ...extra });

async function withAdmin(seed, fn) {
  const db = fakeDb(seed);
  authTest.cache.clear(); authTest.setClient({ auth: { getUser: async () => ({ data: { user: ADMIN } }) } }); dbTest.setClient(db);
  const e = console.error; console.error = () => {}; // the search index is not available in this stand-in
  try {
    const run = (body) => handleDb({ method: 'POST', headers: { authorization: 'Bearer tok' }, body }, { env: ENV, now: () => T });
    return await fn(run, db);
  } finally { console.error = e; authTest.setClient(null); dbTest.setClient(null); authTest.cache.clear(); }
}
const trailOf = (db) => db.tables.account_events.map((e) => [e.actor, e.action, e.target]);

test('deleting a material is written to the trail (and deleting it twice writes one entry)', async () => {
  await withAdmin({ documents: [docRow('d1')], records: [recRow('r1', 'd1')] }, async (run, db) => {
    assert.equal((await run({ op: 'doc_delete', id: 'd1' })).status, 200);
    await run({ op: 'doc_delete', id: 'd1' });
    assert.deepEqual(trailOf(db), [['amira@yycadvisors.com', 'doc_delete', 'Material d1']]);
    assert.equal(db.tables.documents[0].deleted_by, 'amira@yycadvisors.com', 'the row itself also keeps who deleted it');
  });
});

test('deleting one strategy (the trash icon on a card) is written to the trail', async () => {
  await withAdmin({ documents: [docRow('d1')], records: [recRow('r1', 'd1'), recRow('r2', 'd1')] }, async (run, db) => {
    assert.equal((await run({ op: 'record_delete', id: 'r1' })).status, 200);
    await run({ op: 'record_delete', id: 'r1' }); // pressing again changes nothing
    assert.deepEqual(trailOf(db), [['amira@yycadvisors.com', 'record_delete', 'Strategy r1.']]);
    assert.deepEqual([db.tables.account_events[0].detail.doc_id, db.tables.account_events[0].detail.count], ['d1', 1]);
  });
});

test('removing strategies on the edit screen is written to the trail, with how many', async () => {
  await withAdmin({ documents: [docRow('d1')], records: [recRow('r1', 'd1'), recRow('r2', 'd1'), recRow('r3', 'd1')] }, async (run, db) => {
    const out = await run({ op: 'doc_update', doc: docRow('d1'), records: [recRow('r1', 'd1')] }); // r2 and r3 are dropped
    assert.equal(out.status, 200, JSON.stringify(out.body));
    assert.deepEqual(trailOf(db), [['amira@yycadvisors.com', 'doc_edit', 'Material d1'], ['amira@yycadvisors.com', 'record_delete', 'Material d1']]);
    assert.deepEqual([db.tables.account_events[0].detail.removed, db.tables.account_events[1].detail.count, db.tables.account_events[1].detail.ids], [2, 2, ['r2', 'r3']]);
    assert.deepEqual(db.tables.records.map((r) => [r.id, r.status]), [['r1', 'active'], ['r2', 'deleted'], ['r3', 'deleted']]);
  });
});

test('an edit that removes nothing writes one entry and no deletion entry', async () => {
  await withAdmin({ documents: [docRow('d1')], records: [recRow('r1', 'd1')] }, async (run, db) => {
    await run({ op: 'doc_update', doc: docRow('d1'), records: [recRow('r1', 'd1')] });
    assert.deepEqual(db.tables.account_events.map((e) => e.action), ['doc_edit']);
  });
});

test('adding a material, editing a strategy, importing, moving categories and clearing the gap log are each written to the trail', async () => {
  await withAdmin({ documents: [docRow('d9')], records: [recRow('r9', 'd9', { lever: 'others', other_category: 'Old' })], gap_log: [{ id: 'g1', question: 'q', status: 'active' }] }, async (run, db) => {
    await run({ op: 'doc_save', doc: docRow('d2'), records: [recRow('r5', 'd2')] });
    await run({ op: 'record_save', record: recRow('r5', 'd2', { claim_en: 'Reworded.' }) });
    await run({ op: 'import_docs', docs: [docRow('d3')], records: [recRow('r6', 'd3')] });
    await run({ op: 'recategorize', from: 'Old', to: 'New' });
    await run({ op: 'gap_clear' });
    assert.deepEqual(db.tables.account_events.map((e) => [e.action, e.target]), [['doc_create', 'Material d2'], ['record_edit', 'Reworded.'], ['doc_import', 'Material d3'], ['recategorize', 'Old -> New'], ['gap_clear', null]]);
    assert.equal(db.tables.account_events[2].detail.records, 1);
  });
});

test('saving the lever settings is written to the trail with what was added and removed', async () => {
  await withAdmin({ levers: [{ id: 'old1', status: 'active', kind: 'custom', name: 'Old one' }] }, async (run, db) => {
    const out = await run({ op: 'config_save', config: { customLevers: [{ id: 'fresh1', name: 'Fresh one' }], leverOverrides: {}, customOtherCats: [], otherCatOverrides: {} } });
    assert.equal(out.status, 200, JSON.stringify(out.body));
    const e = db.tables.account_events.at(-1);
    assert.equal(e.action, 'levers_change');
    assert.ok(e.detail.added >= 1 && e.detail.removed === 1, JSON.stringify(e.detail));
  });
});

test('a failed write leaves no entry (the trail only records what really happened)', async () => {
  await withAdmin({ documents: [docRow('d1')], records: [recRow('r1', 'd1')] }, async (run, db) => {
    const bad = await run({ op: 'doc_save', doc: { title: 'no id' }, records: [] });
    assert.equal(bad.status, 400);
    assert.equal((db.tables.account_events || []).length, 0);
  });
});

// ── keeping the trail for a year, then removing it ──
const DAY = 86_400_000;
const old = (id, daysAgo) => ({ id, at: new Date(T - daysAgo * DAY).toISOString(), actor: 'amira@yycadvisors.com', action: 'enable', target: 'x@yycadvisors.com', detail: {} });

test('the retention comes from AUDIT_RETENTION_DAYS: one year by default, 0 keeps everything, a typo cannot wipe the trail', () => {
  assert.equal(acct.auditDays({}), 365);
  assert.equal(acct.auditDays({ AUDIT_RETENTION_DAYS: '' }), 365);
  assert.equal(acct.auditDays({ AUDIT_RETENTION_DAYS: '180' }), 180);
  assert.equal(acct.auditDays({ AUDIT_RETENTION_DAYS: '0' }), 0);
  assert.equal(acct.auditDays({ AUDIT_RETENTION_DAYS: '3' }), 30, 'anything from 1 to 29 counts as 30');
  assert.equal(acct.auditDays({ AUDIT_RETENTION_DAYS: 'soon' }), 365);
  assert.equal(acct.auditDays({ AUDIT_RETENTION_DAYS: '-5' }), 365);
});

test('entries older than the retention are removed, newer ones stay, and the clean-up runs at most once an hour', async () => {
  acct._test.resetPurge();
  const db = fakeDb({ account_events: [old('a', 400), old('b', 366), old('c', 364), old('d', 1)] });
  assert.equal(await acct.purgeOldEvents(db, 365, T), 2);
  assert.deepEqual(db.tables.account_events.map((e) => e.id), ['c', 'd']);
  db.tables.account_events.push(old('e', 500));
  assert.equal(await acct.purgeOldEvents(db, 365, T + 60_000), 0, 'a minute later: not again');
  assert.equal(db.tables.account_events.length, 3);
  assert.equal(await acct.purgeOldEvents(db, 365, T + 3_700_000), 1, 'an hour later: again');
  assert.equal(await acct.purgeOldEvents(db, 0, T + 9e9), 0, '0 = keep everything');
});

test('opening Activity cleans up, returns the entries and says how long they are kept; a failing clean-up does not block reading', async () => {
  acct._test.resetPurge();
  await withAdmin({ account_events: [old('a', 400), old('d', 1)] }, async (run, db) => {
    const out = await run({ op: 'account_events' });
    assert.equal(out.status, 200, JSON.stringify(out.body));
    assert.equal(out.body.retentionDays, 365);
    assert.deepEqual(out.body.events.map((e) => e.id), ['d']);
    assert.deepEqual(db.tables.account_events.map((e) => e.id), ['d'], 'the old one is really gone');
  });
  acct._test.resetPurge();
  await withAdmin({ account_events: [old('d', 1)] }, async (run, db) => {
    const real = db.from;
    db.from = (name) => { const q = real(name); const del = q.delete; q.delete = () => { throw new Error('delete refused'); }; void del; return q; };
    const out = await run({ op: 'account_events' });
    assert.equal(out.status, 200, 'reading still works');
    assert.equal(out.body.events.length, 1);
  });
});

// ── the optional name of a new account ──
test('a name given when creating or inviting an account is kept on the account (tidied), and is optional', async () => {
  const made = [];
  const sb = { ...fakeDb({}), auth: { admin: { listUsers: async () => ({ data: { users: [] }, error: null }), createUser: async (a) => { made.push(a); return { data: { user: { id: 'n1' } }, error: null }; }, inviteUserByEmail: async (to, o) => { made.push({ invite: to, ...o }); return { data: { user: { id: 'n2' } }, error: null }; } } } };
  const actor = { email: 'amira@yycadvisors.com', id: 'a1' };
  const env = { ALLOWED_EMAIL_DOMAINS: 'yycadvisors.com', EMAIL_INVITES: 'on' };
  await acct.createUser(sb, env, actor, { email: 'lee@yycadvisors.com', role: 'viewer', name: '  Lee   Wong ' });
  await acct.createUser(sb, env, actor, { email: 'sam@yycadvisors.com', role: 'viewer' });
  await acct.inviteUser(sb, env, actor, { email: 'kim@yycadvisors.com', role: 'viewer', name: 'Kim Lau' });
  assert.deepEqual(made[0].user_metadata, { full_name: 'Lee Wong' });
  assert.equal('user_metadata' in made[1], false, 'no name: nothing stored');
  assert.deepEqual(made[2].data, { full_name: 'Kim Lau' });
});
