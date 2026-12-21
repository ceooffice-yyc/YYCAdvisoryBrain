# Requirements register: redesign, speed and security

Source: the request of 2026-11-19 ("redesign the UI, better performance, higher security") and the answers given the same day.
Agreed approach: **restyle and restructure in phases**, in this order: **1. security, 2. speed, 3. visuals**. Every existing feature is kept.

Status: Verified (evidence in `docs/VERIFICATION.md`), Built (not yet verified), Planned.
This file is also the traceability table: each requirement names the code that owns it and the tests that check it.

## Phase 1: security (this change)

| ID | Requirement | Priority | Acceptance criteria | Owner (code) | Tests | Status |
|---|---|---|---|---|---|---|
| SEC-01 | Guests stay available, but safely | Must | Guest browsing works only when `ALLOW_GUEST` is exactly `true`. A guest can only read (library, records, documents); every write, chat, Ask, Users or log operation answers 401. Guest reads are limited per address per minute. No copy of the library is left in a guest's browser. | `server/db.js` (`guestAllowed`, `handleDb`), `src/db.js` (`keepCopy`) | `test/security.test.mjs` SEC-01 | Verified (server); browser copy: Built |
| SEC-02 | The AI proxy is not an open relay | Must | With sign-in configured only admins may call `/api/groq/chat`. Only the app's model, at most 4 text messages, 60,000 characters and 8,000 answer tokens pass; other options are dropped. On a hosted site with no sign-in it answers 503. The key count is told to admins only. | `server/groqHandler.js`, `api/groq/chat.js`, `server/index.js` | `test/security.test.mjs` SEC-02, `e2e/security.spec.js` SEC-02 | Verified |
| SEC-03 | Document HTML cannot run script | Must | HTML is cleaned when saved (server) and again when shown (browser): no script, handlers, frames, forms, styles, or pictures and links to unsafe places. Normal Word content (headings, lists, tables, bold, embedded pictures) survives. | `server/sanitize.js`, `src/safeHtml.js`, `server/db.js` (`docToRow`) | `test/security.test.mjs` SEC-03, `e2e/security.spec.js` SEC-03 | Verified |
| SEC-04 | Security headers on every response | Must | Content-Security-Policy (scripts from this site only), nosniff, no framing, no referrer, permissions policy. The app, including reading a Word file, works under the policy with no errors. | `server/securityHeaders.js`, `vercel.json` | `test/security.test.mjs` SEC-04, `e2e/security.spec.js` SEC-04 (two tests) | Verified on the Express server. **Not verified on Vercel** (needs a deployment) |
| SEC-05 | Rate limits | Should | Per person on the database API and the AI proxy, per address for guests and for repeated wrong tokens, per person on gap-list entries. A limited caller gets 429 with the time to wait. | `server/rateLimit.js`, used by `server/db.js`, `server/groqHandler.js`, `server/ask/handler.js` | `test/security.test.mjs` SEC-05 (three tests) | Verified. Limits are per server instance (see Known limits) |
| SEC-06 | Only verified accounts; shared content is admin-only | Should | An account whose email is not confirmed is refused (403). Only admins can change the shared example questions. | `server/auth.js`, `server/db.js` (`suggestions_set`), `src/App.jsx` (viewers show stored examples) | `test/security.test.mjs` SEC-06 (two tests) | Verified (server) |
| ACC-07 | Invite and reset links survive mail scanners | Must | A link of the form `/?token_hash=…&type=invite` shows a Continue button; the link is only used up when Continue is pressed. A used or expired link gives a clear message. The older link form keeps working. | `src/storage.js` (`readEmailLink`, `verifyEmailLink`), `src/Root.jsx` (`ConfirmLink`) | none yet (needs a real Supabase email) | Built, **not verified** |
| ERR-01 | Real "not found" answers | Must | An unknown page address answers 404 with a not-found page; an unknown `/api` address answers 404 as JSON; a malformed request body answers 400 as JSON. | `server/index.js`, `public/404.html`, `api/notfound.js`, `vercel.json` | `e2e/security.spec.js` ERR-01, SEC-02 | Verified on the Express server. **Not verified on Vercel** |

## Phase 2: speed (done 2026-11-19; numbers in `docs/PERFORMANCE.md`, evidence in `docs/VERIFICATION.md`)

| ID | Requirement | Priority | Acceptance criteria | Status |
|---|---|---|---|---|
| PERF-01 | Load only what the screen needs | Must | The first page needs under 150 kB (compressed) of script (was 296 kB). The Word reader, HTML cleaner, extraction code, Ask the Brain, Lever Explorer, Users, Gap Log and document window are downloaded when used. A failed download shows a message and a Try again button. | **Verified** (126 kB) |
| PERF-02 | Split `src/App.jsx` | Must | One file per screen or concern; no file other than the Knowledge Base screen over about 1,000 lines; every existing test passes. | **Verified** (26 modules; the Knowledge Base screen is still 1,647 lines: see "Not done" in `docs/PERFORMANCE.md`) |
| PERF-03 | Less lag while typing | Should | Typing in the Knowledge Base search with 300 documents: slowest keystroke under 400 ms on the slow-phone setup (was 1,272 ms). | **Verified** (152 ms) |
| PERF-04 | A budget, checked | Should | `npm run budget` and a test fail when the first page or a screen grows past its limit, or when an on-demand file is folded back in. | **Verified** (4 of 4 mutations caught) |
| PERF-05 | Loading placeholders | Should | While a screen, a document or the example questions load, grey placeholder shapes are shown (accessible, no animation). | **Verified** for the Knowledge Base, the document window, the Gap Log, Users and Ask the Brain suggestions. The Lever Explorer shows the generic page placeholder only while its code downloads |

## Phase 3: visuals (done 2026-11-19; evidence in `docs/VERIFICATION.md`)

| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| UI-01 | A design system | Must | Colour, type, spacing, radius, shadow and motion tokens; components use tokens, not raw values. YYC maroon and gold stay the brand. |
| UI-02 | Light and dark themes | Must | Follows the system setting; both pass the automated accessibility scan. |
| UI-03 | Every screen restyled, behaviour unchanged | Must | Sign-in, Knowledge Base, Add material, bulk list, review, edit, Ask the Brain, Lever Explorer, Gap Log, Users, profile, all pop-ups, the 404 page. |
| UI-04 | Works on every screen size | Must | Checked at 320, 375, 768, 1024, 1440 and 1920 px: no sideways scrolling, nothing clipped, touch targets of 44 px. |
| UI-05 | Accessible | Must | WCAG 2.2 AA: keyboard use, visible focus, labels, contrast, reduced motion. |
| UI-06 | Clear states | Should | Empty, loading, error and success states for each screen, with feedback on every action. |

## Phase 4: easier to use (built 2026-11-26; evidence in `docs/VERIFICATION.md`)

| ID | Requirement | Priority | Acceptance criteria | Status |
|---|---|---|---|---|
| UX-01 | Copy what you find | Should | A strategy (Explorer, library list, document window), a whole Ask the Brain answer with its sources, and a document link can each be copied with one button. The copied text reads well in an email (plain text, impact, lever, source, link). If the browser refuses, the older copy method is tried, then a window shows the text selected for Ctrl+C. | Built |
| UX-02 | A visible Search button | Should | The jump-anywhere search (Ctrl+K) opens from a button on every screen size: in the left panel on desktop (with its shortcut), in the top bar on phones (44 px). | Built |
| UX-03 | Real links and a working Back button | Should | The tab, the open document (and section) and the filters are in the address after #. Back and Forward move between tabs and documents; typing adds no Back steps; a refresh keeps the place; a link opens the same view. Unknown, over-long or hostile addresses fall back to the library; a missing document says so; a tab the person may not use opens the library. | Built |
| UX-04 | Recently deleted | Should | Admins can list deleted materials and strategies and restore them (a material comes back with the strategies deleted with it, not those deleted earlier on their own; a strategy needs its material). Deleting asks first and says where to restore from. Loading and restoring failures show a message, and the list can be reloaded. Viewers do not see it. | Built |
| UX-05 | Smarter library filters | Should | A sort (oldest first, the existing order, newest first, A to Z, most strategies); a result count; a removable tag for each active filter; one "Clear all" that keeps the sort. The filters and sort are in the address. | Built |
| UX-06 | Danger is not the brand colour | Should | Errors and destructive actions use their own colour (a warmer vermilion) and look (a light card with an icon for errors, a dedicated danger button that never turns brand crimson). | Built |
| ERR-02 | A friendlier "not found" page | Should | The not-found page keeps its 404 status and shows a bookshelf where the 0 has slipped (it can be nudged; every fourth press it falls over). A quiet line, "Walking you back to the first page in N seconds…" (no progress bar), counts down and goes back after 3 seconds; "Stay here" or Escape stops it; ?stay switches it off; without JavaScript a meta refresh does the same; Back is not trapped. | Built |
| AUD-01 | Activity is a real table | Should | The Users screen has People, Requests and Activity tabs. Activity is a bordered table (sticky header, zebra rows, coloured action badges) with search, click-to-sort headers, an action filter, a date filter (last 7, 30, 90 days, everything kept, or typed dates), rows per page and paging. On a phone each row is a card. |
| AUD-02 | Every admin change leaves an entry | Should | The trail records account changes and every change to the library: materials added, edited, imported, deleted and restored; strategies edited, deleted (on a card or on the edit screen) and restored; lever settings; category moves; clearing the gap log. Each entry names the admin, the action, the details and the time. A failed action leaves no entry. |
| AUD-03 | Create account is a pop-up | Should | A "Create account" button in the Users header opens a pop-up (email, optional name, role, and how they get in when email invites are on). Errors are toasts and the pop-up stays open. The name is stored on the account so the Activity table can show it. |
| AUD-04 | The trail is kept for a year | Should | Entries older than AUDIT_RETENTION_DAYS (default 365; 0 keeps everything) are removed automatically when an admin opens Activity, at most once an hour. |
| WEB-01 | A "Search online" switch | Should | A labelled switch above the question box (off by default, remembered per person, keyboard operable). It is disabled, with the reason shown, in the browser-only mode and when the server has no online search (WEB_SEARCH=on and a Gemini key). With the switch off nothing online is ever asked. |
| WEB-02 | Online research next to the library answer | Should | With the switch on, the library answer comes first and unchanged, then an "Online research" box: who the company was researched as (with a "Wrong company?" button that researches a typed company again), a company snapshot, solutions that suit that company (not repeating the library), questions to ask in the meeting, and the online sources listed separately from the library references. The box is always marked "From the web, not verified by YYC". |
| WEB-03 | Online sources cannot be invented | Must | The links come from Google's grounding data and the [W1] tags are inserted by the server at the supported place; the AI writes neither. An answer Gemini gave without searching is retried with a reminder and, if it stays that way, never shown as researched. |
| WEB-04 | Little leaves the server, and it is on the trail | Must | Only the company name, country, industry and issue (cleaned of emails, phone numbers and links, and the company name must appear in what the person wrote) go to the search service: never the message, names of people or figures. Each online research is written to the Activity table (who, the company, the issue). A per-person hourly limit applies (WEB_ASK_PER_HOUR). |
| WEB-05 | A problem never breaks the answer | Must | Temporary problems are retried, a retired or out-of-quota model moves to the next one, and if online research cannot run the library answer still arrives with a plain note. |
| WEB-06 | "Generated by AI" line | Must | A small italic line under every AI answer that holds generated content (not greetings, errors or "nothing found" replies): "The answer is generated by AI, must double check again before using it with a client or making any decision." It is included when the answer is copied. |
| WEB-07 | A calm answer footer | Should | Under an answer there is one toolbar on one row: Copy answer, two small rating icons (Helpful, Not helpful; pressed state shown) and a Sources button with the counts. The Sources panel holds the library references, the online sources and "Why this answer"; the "generated by AI" line is the last line. A greeting has no toolbar. On a phone the Sources button shows only the total so the four fit on one row, and every button is at least 44 px. |

## Phase 5: pop-ups and the AI model (built 2026-12-21; evidence in the tests e2e/modals.spec.js, e2e/models.spec.js and test/models.test.mjs)

### Pop-ups: page stays still, big pop-ups keep one height

| ID | Requirement | Priority | Acceptance criteria | Status |
|---|---|---|---|---|
| MOD-01 | The page behind a pop-up does not scroll | Must | With a pop-up open, mouse wheel, touch and keyboard scrolling move only the pop-up's content; the page is where it was after closing. | Built |
| MOD-02 | Scrolling past the end does not move the page | Must | Reaching the end of a pop-up's content leaves the page position unchanged. | Built |
| MOD-03 | Locking the page does not shift it sideways | Must | The page does not jump when a pop-up opens or closes on a desktop browser with a visible scrollbar. | Built |
| MOD-04 | Stacked pop-ups unlock the page only when the last one closes | Must | A confirmation opened over a pop-up closes without unlocking the page. | Built |
| MOD-05 | Large pop-ups have one fixed height | Must | The material reading pop-up, the Knowledge Base review and edit pop-ups, the lever record edit pop-up, the Lever Manager and the Lever Explorer pop-up keep the same top and bottom edges when a tab, content or loading state changes. | Built |
| MOD-06 | Header and action buttons stay in place | Must | In a large pop-up only the middle scrolls: the title, close button and Save stay visible (the Lever Manager's Save no longer scrolls away). | Built |
| MOD-07 | Small pop-ups stay content-sized | Should | Confirm, rename, password and copy pop-ups are as tall as their content. | Built |
| MOD-08 | Large pop-ups are a full-screen sheet on a phone | Must | Checked at 320, 375 and 768 px: no sideways scroll, nothing cut off, 44 px touch targets. | Built |
| MOD-09 | Keyboard and accessibility unchanged | Must | Escape and the close button close it, focus stays inside, and the accessibility scan passes in both themes. | Built |

### The AI model for Ask the Brain

| ID | Requirement | Priority | Acceptance criteria | Status |
|---|---|---|---|---|
| MDL-01 | Admin-only control in Ask the Brain | Must | A control at the top right beside Clear chat. Viewers and editors never see it, and the server refuses their attempts to read or change the setting. | Built |
| MDL-02 | Label and panel | Must | The control shows the current model name and opens a panel with the primary model, the fallback model, Test and Save. It works by keyboard and closes with Escape. | Built |
| MDL-03 | Says it applies to everyone | Must | The panel states the choice applies to all users, and Save asks for one confirmation first. | Built |
| MDL-04 | Models come from a fixed list in code | Must | The list is gpt-oss-120b (Groq), Qwen 3.8 27B (Groq, qwen/qwen3.8-27b) and Gemini 3.5 Flash-Lite. A model outside the list is refused. | Built |
| MDL-05 | Each listed model is checked against the real account | Must | The Qwen name was checked against the models the Groq account offers (qwen/qwen3.8-27b; the older Qwen3 32B is no longer offered) and passes the test. Gemini 3.5 Flash-Lite needs GEMINI_API_KEY on the server: its first live test is the Test button on the deployed site. | Built |
| MDL-06 | Primary and fallback differ | Should | Save is disabled, with a message, when they match. The fallback may be set to None. | Built |
| MDL-07 | A model is saved only after its test passes | Must | The test sends a small sample question and shows pass or fail, the time taken and a plain-language problem. | Built |
| MDL-08 | Stored in the database, server access only | Must | The browser never receives provider keys; a signed-out request gets 401. | Built |
| MDL-09 | Read at the start of each message | Must | No restart or long cache. A message uses the one chosen model for both AI calls (understand and write). | Built |
| MDL-10 | A message in progress is not changed | Must | Saving a new model while an answer is streaming leaves that answer on the old model; the next message uses the new one. | Built |
| MDL-11 | Got more, Regenerate and Edit use the current model | Must | Each is a new message and uses the model saved at that moment. | Built |
| MDL-12 | Fallback for one message only | Must | If the primary model is rate-limited or fails, the fallback answers that message; the saved setting does not change and the next message tries the primary again. | Built |
| MDL-13 | The model used is on record | Must | Each answer's trace and the ask log record the model that wrote it and whether the fallback was used. | Built |
| MDL-14 | Every listed model works with the pipeline | Must | Valid JSON replies, source tags, streamed draft, the figure check and the "nothing found" refusal behave the same; one set of test questions passes on each model. | Built |
| MDL-15 | Rate limits are per provider and model | Must | The Groq per-minute budget is not applied to Gemini. | Built |
| MDL-16 | No "model changed" note in the chat | Must | Changing the model adds nothing to the conversation. | Built |
| MDL-17 | Scope is Ask the Brain only | Must | Question analysis and answer writing. Material extraction stays on gpt-oss-120b; embeddings and online search are unchanged. | Built |
| MDL-18 | Library passages may go to Gemini | Must | Accepted by the owner. When Gemini is chosen, the panel notes that the passages are sent to it and that a paid key (no training on the data) should be used. | Built |
| MDL-19 | Works on a phone | Should | Checked at 320, 375 and 768 px: the label does not push Clear chat out of place or get clipped. | Built |
| MDL-20 | Safe defaults | Must | With no saved setting, or an unreadable one, the model is gpt-oss-120b with no fallback. | Built |
| MDL-21 | Changes are on the audit trail | Should | Each save writes who, when, the old and the new value, shown in Activity. | Built |
| MDL-22 | Accessible | Must | The label, panel and confirmation have names, work by keyboard and pass the accessibility scan in both themes. | Built |

## Assumptions (not blocking; correct me if wrong)

- English only; the Chinese text in the code stays switched off.
- Same stack: React, Vite, Express, Supabase, Vercel, plain JavaScript (no move to TypeScript in this work).
- No new features beyond those listed here. Ideas that came up are listed under "Proposed separately".
- Nothing is committed, pushed or changed in Vercel or Supabase by this work; the steps are listed for the owner.

## Proposed separately (not built)

- **A "public / internal" mark on each document**, so guests only see documents marked public. Today a guest can read every document in full, including internal playbooks. This is the main remaining risk of keeping guests on.
- A shared rate-limit store (Redis or a database counter) so limits hold across server instances.
- Two-step sign-in (MFA) for admins.
- Automatic deletion of old question logs and chats (retention).

## Known limits

- Rate limits are kept in each server instance's memory. On Vercel several instances can run at once and a new instance starts from zero, so the limits slow abuse down but are not exact global quotas.
- Sign-in attempts go from the browser straight to Supabase, so their limit is Supabase's own, not this app's.
- Documents saved before this change keep their original stored HTML. They are cleaned every time they are shown; they are cleaned in storage the next time they are saved.
- On a hosted site without Supabase sign-in the AI features are now switched off (the proxy answers 503). Before, such a site was open to anyone.
