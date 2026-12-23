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
| WEB-01 | A "WebSearch" switch | Should | A pill-shaped switch named "WebSearch" inside the question box (look and hover description: PICK-17; off by default, remembered per person, keyboard operable). It is disabled, with the reason shown, in the browser-only mode and when the server has no online search (WEB_SEARCH=on and a Gemini key). With the switch off nothing online is ever asked. The existing browser test that finds the switch by its old name "Search online" is updated to "WebSearch". |
| WEB-02 | Online research next to the library answer | Should | With the switch on, the library answer comes first and unchanged, then an "Online research" box: who the company was researched as (with a "Wrong company?" button that researches a typed company again), a company snapshot, solutions that suit that company (not repeating the library), questions to ask in the meeting, and the online sources listed separately from the library references. The box is always marked "From the web, not verified by YYC". |
| WEB-03 | Online sources cannot be invented | Must | The links come from Google's grounding data and the [W1] tags are inserted by the server at the supported place; the AI writes neither. An answer Gemini gave without searching is retried with a reminder and, if it stays that way, never shown as researched. |
| WEB-04 | Little leaves the server, and it is on the trail | Must | Only the company name, country, industry and issue (cleaned of emails, phone numbers and links, and the company name must appear in what the person wrote) go to the search service: never the message, names of people or figures. Each online research is written to the Activity table (who, the company, the issue). A per-person hourly limit applies (WEB_ASK_PER_HOUR). |
| WEB-05 | A problem never breaks the answer | Must | Temporary problems are retried, a retired or out-of-quota model moves to the next one, and if online research cannot run the library answer still arrives with a plain note. |
| WEB-06 | "Generated by AI" line | Must | A small italic line under every AI answer that holds generated content (not greetings, errors or "nothing found" replies): "The answer is generated by AI, must double check again before using it with a client or making any decision." It is included when the answer is copied. |
| WEB-07 | A calm answer footer | Should | Under an answer there is one toolbar on one row: Copy answer, two small rating icons (Helpful, Not helpful; pressed state shown) and a Sources button with the counts. The Sources panel holds the library references, the online sources and "Why this answer"; the "generated by AI" line is the last line. A greeting has no toolbar. On a phone the Sources button shows only the total so the four fit on one row, and every button is at least 44 px. The toolbar starts at the same left edge as the answer bubble and the lines under it, so on the narrowest phones (640 px and down) it may wrap to a second row. |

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

## Phase 6: users choose the AI model, admins manage the model list (planned; not built)

Decisions from the owner (2026-12-22): every signed-in user can choose; the admin marks one model "Recommended" and users who never choose get it; the choice is remembered per user; admins can add Groq and Gemini models only; the model control moves into the question box, left of Ask / Stop (replacing the admin-only chip beside Clear chat). The approved design is the preview page `ModelPicker-preview-v2.html` (kept outside the repo; the real build must match it). This builds on Phase 5 (MDL-xx), which stays true unless a line below says otherwise: the model is still read at the start of every message, a message being written keeps its model, and no "model changed" note is shown in the chat.

### Part A: the model picker for users (replaces the admin-only chip)

| ID | Requirement | Priority | Acceptance criteria | Status |
|---|---|---|---|---|
| PICK-01 | One model control for everyone, in the question box | Must | Every signed-in user sees the same model chip inside the question box, immediately left of Ask / Stop (on a phone: in the bottom row, see PICK-14). It replaces the admin-only chip beside Clear chat. The chip shows a small line icon and the name of the model in use, and a down arrow. | Built |
| PICK-02 | The list shows only models the admin enabled | Must | The picker lists every enabled model and nothing else. A disabled or not-ready model is never listed to a user. There is no separate "Recommended" row. | Built |
| PICK-03 | "Recommended" is a tag on one model | Must | The model the admin marks Recommended carries a small outlined "Recommended" tag after its name in the picker. A user who never chose gets that model and follows it when the admin moves the tag. Choosing the tagged model again returns the user to following the admin's pick. New users start there. | Built |
| PICK-04 | Each choice is only icon, name and one line | Should | Each row shows a plain line icon, the model name, and one short admin-edited description (for example "Steady, everyday answers", "Quick, shorter answers", "Thorough, thinks deeper"). No meters, prices or other tags. A model that sends library passages to Google shows a small globe with a "Sent to Google" tooltip. | Built |
| PICK-05 | The choice is remembered per user | Must | The choice is stored on the server for that user, so it is the same after a reload and on another device. | Built |
| PICK-06 | The choice applies from the next message | Must | Changing it never changes a message being written. The next message uses it. No note is added to the chat. | Built |
| PICK-07 | The server never trusts the browser | Must | Every message is checked on the server: the chosen model must exist, be enabled and be ready. Otherwise "Recommended" is used and the answer still comes. A hand-made request naming a disabled model is not obeyed. | Built |
| PICK-08 | A remembered model that gets disabled | Must | The user's next message uses the Recommended model with no error, and the picker and chip show it. | Built |
| PICK-09 | One enabled model means nothing to choose | Should | If only one model is enabled, non-admin users see no picker (the answer note still names the model). Admins still see the control, to manage models. | Built |
| PICK-10 | The answer names the model that wrote it | Must | "How this answer was made" says which model wrote the answer and whether the fallback was used (as in Phase 5), for the user's choice as well as the default. | Built |
| PICK-11 | Fallback still protects the answer | Must | If the chosen model cannot answer (rate limit or error), the admin's fallback answers that one message and the chosen model is tried again on the next. | Built |
| PICK-12 | Works by keyboard and on a phone | Must | Opens and closes with the keyboard (arrow keys move between models, Escape closes and returns focus to the chip), 44 px touch targets, fits 320, 375 and 768 px, passes the accessibility scan in both themes. | Built |
| PICK-13 | Click or tap outside closes the picker | Must | With the picker open, a click or tap anywhere outside it closes it with no change to the choice. Clicking the chip again, the close button and Escape also close it. On a phone the dimmed area behind the bottom sheet closes it. Opening it never changes the page scroll position. | Built |
| PICK-14 | Composer layout | Must | Desktop: one row inside one rounded box: WebSearch, a thin vertical divider, the question input, the model chip, then Ask / Stop. Phone: exactly two rows inside the box, with a thin horizontal divider between them. Row 1 is the question input at full width. Row 2 has WebSearch on the left, and the model chip and an arrow-shaped Ask (square Stop) button (the Stop button still floats on phones, as before) on the right. Below about 320 px the chip shows only its icon. Nothing wraps to a third row or overflows at 320, 375, 390 and 430 px. | Built |
| PICK-15 | Simple look: plain line icons, one accent | Should | Model, WebSearch and chip icons are plain line icons drawn in the text colour. There are no coloured tiles or gradients. In the picker the selected model has a dark border, a pale background and a dark tick. Ask is one flat colour. The font is Inter, as in the rest of the app. | Built |
| PICK-16 | Buttons keep their width when toggled | Must | The WebSearch pill and the model chip keep exactly the same width when switched on or off and when opened. The on state is shown only by a darker border and text, a pale background, and the small switch inside the pill sliding to the right. The text weight does not change. | Built |
| PICK-17 | WebSearch is an icon pill with a hover description | Should | The switch (replaces "Search online", see WEB-01) is a pill with a globe-and-magnifier icon, the name "WebSearch" and a small switch. The description ("Also researches the company and suitable solutions on the web. Takes longer; the search words are sent to Google.") shows in a tooltip on hover and on keyboard focus, and Escape hides it. On a phone, while WebSearch is on, a one-line note above the box says "Also researching the company online (sent to Google)." When the server has no online search the pill is disabled and the tooltip says why. | Built |

### Part B: managing the model list (admins, inside the same control)

| ID | Requirement | Priority | Acceptance criteria | Status |
|---|---|---|---|---|
| CAT-01 | Admins get a "Manage models…" link in the picker | Must | Only admins see it, at the bottom of the picker. It opens a large pop-up (fixed height, Phase 5 rules) over Ask the Brain, so there is no new tab. Editors and viewers never see it, and the server refuses their requests. | Built |
| CAT-02 | The list of models is stored in the database | Must | The list is kept in the existing app_settings table (key ai_catalog; no new table) and holds every model: provider, model ID, label, one-line description, prices, enabled, recommended, fallback (list order is fixed). It is seeded with GPT-OSS 120B, Qwen 3.8 27B and Gemini 3.5 Flash-Lite, and the Phase 5 saved choice becomes the first recommended and fallback. | Built |
| CAT-03 | Enable and disable a model | Must | Each model has a switch. Disabling takes effect from the next message for everyone. Saving asks for a confirmation that says who is affected. | Built |
| CAT-04 | Exactly one Recommended and at most one fallback | Must | The admin marks one model Recommended (a column in the manage table) and an optional fallback, which must be different models. The Recommended and the fallback cannot be disabled or removed until another is chosen. At least one model is always enabled. | Built |
| CAT-05 | Add a model on a supported provider | Must | A form takes provider (Groq or Gemini only), model ID, label, one-line description and prices per 1M tokens. The model ID is checked for format and duplicates. The new model is added switched off. | Built |
| CAT-06 | A new model must pass the Test before it can be enabled | Must | Test makes one real call with the same request shape the pipeline uses (JSON reply and reasoning setting where the model supports it). A failure shows the reason in plain words and the model stays off. Saving re-runs the test on the server. | Built |
| CAT-07 | No keys in the website | Must | API keys stay in the server environment (.env and Vercel). The form has no key field. A model whose provider key is missing is shown as "not set up" and cannot be enabled. A provider other than Groq and Gemini cannot be added from the website. | Built |
| CAT-08 | Edit, and remove only when safe | Should | Label, description, and prices can be edited (the order is fixed). A model that appears in past answers is disabled, not deleted, so history keeps its name. | Built |
| CAT-09 | The admin sees cost information | Should | Each model shows its prices and an estimate per 1,000 questions from the recent token average, so enabling an expensive model is a visible choice. (The prices per 1M tokens are shown; the per-1,000-questions estimate is not built yet.) | Planned |
| CAT-10 | Every change is on the audit trail | Must | Add, edit, enable, disable, default and fallback changes record who, when, and the old and new value on the Activity screen. | Built |
| CAT-11 | Moving from Phase 5 loses nothing | Must | Before the catalog exists the app keeps working on the Phase 5 setting or the safe default. After it, no saved choice or past answer breaks. | Built |
| CAT-12 | The privacy note is visible | Must | A model that sends library passages outside the company's own provider (Gemini) says so in the picker and in the admin list. | Built |

### Part C: safety limits, build rules

| ID | Requirement | Priority | Acceptance criteria | Status |
|---|---|---|---|---|
| LIM-01 | The server is the only authority | Must | Model choice, enable state and default are decided on the server. Nothing the browser sends can use a disabled model or reach an admin operation. | Built |
| LIM-02 | Rate limits are visible | Should | When a model hit its provider limit recently, the admin list shows it, and the answer note shows when the fallback was used. (Not built yet.) | Planned |
| LIM-03 | Unit tests | Must | The catalog rules (one default, fallback differs, at least one enabled, disabled model refused, remembered model disabled), the per-message model, and the admin-only operations are covered. | Built |
| LIM-04 | Browser tests | Must | Picker for each role, the Recommended tag and following it, click-outside close, remember across reload, WebSearch toggle width unchanged and tooltip, the two-row phone layout, admin add/enable/disable/recommended/fallback, failed Test, the phone sizes and both themes. | Built |
| LIM-05 | Speed and size budget kept | Must | The first-load size budget still passes (the manage pop-up loads only when an admin opens it). | Built |
| LIM-06 | Documented | Should | The README explains the picker, the admin list and the one-time database step. | Built |

Open points to confirm before building: (1) whether a user with the picker can also change the fallback (proposed: no, only admins); (2) whether the remembered choice should reset when the admin moves the Recommended tag (proposed: no, only users who never chose follow it).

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
