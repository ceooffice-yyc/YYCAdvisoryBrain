# YYC Advisory Brain

An internal, **closed-book** knowledge base for YYC's advisory work. Upload case studies (`.docx`), and the app uses AI to pull out every **key strategy**, file it under the right **cash lever**, and keep the document's own wording and impact. Staff can then browse strategies by lever or ask questions that are answered **only from the uploaded material**, with sources.

- **Tech Stack:** React 19 + Vite 8, a tiny Express proxy (local) / Vercel function (hosted), [Groq](https://groq.com) (`openai/gpt-oss-120b`) for AI, [mammoth](https://github.com/mwilliamson/mammoth.js) for reading `.docx`.
- **Supported Language:** English only for now. The Chinese UI and Chinese extraction fields are switched off (commented out in the source, mostly `src/i18n.js` and the screens *in order to save tokens usage*, search for `[ZH disabled for now]`).

---

## What it does

| Tab | Purpose |
|---|---|
| **Knowledge Base** | Library of uploaded documents. Admins upload `.docx` files (single or bulk), review the extracted strategies, edit, delete, back up and restore. |
| **Ask the Brain** | Chat that answers **only** from the library, with citations and verbatim evidence. Anything outside the library is refused. Use `@Document Title` to focus on one document. |
| **Lever Explorer** | Pick a lever (price, volume, cogs…) and see every strategy across all documents side by side, with its impact and source. |
| **Gap Log** *(admin)* | Questions the library could not answer, so you know which material is missing. |

### The levers

Strategies are grouped in this fixed order:

`price` -> `volume` → `cogs` -> `overheads` -> `ar_days` -> `inventory_days` -> `ap_days` -> `talent_strategy` -> `product_differentiation` -> `acquisition_expansion_valuation` -> `others`

`acquisition_expansion_valuation` ("Acquisition, Expansion & Valuation") is for M&A material: acquisition appetite and criteria, buy-and-build, valuation and ownership policy, post-acquisition operating model.

`others` records also carry ONE category and a short "related to" note. The categories (defined once in `OTHER_CAT_DEFAULT_DEFS` in `src/lib/levers.js`):

| Category | What goes in it |
|---|---|
| Legal, Regulatory & IP | legal, regulatory and IP combined: trademark enforcement, licences, contracts, lease clauses |
| Business Model / Execution | how the business runs and continues itself: e.g. a strict direct-to-customer model, hyper-focused positioning, doubling down on what works |
| Financing & Capital | debt, investors/equity, self-funding and reinvestment, cash reserves |
| Operations & Process | SOPs and operating processes |
| Partnerships & Alliances | brand tie-ups, distribution deals, JVs, partner networks |
| Shareholder Governance | avoid 50:50 ownership, divide roles clearly, shareholder rights |
| Uncategorized | only when none of the above fit |

The category is not left to the big extraction prompt: after extraction, one small dedicated call (`classifyOthers`) files every `others` record into exactly one category, so records that the code moved to Others (because they sit under an "Other…" heading) are never left without one.

### How a strategy is shown

```
Strategy name: description (the document's ORIGINAL own words)
┌──────────────────────────────────────────────┐
│ Actual impact: the document's impact text    │ <-- light-brown box; "N/A" if the document doesn't have
└──────────────────────────────────────────────┘
```

---

## Quick start (local)

Requirements: **Node.js 20.19+ (or 22.12+)** and a free [Groq API key](https://console.groq.com/keys).

```bash
npm install
cp .env.example .env # then put your key in .env:  GROQ_API_KEY="xxx"
npm run dev # web app on http://localhost:5173 + API proxy on :8787
```

Open **http://localhost:5173**.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | **Dev mode:** Vite (hot reload) + the Express proxy. |
| `npm run dev:lan` | Same, but **reachable from other devices on your Wi-Fi (`vite --host`)**. Use this, **not** `npm run dev -- --host`. |
| `npm start` | **Builds**, then serves the built app **and** the proxy from one process on **http://localhost:8787**. Best for daily use. Rebuild (stop + `npm start` again) after code changes. |
| `npm run build` | Production build into `dist/`. |
| `npm run lint` | ESLint. |
| `npm test` | Automated tests (see *Tests and evaluation*). |
| `npm run eval -- --from-db` | Measures Ask the Brain on the golden questions (see *Tests and evaluation*). |
| `npm run reindex` | Builds / rebuilds the Ask the Brain search index (see *Search index for Ask the Brain*). |

### Environment variables (`.env`, never committed)

| Variable | Default | Notes |
|---|---|---|
| `GROQ_API_KEY` | – | **Required.** Server-side only; never shipped to the browser. |
| `GROQ_API_KEY_2` … `GROQ_API_KEY_9` | – | Optional extra keys. When a key hits its rate limit (per-minute or per-day) the same request is retried on the next key; see *Multiple Groq keys* below. |
| `PORT` | `8787` | Port of the Express server. |
| `HOST` | `127.0.0.1` | Set `HOST=0.0.0.0` only to share `npm start` on your LAN. |
| `GEMINI_API_KEY` | – | Optional. Meaning-based search for Ask the Brain (see *Search index*), and the Gemini choice in the AI model panel (see *Choosing the AI model*). Use a key with billing on: the library passages are sent to it. |
| `ASK_RATE_PER_MIN` | `20` | Questions per person per minute in Ask the Brain. |
| `ASK_LOG` | on | `off` stops writing the `ask_log` table. |
| `ASK_REASONING` | `low` | How carefully the AI reads before answering: `low`, `medium` or `high`. Higher reads long sources more carefully but is slower and uses more tokens; test it with `npm run eval`. |

### Sharing on the office network

1. Run `npm run dev:lan` (or `npm start` with `HOST=0.0.0.0` in `.env`).
2. Open `http://<your-PC-IP>:5173` (dev) or `:8787` (`npm start`) on the other device.
3. If it does not load: allow inbound TCP 5173/8787 in Windows Firewall (the Wi-Fi profile is often "Public"), and note some office Wi-Fi networks isolate devices from each other.

> Anyone who can reach the server can use your Groq key through the proxy. Only do this on a network you trust.

---


### Multiple Groq keys

The free Groq tier allows about 200k tokens/day per key (roughly 8–9 case studies). Put up to 9 keys in `.env` (or Vercel environment variables):

```
GROQ_API_KEY=gsk_...
GROQ_API_KEY_2=gsk_...
GROQ_API_KEY_3=gsk_...
GROQ_API_KEY_4=gsk_...
```

(`GROQ_API_KEYS=key1,key2,key3` also works.) Behaviour, implemented in `server/groqProxy.js` and shared by the Express server and the Vercel function:

- Key 1 is used first. If Groq answers **429** (per-minute or per-day limit), that key is set aside until its reset time and the **same request is retried on the next key**, so the browser only sees a rate-limit error when *every* key is limited.
- A key that was **rejected (401/403)** is skipped for 10 minutes; a network error moves on to the next key.
- Once a benched key has recovered it is preferred again, in order.
- **Fast extraction** (tick box on the *Add material* screen, on by default): the browser asks the server how many keys it has (`GET /api/groq/chat` returns `{ "keys": n }`), budgets `n × 7,600` tokens per minute instead of one key's worth, extracts up to 4 parts of a document at once, and skips the 45-second pause between uploaded files. The parts' answers are merged in document order, so the records are the same as one by one (checked on the earlier case studies). The time taken is shown after each extraction. Untick it to go back to the original one-part-at-a-time behaviour (the choice is remembered in the browser).
- Keys stay on the server and are never logged. Each key has its own quota, so the keys should belong to different Groq accounts/organisations; several keys of one organisation share one limit.

## Shared online database + sign-in (Supabase)

By default each browser keeps its own copy of the library and anyone can open it. To share one library with the whole team **and require a sign-in**, use Supabase. It is switched on by server settings; with them absent nothing changes.

**1. Create the project** at [supabase.com](https://supabase.com) → *New project* (choose a region near you; save the database password).

**2. Create the tables.** *SQL Editor → New query*, paste [`supabase/schema.sql`](supabase/schema.sql) and run it (safe to run again). It creates real tables: **`documents`**, **`records`** (one row per extracted strategy), **`levers`** (the lever definitions the extraction prompt is built from), **`gap_log`**, **`chats`** and **`suggestions`**. Row Level Security is on with **no public policy**, so the public key cannot read or write anything. Earlier versions kept everything in one `kv` table; it is no longer used and is left untouched.

**3. Keep sign-up closed.** *Authentication → Sign In / Providers → Email*: turn **off** "Allow new users to sign up" and leave **Confirm email** on. Nobody can register on their own: people ask for access on the sign-in screen and an admin approves them in the app (see *How people get an account* below). For the very first admin only, create the account by hand: *Authentication → Users → Add user → Create new user*, enter the email and a password, tick **Auto Confirm User**, and put that email in `ADMIN_EMAILS`.

**Email is optional.** By default (`EMAIL_INVITES` not set) the app sends **no** emails: an admin creates the account and is shown a one-time temporary password to hand over, and the person must choose their own at first sign-in. This is the right setting while you use Supabase's built-in email, which only delivers a few messages an hour and only to members of your Supabase organisation, so invites to ordinary staff would fail. To switch to emailed links later: *Authentication → Emails → SMTP Settings* → turn on **custom SMTP** with your company mail service, in the **Invite user** and **Reset password** templates replace the link address `{{ .ConfirmationURL }}` with `{{ .SiteURL }}/?token_hash={{ .TokenHash }}&type=invite` (and `&type=recovery` in the reset template). With that form the link is only used up when the person presses Continue in the app, so company mail scanners that open every link (a common cause of "This link has expired or was already used") cannot spend it, set **Site URL** and **Redirect URLs** under *Authentication → URL Configuration* to your site (and `http://localhost:5173` for local work), then set `EMAIL_INVITES=on` and `SITE_URL` and redeploy.

**4. Copy the keys.** *Project Settings → API*: the **Project URL**, the **anon public** key and the **service_role** secret.

**5. Add the settings** to `.env` (local) and to Vercel → Settings → Environment Variables (Production + Preview), then restart / redeploy:

```
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_ANON_KEY=eyJ...                 # public key: sent to the page so it can sign people in
SUPABASE_SERVICE_ROLE_KEY=eyJ...         # SECRET: server only, never prefix with VITE_, never commit it
ADMIN_EMAILS=you@yourcompany.com,boss@yourcompany.com   # who are admins; everyone else who can sign in is a viewer
ALLOWED_EMAIL_DOMAINS=yourcompany.com    # who may ask for access or be invited (use your own company domain, never a public one like gmail.com)
#EMAIL_INVITES=on                       # only after custom SMTP is set up in Supabase: use invite / reset emails instead of temporary passwords
SITE_URL=https://your-site.vercel.app   # only with EMAIL_INVITES=on: where invite and reset links lead (also add it to Supabase → Redirect URLs)
ALLOW_GUEST=true                         # optional: show "Continue as guest" (read-only). Guests are OFF unless this is exactly true
```

The server prints `Shared database + sign-in: Supabase` at start-up. (An admin can also be made with `app_metadata.role = "admin"`; see the bottom of `supabase/schema.sql`.)

**6. Move your existing library.** In the *old* setup (the browser or the earlier deployment that has the data) use **Export backup**; after the switch, sign in as an admin and use **Import backup**. Documents, strategies, custom levers, edited built-in levers and Others sub-categories all come with it; anything already in the new database is kept and duplicates are skipped.

**How people get an account** (`server/accounts.js`, the **Users** tab, `src/Root.jsx`). Run the latest `supabase/schema.sql` once: it adds `access_requests` and `account_events`.

1. A new person presses **Request access** on the sign-in screen and enters their name and work email (and, optionally, why). The page always gives the same answer, so it cannot be used to find out who has an account. Only addresses at `ALLOWED_EMAIL_DOMAINS` are kept; there are limits per address and per hour.
2. An admin opens **Users**, sees the request, picks *Viewer* or *Admin* and presses **Approve** (or **Reject**; nobody is contacted on a rejection). An admin can also **create an account** directly. Every action asks for confirmation first.
3. **Without email (the default):** the person **chooses their own password on the Request access form**. No account exists yet: the password is kept only as a bcrypt hash on the request (the `password_hash` column of `access_requests`, a server-only table). Approving creates the account from that hash and they sign in straight away; rejecting, or 30 days without a decision, erases it. Nobody has checked that the email address is really theirs, so approve only requests from people you know sent them. An address listed in `ADMIN_EMAILS` is never accepted by the public form, and only another such owner can create or approve it. An account an admin creates directly gets a **one-time temporary password** (shown once, never stored) that must be changed at first sign-in. **With `EMAIL_INVITES=on`:** the form asks for no password; approving sends an invite email with a one-time link to choose one, and **Forgot password?** appears on the sign-in screen.
4. In the same tab an admin can **make someone an admin or viewer**, **disable / enable** an account (a disabled person is refused immediately; nothing they wrote is deleted), and set a **temporary password** for someone who forgot theirs (or send a reset email when emails are on).
5. **Activity** lists who asked, created, approved, changed a role, disabled, enabled or reset whom, and when (`account_events`). A password is never written to it.

Safeguards: you cannot change, disable or reset your own account, there is always at least one active admin, and admins listed in `ADMIN_EMAILS` are managed in the server settings: another admin cannot disable them or set their password.

How it works (`server/auth.js`, `server/db.js`, `api/db.js`, `src/db.js`, `src/storage.js`, `src/Root.jsx`):

- **Everyone signs in** (email + password), or presses **Continue as guest**. A guest can only **browse the knowledge base and the lever records** (including opening documents): there is no Ask the Brain, no Gap Log, no chat and no editing, and the AI proxy still refuses them. The bottom-left button is **Log in** for a guest and **Log out** for a signed-in person. Guest access lasts for that browser tab. Turn guests off with `ALLOW_GUEST=false`; note that while guests are on, **anyone with the link can read the whole library**. The Groq AI proxy requires the same sign-in, so strangers cannot spend your quota.
- The browser keeps only a session token; every call to `/api/db` and `/api/groq/chat` carries it and the **server** checks it with Supabase. The service-role key never leaves the server. The app talks to the database only through `window.db` (`src/db.js`); with no Supabase the same interface runs on the browser's localStorage, so local development works unchanged.
- **Viewers** (signed in) can read the library, ask questions, and add to the Gap Log. **Admins** (see `ADMIN_EMAILS`) can also change the library: admin accounts are in admin mode as soon as they log in (no Unlock admin button and no shared passcode any more).
- **Chat history is personal**: it is saved per signed-in person (the `chats` table), follows them to any browser or device, and only they (and admins) can read it.
- **Nothing is hard-deleted.** Every row of every table has a `status` (`active` / `deleted`) and `deleted_at`; deleting a document, a strategy, a lever or a gap-log entry only marks it `deleted`, and it disappears from the app. Removing a strategy on the Edit screen and "Clear chat" / "Clear gap log" are soft too. The data stays in Supabase; restore with the SQL at the bottom of `supabase/schema.sql`.
- **Who did what:** every row records `created_by`, `updated_by` and `deleted_by` (the person's email).
- **Lever definitions live in the `levers` table.** Custom levers (name, definition, example, heading words), edits to the 10 built-in levers and the Others sub-categories are rows there, and the **extraction prompt is built from them** every time: a lever you add in *Lever Explorer → Manage lever categories* is part of the next extraction (its id is an allowed value, its definition and example are listed with the built-in levers, and a document heading matching its heading words or its name is filed under it). Existing records keep their lever; re-run extraction on a document to re-sort it.
- **Speed.** The library (lever definitions, document list, lever records) is requested in one call as soon as the page opens, while the sign-in screen is still showing, and again the moment someone signs in, so it is usually waiting when the app appears. A copy is kept in the browser, so a returning visitor sees the library immediately while the fresh copy loads; it is erased on log-out (on a shared computer, log out). Documents are cached in memory for 5 minutes (previews and Ask the Brain), and loaded in the background when you hover a card or open Ask the Brain. Anything about to change data reads fresh from the server. Large tables are read page by page (Supabase returns at most 1,000 rows per request). For the best response time, deploy the Vercel functions in the same region as your Supabase project.
- If the database cannot be reached, the app shows an error instead of an empty library, so a failed read can never overwrite real data. A session that ends (or is revoked) returns the person to the sign-in screen; access changes can take up to a minute to apply.
- Each edit saves only what changed (one document, one record, one lever), so two admins no longer overwrite each other's whole library; the last save of the *same* item wins.
- Free tier: 500 MB, and a project with no activity for about a week is paused (resume it from the dashboard).
- If `SUPABASE_URL` and the service-role key are set but `SUPABASE_ANON_KEY` is missing, the app shows a "server is not set up correctly" screen instead of silently falling back to browser storage.

## Search index for Ask the Brain (keyword + meaning)

With a big library the browser should not download every document for each question. Instead the server keeps a search index in Supabase:
each document is cut into ~800-character chunks that never cross a section heading (`doc_chunks` table), searched by keyword (Postgres full-text) **and** by meaning
(pgvector embeddings from Google's `gemini-embedding-001`, 768 dimensions), and only the best chunks go to the AI. Saving, editing, importing or deleting
a document updates its chunks automatically. If the index is missing, empty or failing, the server quietly searches the documents in memory instead (slower with a big library, and keyword-only), so Ask the Brain never stops working.

One-time setup:

1. **Supabase → SQL Editor:** run the (re-runnable) `supabase/schema.sql`. The last part enables `vector`, creates `doc_chunks` and the `search_chunks` function.
2. **`.env`:** add `GEMINI_API_KEY` (Google AI Studio → Get API key). Use a key with billing enabled for the company library; embedding the whole library costs cents.
   Check Google's current Gemini API terms for how unpaid and paid usage are treated before sending company documents.
3. `npm run reindex -- --check` tests the key. Then `npm run reindex` indexes the documents already in the library (`-- --missing` only does what is not indexed yet).
4. Restart the server (or redeploy). Ask a question, then open **Gap → Recent questions → All**: the row shows `hybrid` when the keyword + meaning search is working, `keyword` when no `GEMINI_API_KEY` is set (or Gemini was unreachable), and `browser` when the server had to fall back to searching in memory.

Admins can see the index health on the **Gap Log** screen ("Search index"): it lists any material that is not searchable by meaning and has a **Repair now** button, so `npm run reindex -- --missing` is no longer needed for day-to-day use. If the index cannot be built when a material is saved, the save still succeeds and a warning is shown.

How a document is cut into searchable chunks (`server/chunking.js`, version 2): a section heading is recognised even when the text numbers it ("4. Acquisition Criteria"); a table is kept as one labelled line per row ("Debtor Type: Avoider; Behaviour: ..."), unless it is only a page-layout table; and every chunk carries the material's title and industry, so the company name is searchable in each one. When this changes, run `supabase/schema.sql` once (it adds the `context` and `chunk_version` columns), then press **Repair now** on the Gap Log screen: it re-cuts every material that was cut by an older version.

Notes: without `GEMINI_API_KEY` the index still works for keywords only. The index is derived data and can always be rebuilt with `npm run reindex`.
Changing the embedding model or size means changing `EMBEDDING_DIMS` in `server/embeddings.js` **and** `vector(768)` in `schema.sql`, then re-indexing.
The SQL is plain Postgres + pgvector, so it also works if the company later self-hosts Supabase or Postgres.

## How Ask the Brain works

```
 browser ──POST /api/ask──▶  handler (sign-in, limits, log)  ──▶  pipeline
                                                                   1 understand   one small AI call: list or question? which lever? follow-up rewritten, keywords added
                                                                   2 retrieve     search index (keyword + meaning), falls back to searching documents in memory
                                                                   3 context      best lever records + best passages, tagged [R1] [C2]..., within a size budget
                                                                   4 answer       the AI answers only from those, tagging each statement with its source
                                                                   5 finalize     references, "Why this answer" rows, match %, closest document: built in code from the tags
                                                                   6 verify       figures in the answer that appear nowhere in the sources are flagged
```

The AI only writes the answer text and the source tags. Everything the screen shows about *where an answer came from* is built in code from those tags,
so a reference or a quoted passage can never be invented. A figure that cannot be found in the sources gets a visible warning.

Without the shared database (local mode) the very same pipeline runs inside the browser, on the documents that browser holds.

| Where | What |
|---|---|
| `server/ask/pipeline.js` | The pipeline above. Pure: no network or database of its own, so it runs on the server, in the browser and in tests. |
| `server/ask/router.js` `context.js` `prompt.js` `postprocess.js` `verify.js` `text.js` | One file per step. Also pure. |
| `server/ask/localRetrieval.js` | Search by BM25 over in-memory chunks: local mode, the server's fallback, and the evaluation script. |
| `server/ask/serverDeps.js` | Connects the pipeline to Supabase: indexed search first, in-memory fallback if the index is missing or failing. |
| `server/ask/llm.js` | The server's AI client: one shared per-minute token budget for everybody, key failover, typed rate-limit errors. |
| `server/ask/handler.js` | `POST /api/ask`: sign-in, input checks, per-person rate limit, error mapping, logging. Used by `server/index.js` and `api/ask.js`. |
| `server/indexing.js` `embeddings.js` `chunking.js` | The search index (see *Search index for Ask the Brain*). |

### Operating it

- **Who can ask:** signed-in people only (guests cannot; every question costs AI tokens). `ASK_RATE_PER_MIN` (default 20) limits each person.
- **How many people can ask at once** is set by your Groq plan, not by this app. Each Groq key allows about 8,000 tokens a minute, and one question uses roughly 4,000-6,000 (two AI calls), so each key serves only one or two questions a minute; with 4 keys, about 5-6 questions a minute for the whole company. The server smooths traffic (a call waits a few seconds for room, then goes ahead and Groq decides; if every key is limited and the wait is under 20 s it waits and retries, otherwise people see "AI per-minute limit, wait about N seconds"). For more than a handful of simultaneous users, move the Groq account to a plan with higher limits or add keys (`GROQ_API_KEY_2` ...).
- **Errors people see:** the AI service's per-minute or daily limit with the time to wait, "you are asking very quickly" (your own per-minute limit), or a generic message. Internals are never sent to the browser.
- **Hosting:** `npm start` (one Node process serves the site and the API) on a company server; or Vercel, where `api/ask.js` is the same endpoint (`maxDuration` 60 s).
  The server needs outbound HTTPS to Supabase, Groq and (optionally) Google's Gemini API. Per-person limits and the AI budget are kept per server instance, so with several instances each enforces its own share.
- **The log:** every question is written to `ask_log` (set `ASK_LOG=off` to stop; delete old rows whenever you like). Admins see it under **Gap → Recent questions**:
  not-covered questions, thumbs-down answers (people can rate any answer), and answers with figures nobody could match. Refused questions also go on the Gap list.
  `supabase/schema.sql` ends with ready-made SQL for refused questions, thumbs-down answers, unmatched figures and answer times (median and 95th percentile).
- **The match %** in *Why this answer* is how strongly a passage or record matched the search (for the server search: how well the keyword and meaning rankings agree), **not** the probability that the answer is right.

### Tests and evaluation

| Command | What it does |
|---|---|
| `npm test` | About 40 automated tests with fakes (no network, no real data): the pipeline, router, references, number checks, rate limits, the HTTP handler, and the server wired to a fake database. |
| `npm run eval -- --from-db` | Reads your library from Supabase (read only, no answer AI; one small meaning-search call per question) and searches it as the website does. `--library backup.json` works from a backup file with no network, using a simpler keyword-only search, so a miss there may not be a miss on the website. It: runs the questions in `eval/golden.json` through the search and reports how often the right documents rank on top, and how well "N volume strategies" style requests stay on the right lever. Fails (exit 1) below the thresholds in that file. |
| `npm run eval -- --library backup.json --live` | Also runs the whole pipeline with the AI (uses your Groq keys, a few minutes) and checks each answer is given or refused correctly, cites the right documents, has no unmatched figures and no leaked tags. Writes `eval/reports/`. |
| `... --live --hosted` | Same, but searches through your real Supabase index (keyword + meaning), exactly as the website does, so you can measure what the embeddings add. Needs `SUPABASE_*` (and `GEMINI_API_KEY`) in `.env`; reads your real library. |

**Habit that keeps the chatbot good:** whenever a real question goes wrong, add it to `eval/golden.json` (with the documents that should answer it), then fix, then run `npm run eval`.

## Choosing the AI model (everyone) and managing the list (admins)

Everyone who is signed in sees a **model chip** inside the question box of Ask the Brain, just left of **Ask / Stop** (on a phone it is in the bottom row of the box). It opens a list of the models the admin switched on (a popover above the chip, or a bottom sheet on a phone). Closing: **Escape**, the close button, picking a model, or a click or tap anywhere outside.

- **Recommended** is a small tag on one model, not a choice of its own. A person who never chose gets that model, and follows it when the admin moves the tag. Picking another model is **remembered on the server for that person**; picking the tagged one again goes back to following it. With only one model switched on, people see no picker.
- Each row is a plain line icon, the model name and one short line (for example "Steady, everyday answers"). A model that sends library passages to Google shows a small globe.
- **The server never trusts the browser.** Each message names the model wanted; it is used only if it is in the list, switched on and its key is set up on the server. Otherwise the Recommended model answers. It is read again at the start of **every message**, so a change reaches the next message and never touches an answer already being written. If the chosen model cannot answer (a rate limit or an error), the admin's **fallback** answers that one message and the chosen model is tried again for the next.
- If the list cannot be read at all, the picker is simply hidden and GPT-OSS 120B (the built-in default) answers, as before.
- Each answer's "How this answer was made" says which model wrote it (and if the fallback did), the ask log keeps it in the trace, and each admin change is on the Activity trail.

**Manage models (admins only):** the picker has a **Manage models…** link that opens a large window.

- A table (cards on a phone) with a switch for each model, the **Recommended** and **Fallback** choices, the price per 1M tokens, a **Test** button and **Edit** (name, one line, prices). The Recommended and the fallback must be different models, both must be switched on, and at least one model is always on.
- **Add a model** (Groq or Gemini only): model ID, name, one line, prices. It must pass the **Test** (one real call) before it can be added, and it is added **switched off**. It is switched on later, and the server tests it again on Save. A model whose key is missing on the server is shown as such and cannot be switched on. No keys are typed in the website: the keys stay in `.env` and Vercel.
- **Save** asks for a confirmation (it applies to everyone). Models are never deleted, so past answers keep their names.
- The list is stored in the existing `app_settings` table (key `ai_catalog`; each person's choice is `ai_pref:<user id>`), so **no new database step** is needed beyond the one-time `app_settings` part of `supabase/schema.sql` (safe to run again). Until then the screen works on the three built-in models and Save says what to run.
- The three built-in models: **GPT-OSS 120B** and **Qwen 3.8 27B** on Groq (the `GROQ_API_KEY` variables) and **Gemini 3.5 Flash-Lite** on Google (`GEMINI_API_KEY`). Material extraction, embeddings and online research are not affected.

**WebSearch** (the switch for online research) is a pill with an icon inside the question box, left of the question. Hover or focus it to read what it does; on a phone a one-line note shows while it is on.

## Deploy to Vercel

The repo is Vercel-ready: the static site is built by Vite and `api/groq/chat.js` replaces the Express proxy.

There  is an **available deployed web site** that you might get reach on: 

👉 [Click here to visit YYC Advisory Brain](https://yyc-brain.vercel.app/)

1. Push to GitHub and import the repo in Vercel (framework preset: **Vite**).
2. **Project -> Settings -> Environment Variables:** add `GROQ_API_KEY` (and optionally `GROQ_API_KEY_2`, `GROQ_API_KEY_3`, `GROQ_API_KEY_4`) for Production + Preview.
3. Redeploy (a new key only applies to new deployments).

Things to know when hosted:

- The function has `maxDuration = 60` s, because a long document can take 20–40 s of model time per chunk.
- **Without Supabase, each person has their own library.** Data is stored in the browser's `localStorage` (≈5 MB). The Vercel site starts empty and is not shared between staff or with `localhost`. Move data with **Export backup** and **Import backup** (Knowledge Base tab).
- A shared library for the whole team, with sign-in: see **Shared online database + sign-in (Supabase)** above.
- Without Supabase the site and `/api/groq/chat` are **public** unless you protect the deployment, so anyone with the link can spend your Groq quota. With Supabase sign-in both require a signed-in account.

---

## Using it

### Add a case study (admin)

1. In **Knowledge Base**, unlock admin mode. The default passcode is **`12345`**, so **change it** under the admin settings.
2. Upload one or more `.docx` files. Bulk uploads are processed one after another with pauses for Groq's rate limit.
3. **Review** the extracted strategies: check the lever, the wording and the impact, skip anything wrong, then **Save**. Similar existing strategies are flagged as a warning (nothing is removed automatically).

### Backup and restore

**Export backup** downloads `yyc-brain-backup-YYYY-MM-DD.json` (documents, strategies, config). **Import backup** first opens a **preview window**: every material in the file with its status (*New*, *Already in the library*, or *Was deleted*), its strategies (click *Preview*), and the lever settings found in the backup (custom levers, edited built-in levers, Others sub-categories). New items are ticked; untick what you do not want, then press **Import selected**. Nothing is saved before that, and *Cancel* leaves the library untouched. Existing and previously deleted materials are never overwritten or brought back. Do this before clearing browser data or moving to another browser/host.

---

## Document format the extractor expects

It is built for YYC case studies: a narrative part, then an **"Analysis" / "Power Cash Links"** part. Only the **key strategies** part is read, and everything else is deliberately ignored (background, timeline, failed strategies, "Problems Encountered & Solutions", website links).

```
Pricing                              ← lever heading
  No discounts: <description>        ← "Title: description"  (or the title alone on one line, description on the next)
  Actual Impact: <what happened>     ← used as the impact
  Power Cash Link: <why it helps>    ← never used as the impact
Volume
  ...
Other Key Strategies For Growth      ← "Other…", "Strategies Used to Grow…", "Additional … Strategies:" → others
```

Recognised lever headings include Pricing/Price, Volume/Sales, COGS/Cost of Goods Sold, Overhead, Inventory (days), Receivable Days / Accounts Receivable, Payable Days / Accounts Payable, Talent Strategy, Unique Product Differentiation, and "Other…"-style headings. Short summary cards (`Problem / Key Strategy / Formula / Result`) are also supported.

### M&A case studies

A document is treated as an **M&A document** only when it has at least two M&A section headings (it is decided by structure, never by the word "acquisition" appearing in the text, so ordinary case studies that mention an acquisition are unaffected):

```
3. Acquisition M&A Appetite  /  M&A Appetite
4. Acquisition Criteria
5. Post-Acquisition Strategy
6. What <Company> Brings to Acquired Companies
```

Only those sections are read (background and the closing one-line summary are ignored). In code each strategy or criterion is first turned into one block, `Title: <all its text>`, so quote lines, list items and bullets stay inside their strategy and never become records of their own. A block without a title (for example the whole Post-Acquisition section) is named with a phrase copied word for word from the document. The "What <Company> Brings…" section always becomes **one** record. All records use the Acquisition, Expansion & Valuation lever, and a realised result (for example revenue that grew after an acquisition) goes in the impact box.

---

## How extraction works

The extraction is a code + AI pipeline in `src/pipeline/extract.js` (`extractDocument`). The model is **not** trusted to structure the document or copy it faithfully, so the code does that part:

1. **Scope** – keep only the key-strategies part (`scopeMaterial`).
2. **Tidy** – merge "title line + description line" layouts into `Title: description`, drop table-template leftovers (`normalizeParas`).
3. **Chunk** – split into small chunks (≤ ~3,800 chars / 6 strategies) that never end on a heading, and tell each chunk which heading it continues under (`chunkMaterial`). One call per chunk keeps every answer small enough to fit the model's output budget.
4. **Extract** – one Groq call per chunk returns `strategy_name`, `description`, `impact`, `lever`, `section`.
5. **Coverage guarantee** – the code finds every `Title: description` in the document; any title with no record is re-sent once in a recovery call (`findStrategyParas`).
6. **Fix up in code** – lever and section come from the heading the strategy actually sits under (not the model's guess); descriptions and impacts are restored to the document's **exact original words, at any length** (labelled "Actual Impact / Impact / Financial Impact / Result" paragraphs are used whole); a Power Cash Link is never accepted as an impact (→ `N/A`); look-alike characters are normalised; records are sorted by lever, then document order.

**Two documents skip this pipeline's AI step or change its path:**

- **Numbered collection / receivables playbooks** (`src/collectionExtraction.js`, no AI call). A document about collection or receivables with at least 8 numbered `n.m` items in 3 or more groups is read by code. Sections come from the Word file's own heading styles, so any heading names work; with plain text (no Word styles) they are inferred from the numbering and a few known YYC headings. Every section becomes records (`ar_days`, `framework`) and anything that did not become a record is listed in a notice on the review screen. In plain-text mode, an unnumbered section with an unknown name can be merged into the record above it, so upload the `.docx`. Records already saved do not change: delete the document and upload it again.
- **Summary-card documents** (two or more `Key Strategy:` lines, `src/summaryCardExtraction.js`). Each card's title is a short label from the first words of the strategy, set by code (`splitStrategy`) rather than by the model.

**M&A documents** (a document with two or more M&A section headings) are filtered by code to those sections before the model sees them. The headings are matched by pattern (`MNA_SECTION_RE`): "M&A Appetite" may be followed by more words ("M&A Appetite & Capital Allocation"), and "What X Brings / Provides / Offers to Acquired Companies" all count. A heading that does not match is silently dropped together with its section, so when a new M&A document loses a section, check its heading against that pattern first. A "What X Brings…" section of titled items (6.1, 6.2 …) gives one record per item; an untitled list there is still folded into one record. `npm test` covers this (`test/mnaExtraction.test.mjs`).

**Two layouts of ordinary case studies that used to be split wrongly** (`normalizeParas` in `src/pipeline/extract.js`):
- *A numbered strategy with supporting points*: `1. Lean into Strengths (…)`, then an intro sentence ending in a colon, then `Label: point` lines. That is ONE strategy (the numbered title); the labelled lines are its description. If the model still returns the points as separate records, `foldSupportGroups` merges them back. A numbered group heading with titled strategies right under it (no intro sentence) is unchanged.
- *Product Differentiation lists*: plain lines with no action verb. A label of 3 words or fewer (`Packaging`) keeps its own lines until the document's empty paragraph that separates groups; every other line is its own strategy, and a bracket becomes the description (`Fast delivery (within 1-2 days)` → `Fast delivery: within 1-2 days`). A line with no bracket and no further text is stored as its own one-line record.

**Collections of separate stories** (`src/compilationSplit.js`). A file like "13 company case studies in one document" is offered for splitting into one card per story, each saved as its own case study. Code finds the story starts (numbered lines in a running order, `Case N:` lines, Word headings of one level, or plain `Name (Industry)` lines) and only offers the split when the stories also share the same field labels (Problem / Key Strategy / ...), cover most of the file, and are not section names or steps (Pricing, Year 1). Word headings alone never decide. A split is offered only when every story has a `Key Strategy:` field, so the records are read exactly by code; other collections go through the normal extraction. The text is cut, never reworded (the cards joined together are the file). Accepting costs ONE small AI call for all cards (lever and industry for each, about 2,000 tokens in), against about 25,000 for extracting such a file whole; if that call fails the cards land under Others with a warning. On the single upload screen, and on each file of a bulk upload, the person chooses *Split into N cards* or *Keep as one document*; the cards then appear in the bulk list to be reviewed and saved one by one. Each card carries a "Source" section naming the original file (no database change). **Titles:** these stories have no title of their own, so the same single AI call also writes a short label (3-8 words) for each strategy; the description stays the WHOLE original sentence, nothing cut. A label is kept only if code finds it fits (2-10 words, not the whole sentence, and it shares a real word with the sentence); otherwise the old code split into title + rest is the fallback. The whole-file extraction of a card document (two or more `Key Strategy:` lines) follows the same rule through `usableTitle` in `src/summaryCardExtraction.js`. `npm test` covers it (`test/compilationSplit.test.mjs`).

**Bulk list: save or discard several at once** (`src/bulkSave.js`). Every extracted item has a tick box, with *Select all ready*, *Select only the safe ones*, *Save selected (n)* and *Discard selected (n)*. An item is ticked for you only when it has records to save, no warning, and no record similar to one already in the library (same lever and the same 0.35 similarity cut-off the review screen uses); anything else shows a yellow flag ("needs a look", "1 record similar to the library") and starts unticked, and ticking it yourself is allowed. Saving runs one document at a time with the same save code as the single review; if one fails it stays in the list with the error and the rest are still saved. Per-item *Review & save* is unchanged.

**Questions before actions** (`ConfirmModal`, which also accepts a title, detail lines and button labels). A confirmation appears before: saving from the review screen, saving selected items, saving edits to a saved document, discarding one item or the ticked ones, stopping the queue, leaving the review screen, and going back (add screen, bulk list, edit screen). Going back while an extraction runs says so: leaving the add screen cancels the extraction (its late answer is ignored), and leaving the bulk list stops the queue and discards its items; the AI calls already started finish in the background but their results are not used. The add and edit screens only ask when there is something to lose (text typed, or a changed field).

**Review-screen notices** (`src/extractionNotices.js`): a "Please check before saving" box appears when something was left out. Only the first **60,000 characters** of a document are saved (and so searchable); a longer document gets a warning to split it.

Closed-book chat (`ChatPanel`) retrieves the most relevant documents and passages, asks the model to answer only from them with verbatim evidence, and logs refused questions to the Gap Log.

---

## Groq limits and the on-screen messages

The free Groq tier has two limits that matter:

- **Per minute** (~8,000 tokens): the app paces itself and shows a live "retrying in Ns" countdown if it is hit.
- **Per day** (200,000 tokens): when reached, the app stops and shows how long until it resets. A long document costs roughly 20–25k tokens, so the free tier covers about 8–9 documents per day. The Dev tier removes the cap.

If you see `429` in the browser console, this is the cause.

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| Logo missing on Vercel | The logo lives in `public/logo.png` and is referenced as `/logo.png`. Make sure that file is committed. |
| AI calls fail on Vercel | `GROQ_API_KEY` not set (or set but not redeployed). |
| "Daily limit" message although you added more keys | The extra keys must be named `GROQ_API_KEY_2`, `_3`, … (or listed in `GROQ_API_KEYS`), and the server restarted / Vercel redeployed. The console shows `Groq keys loaded: N` at start-up. |
| `npm start` page does not update | Stop the server and run `npm start` again; it serves the last build. |
| `localhost:5173` unreachable after `npm start` | `npm start` uses **:8787**; `:5173` is dev mode only. |
| Not reachable from another device | Use `npm run dev:lan`, allow the ports in Windows Firewall, check for Wi-Fi client isolation. |
| A strategy is missing or misfiled | Re-upload after restarting the server (old records keep their old values). If it persists, check the document's heading wording against the list above. |
| "Your session has ended" / back at the sign-in screen | The login expired or was revoked: sign in again. |
| "Your account is not an administrator" | Add the email to `ADMIN_EMAILS` (or set `app_metadata.role = admin`) and restart / redeploy. |
| "Wrong email or password" for a correct password | The user must exist in Supabase → Authentication → Users and be confirmed; check the project URL / anon key belong to the same project. |
| Library looks empty after enabling Supabase | The new database starts empty: use Export backup in the old browser, then Import backup. If the page shows a database error instead, check `SUPABASE_URL`, the service-role key, and that the latest `supabase/schema.sql` was run (it creates the tables the app reads). |
| "Quota"/import error | `localStorage` is limited to ~5 MB; export a backup and remove old documents. |

---

## Project structure

```
api/groq/chat.js     Vercel serverless proxy to Groq (production)
api/ask.js           Vercel twin of POST /api/ask (Ask the Brain)
server/index.js      Express proxy + static server (local / npm start)
src/main.jsx         Entry point: draws a loading page at once, starts the storage layer, then the app (src/Boot.jsx)
src/App.jsx          The app shell: navigation, the top bar, pop-ups, and the on-demand loading of every screen (src/lazyScreen.js)
src/screens/         One file per screen, each downloaded when first used: KnowledgePanel (browse + admin add/extract/review/edit),
                     ChatPanel (Ask the Brain), ExplorerPanel, LeverManagerModal, GapPanel, UsersPanel, PreviewModal
src/ui/              Shared pieces: Icon, Skeleton (loading placeholders), GlobalStyles, ConfirmModal, ProfileModal, AdminGate, CommandPalette, ScreenBoundary
src/pipeline/        The extraction rules: headings.js (small: which lever / M&A section a heading is), extract.js (the pipeline; downloaded when an admin extracts),
                     text.js (shared text helpers), docx.js (reads a Word file; the Word reader is downloaded then)
src/lib/             levers.js (levers, categories, definitions), ai.js (calls to the AI proxy, budget, retries), util.js (small helpers)
src/theme.js         Colours (CSS variables from src/index.css, light and dark) and shared styles
src/i18n.js          All screen text
src/storage.js       window.storage: this browser's storage + Supabase sign-in (guest mode, session token)
src/db.js            window.db: every read/write of the library; Supabase through /api/db, or localStorage
src/Root.jsx         Sign-in screen + error screen shown before the app
server/ask/             Ask the Brain: pipeline, router, prompt, references, number checks, AI client, HTTP handler (see above)
server/indexing.js   Search index: chunks + Gemini embeddings in Supabase, hybrid search
server/chunking.js   Cuts documents into section-exact chunks (shared with the browser)
scripts/             reindex.mjs (build the search index), eval.mjs (measure the chatbot)
eval/golden.json     The questions the chatbot is measured on
test/                Automated tests and a small invented library for them
server/auth.js       Verifies the Supabase session on every request; decides who is an admin
server/db.js           /api/db: documents, records, levers, gap log, chats; roles; soft delete
api/db.js              Vercel twin of the /api/db route
supabase/schema.sql  The tables to create in Supabase (documents, records, levers, gap_log, chats, suggestions, doc_chunks, ask_log)
public/logo.png      YYC logo (served at /logo.png)
index.html           HTML shell, with a static loading page
scripts/check-budget.mjs   Size budget (npm run budget)
e2e/                 Browser tests (npm run e2e) and the speed measurement (npm run perf)
docs/                Requirements, design, fallbacks, verification, performance
vite.config.js       Dev proxy: /api → http://127.0.0.1:8787
.env.example         Required environment variables
```

## Security notes

- The Groq key stays on the server (`.env` locally, Vercel env vars when hosted); `.env` is git-ignored.
- **Guests are off unless `ALLOW_GUEST=true`.** A guest can only read (the library, lever records and documents), is limited per address (`GUEST_RATE_PER_MIN`, default 60), and no copy of the library is left in a guest's browser. A guest can read **every** document in full, so only switch guests on if everything in the library may be seen by anyone with the link.
- **The AI proxy (`/api/groq/chat`) is for admins only** and only passes the app's own kind of request: its one model, text messages, capped sizes (`server/groqHandler.js`). On a hosted site with no Supabase sign-in it refuses to run. Everyone else asks questions through `/api/ask`, where the server writes the prompts.
- **Document HTML is cleaned twice:** when it is saved (`server/sanitize.js`) and again when it is shown (`src/safeHtml.js`). Scripts, event handlers, frames, forms, styles and pictures or links to other sites are removed.
- **Security headers** go out with every response (`server/securityHeaders.js` for the Node server, `vercel.json` for Vercel; keep the two the same): a Content-Security-Policy that only allows scripts from this site, no framing, no MIME sniffing, no referrer.
- **Rate limits** (`server/rateLimit.js`): per person on the database API (`DB_RATE_PER_MIN`, default 300), the AI proxy (`GROQ_RATE_PER_MIN`, default 300) and Ask the Brain (`ASK_RATE_PER_MIN`, default 20); per address for guests and for repeated wrong tokens. They are kept in each server instance's memory, so on Vercel they slow abuse down rather than enforce an exact quota.
- **Only confirmed accounts** can use the app, and only admins can change the shared example questions.
- An unknown page address answers a real 404 (`public/404.html`); an unknown `/api` address answers a JSON 404.
- Behind a reverse proxy set `TRUST_PROXY=1` so the limits see the visitor's address instead of the proxy's.
- Tests: `npm test` (unit, including `test/security.test.mjs`) and `npm run e2e` (a real browser against the built app on a test port, with no database and no AI calls).
- **With Supabase** everyone signs in with their own account; admins are decided on the server (`ADMIN_EMAILS`), there is no shared passcode, and only admins can change or delete. Keep sign-up switched off in Supabase: people get in only by an admin approving a request or sending an invite (Users tab).
- **Without Supabase** the admin passcode is a convenience lock stored with the data, **not** real authentication. Anyone with browser access to the data can read it. Do not treat the library as confidential on a public deployment without adding proper access control.

