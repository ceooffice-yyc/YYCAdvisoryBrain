// The Editor role: builds the library (materials, lever categories, Gap Log) but never manages people, backups or the search index. No network.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as acct from '../server/accounts.js';
import { handleDb } from '../server/db.js';
import { authenticate, _test as authTest } from '../server/auth.js';
import { handleGroq } from '../server/groqHandler.js';

const ENV = { SUPABASE_URL: 'http://127.0.0.1:9', SUPABASE_SERVICE_ROLE_KEY: 'x', SUPABASE_ANON_KEY: 'y', ALLOWED_EMAIL_DOMAINS: 'yycadvisors.com', ADMIN_EMAILS: 'boss@yycadvisors.com' };
const person = (id, email, role) => ({ id, email, app_metadata: role ? { role } : {}, email_confirmed_at: '2026-01-01T00:00:00Z' });
const PEOPLE = { 'tok-viewer': person('v1', 'view@yycadvisors.com'), 'tok-editor': person('e1', 'edit@yycadvisors.com', 'editor'), 'tok-admin': person('a1', 'adm@yycadvisors.com', 'admin'), 'tok-boss': person('b1', 'boss@yycadvisors.com') };
const withAuth = async (fn) => {
  authTest.cache.clear();
  authTest.setClient({ auth: { getUser: async (token) => ({ data: { user: PEOPLE[token] || null }, error: PEOPLE[token] ? null : { message: 'bad' } }) } });
  try { return await fn(); } finally { authTest.setClient(null); authTest.cache.clear(); }
};
const call = (token, op) => handleDb({ method: 'POST', headers: { authorization: `Bearer ${token}` }, body: { op } }, { env: ENV, now: () => Date.now() });

test('EDIT-01 the role is read from the account: no role = viewer, "editor" = editor, admin (role or server setting) = admin and also an editor', () => withAuth(async () => {
  const who = async (token) => (await authenticate({ authorization: `Bearer ${token}` }, ENV, Date.now(), { fresh: true })).user;
  assert.deepEqual([(await who('tok-viewer')).role, (await who('tok-viewer')).isEditor, (await who('tok-viewer')).isAdmin], ['viewer', false, false]);
  assert.deepEqual([(await who('tok-editor')).role, (await who('tok-editor')).isEditor, (await who('tok-editor')).isAdmin], ['editor', true, false]);
  assert.deepEqual([(await who('tok-admin')).role, (await who('tok-admin')).isEditor, (await who('tok-admin')).isAdmin], ['admin', true, true]);
  assert.deepEqual([(await who('tok-boss')).role, (await who('tok-boss')).isAdmin], ['admin', true]);
}));

const EDITOR_OPS = ['doc_save', 'doc_update', 'doc_delete', 'doc_restore', 'record_save', 'record_delete', 'record_restore', 'trash_list', 'config_save', 'recategorize', 'gap_list'];
const ADMIN_ONLY = ['import_check', 'import_docs', 'config_merge', 'index_status', 'index_repair', 'ask_log_list', 'gap_clear', 'suggestions_set', 'account_events',
  'users_list', 'user_create', 'user_temp_password', 'user_invite', 'user_set_role', 'user_set_disabled', 'user_send_reset', 'requests_list', 'requests_reject_all', 'request_decide'];

test('EDIT-02 a viewer is refused every editor action and every admin action', () => withAuth(async () => {
  for (const op of [...EDITOR_OPS, ...ADMIN_ONLY]) assert.equal((await call('tok-viewer', op)).status, 403, `viewer: ${op}`);
}));

test('EDIT-03 an editor is allowed the library-building actions and refused everything for admins only', () => withAuth(async () => {
  for (const op of EDITOR_OPS) { const r = await call('tok-editor', op); assert.notEqual(r.status, 403, `editor allowed: ${op}`); assert.notEqual(r.status, 401, `editor signed in: ${op}`); }
  for (const op of ADMIN_ONLY) assert.equal((await call('tok-editor', op)).status, 403, `editor refused: ${op}`);
}));

test('EDIT-04 an admin is allowed all of it (an admin is always an editor too)', () => withAuth(async () => {
  for (const op of [...EDITOR_OPS, ...ADMIN_ONLY]) assert.notEqual((await call('tok-admin', op)).status, 403, `admin allowed: ${op}`);
}));

test('EDIT-05 reading an uploaded document with the AI is part of adding material: editors may, viewers may not', () => withAuth(async () => {
  const body = { model: 'openai/gpt-oss-120b', messages: [{ role: 'user', content: 'hi' }], max_tokens: 10 };
  const post = (token) => handleGroq({ method: 'POST', headers: { authorization: `Bearer ${token}` }, body }, { env: ENV, keys: ['k'], forward: async () => ({ status: 200, text: '{}' }) });
  assert.equal((await post('tok-viewer')).status, 403);
  assert.equal((await post('tok-editor')).status, 200);
  assert.equal((await post('tok-admin')).status, 200);
}));

// ── accounts ──
function fakeSb(users) {
  const events = [];
  return {
    events, users,
    from: () => ({ insert: async (row) => { events.push(row); return { error: null }; }, select() { return this; }, order() { return this; }, limit() { return this; }, then(r) { r({ data: [], error: null }); } }),
    auth: { admin: {
      listUsers: async ({ page }) => ({ data: { users: page === 1 ? users : [] }, error: null }),
      getUserById: async (id) => ({ data: { user: users.find((u) => u.id === id) }, error: null }),
      updateUserById: async (id, attrs) => { const u = users.find((x) => x.id === id); if (attrs.app_metadata) u.app_metadata = { ...u.app_metadata, ...attrs.app_metadata }; return { data: { user: u }, error: null }; },
      createUser: async ({ email, app_metadata }) => { users.push({ id: `n${users.length}`, email, app_metadata, email_confirmed_at: 'x' }); return { data: {}, error: null }; },
    } },
  };
}
const OWNER = { id: 'a1', email: 'adm@yycadvisors.com', isAdmin: true };

test('EDIT-06 an admin can make someone an editor, and the Users list shows it', async () => {
  const sb = fakeSb([person('a1', 'adm@yycadvisors.com', 'admin'), person('a2', 'adm2@yycadvisors.com', 'admin'), person('v1', 'view@yycadvisors.com')]);
  assert.deepEqual(await acct.setRole(sb, ENV, OWNER, { id: 'v1', role: 'editor' }), { email: 'view@yycadvisors.com', role: 'editor' });
  assert.equal(sb.users.find((u) => u.id === 'v1').app_metadata.role, 'editor');
  assert.equal((await acct.listUsers(sb, ENV, Date.now())).find((u) => u.id === 'v1').role, 'editor');
  await assert.rejects(acct.setRole(sb, ENV, OWNER, { id: 'v1', role: 'boss' }), /viewer, editor or admin/);
});

test('EDIT-07 there must always be one admin: the last admin cannot become an editor either', async () => {
  const only = fakeSb([person('a2', 'adm@yycadvisors.com', 'admin'), person('v1', 'view@yycadvisors.com')]);
  const env = { ...ENV, ADMIN_EMAILS: '' };
  await acct.setRole(only, env, { id: 'someone-else', email: 'x@yycadvisors.com', isAdmin: true }, { id: 'a2', role: 'editor' }).then(
    () => assert.fail('the other admin was the last one'),
    (e) => assert.match(e.message, /at least one admin/),
  );
});

test('EDIT-08 an account made as an editor gets the editor role, and a viewer gets none', async () => {
  const sb = fakeSb([person('a1', 'adm@yycadvisors.com', 'admin')]);
  await acct.createUser(sb, ENV, OWNER, { email: 'new.editor@yycadvisors.com', role: 'editor' });
  await acct.createUser(sb, ENV, OWNER, { email: 'new.viewer@yycadvisors.com', role: 'viewer' });
  assert.equal(sb.users.find((u) => u.email === 'new.editor@yycadvisors.com').app_metadata.role, 'editor');
  assert.equal(sb.users.find((u) => u.email === 'new.viewer@yycadvisors.com').app_metadata.role, undefined);
});
