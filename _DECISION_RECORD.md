# Decision Record — Czech_Quest

Adaptive Czech-learning PWA for Natasha (post-A2). Static single-page app, no backend, deployed via GitHub Pages.

---

### ADR-001: Standalone repo outside SANDBOX_1
**Date:** 2026-06-28 · **Status:** Accepted
**Decision:** House the project at `/Users/janorsag/Dropbox/Czech_Quest` as its own git repo / GitHub repo, not nested inside SANDBOX_1.
**Rationale:** SANDBOX_1 is already a git repo; nesting causes confusion and a messy Pages deploy. A dedicated repo maps cleanly to `orsag87/czech-quest` + Pages.
**Trade-offs:** The Claude_Preview server (rooted at SANDBOX_1) can't reach it directly — required a `SANDBOX_1/Czech_Quest` symlink for local preview only.

### ADR-002: All lessons live in `content.js` as the single QC surface
**Date:** 2026-06-28 · **Status:** Accepted
**Decision:** Separate content (`content.js`) from engine (`app.js`) and shell (`index.html`). Authors touch only `content.js`.
**Rationale:** Jan QCs/extends content; isolating it from logic makes review safe and lowers the risk of breaking the engine. Schema is self-documented at the top of the file.
**Trade-offs:** Slightly more files than a single-file app; mitigated by PWA deploy (portability is via the URL, not a file).

### ADR-003: Native-speaker review is a mandatory content gate
**Date:** 2026-06-28 · **Status:** Accepted
**Decision:** AI-generated Czech is DRAFT until Jan (native) reads it. "Ready to send to Natasha" requires his pass on new content.
**Rationale:** Structural validation can't catch naturalness/agreement errors; the audience is near-native and a single bad sentence costs trust.
**Trade-offs:** Content ships in QC'able waves, not all at once — slower but credible.

### ADR-004: Placement = self-contained vocab + clear-all-to-advance
**Date:** 2026-06-28 · **Status:** Accepted
**Decision:** The placement test uses level-graded "Co znamená X?" vocab questions (not story comprehension), and only promotes when ALL of a level's items are correct, stopping at the first miss.
**Rationale:** Placement has no story context, so comprehension Qs are invalid; and a one-correct threshold over-places guessers.
**Trade-offs:** A learner who fluffs one mid-level item is placed one level lower; acceptable because the adaptive engine bumps her up quickly. Placement currently tops out at C1 (C2 is reached via boss/auto-level).

### ADR-005: Accent-insensitive fill matching
**Date:** 2026-06-28 · **Status:** Accepted
**Decision:** Free-text fill answers match after stripping diacritics, but feedback shows the correctly-accented spelling.
**Rationale:** Don't penalize a correct answer when the keyboard lacks Czech diacritics; still teach the accented form.
**Trade-offs:** Accepts accent-free spellings as correct (slightly looser); judged worth it for a learner.

### ADR-006: Device TTS for v1 (no pre-generated audio)
**Date:** 2026-06-28 · **Status:** Accepted
**Decision:** Read-aloud uses the browser/device Czech voice (`cs-CZ`), with a setup note for installing the iOS Czech voice.
**Rationale:** Zero hosting, instant, good enough for v1. Pre-generated narrated audio is a v2 upgrade.
**Trade-offs:** Pronunciation quality depends on the device; no Czech voice → English fallback voice.

### ADR-007: PWA + network-first service worker for auto-updates
**Date:** 2026-06-28 · **Status:** Accepted
**Decision:** Ship as an installable PWA; `sw.js` is network-first with a cache fallback; bump `CACHE` on each release.
**Rationale:** Natasha "Add to Home Screen" once; Jan pushes fixes and her app updates with no reinstall; offline still works.
**Trade-offs:** Must remember to bump `CACHE` on each deploy or stale assets may serve offline. Progress is per-device (localStorage) — no cross-device sync.

### ADR-008: Streak counts any activity + banked freezes
**Date:** 2026-06-28 · **Status:** Accepted (supersedes the story-only streak logic)
**Decision:** `markActivity()` advances the daily streak on ANY completed activity (story, review, match, boss, practice), once per calendar day. A missed day auto-consumes a banked **freeze** (start with 2, earn 1 at each 7-day milestone, cap 3) instead of resetting; only resets when freezes can't cover the gap.
**Rationale:** User asked the app to push a daily habit. Any practice should keep the habit alive, and a single missed day shouldn't crush motivation (the #1 reason people quit streak apps).
**Trade-offs:** Streak no longer strictly means "she read a story." Freeze inventory adds a little state. A freeze covers only a 1-day gap per freeze (2 missed days needs 2 freezes) — verified in unit tests.

### ADR-009: Phone-first + manual backup code; no push reminders
**Date:** 2026-06-28 · **Status:** Accepted (reverses the briefly-built ADR-less reminder feature)
**Decision:** No backend. Cross-device / data-safety is handled by a manual **Backup/Restore code** (Settings → export/import a UTF-8-safe base64 of `S`). Daily **push reminders were built then removed** at user request; habit-nudging stays in-app (ADR-008) plus an external phone reminder the user sets.
**Rationale:** User chose "just her phone for now" and later "forget the reminders, as long as the app can save progress." Web push on iOS needs install-to-home-screen + permission + a scheduled sender + a subscription-capture step with no backend — high friction/fragility for a personal app. A backup code gives data safety + device migration with zero infra.
**Trade-offs:** No automatic cross-device sync (the code is a manual bridge). No branded daily notification (external phone reminder is the fallback). If we ever want real sync + push, both bundle into one small backend — revisit then.

---

## ADR-010 — Word review and phrase review are separate lanes
**2026-09-03 · owner-reported (Jan: "word overview has sentences in it, needs to be strictly word review")**

**Context.** Every `[cz|en]` gloss went into one SRS pool. 145 of 675 glosses have a
multi-word Czech side, so "Word review" and "Word match" were quizzing whole clauses.

**Decision.** Split on the **Czech** side only (`isPhrase` = contains whitespace). A
one-word Czech gloss with a multi-word English gloss stays a word. Words feed Word review
+ Word match; phrases get their own Phrase review card, same Leitner queue and engine.
Distractors are drawn from the same kind.

**Why the Czech side.** She is learning to recognise Czech. `nádraží` → "train station" is
a single vocabulary item; `podle mého názoru` is a set expression to be learned whole.

**Consequence.** Phrases keep getting reviewed — nothing is dropped — but the two are
never mixed in one round. New content adding a multi-word gloss routes itself.

---

## ADR-011 — Capitalisation is display-normalised in match/review, not in stories
**2026-09-03 · owner-reported (Jan: "the caps always match so it's like cheating")**

**Context.** 87 Czech glosses are capitalised because the word happened to start a
sentence in its story. 86 of those pair with a capitalised English gloss — a 99%
correlation. On a match board, capital-to-capital was a free answer.

**Options.** (a) Rewrite the glosses in `content.js`. (b) Lowercase everything on display.
(c) Normalise on display with a proper-noun guard.

**Decision: (c).** `showCz()` / `showEn()` lowercase the leading capital, sparing a
`PROPER` set (Vánoce, Ježíšek, Karlův most, …), the English pronoun "I", and acronyms.
Applied **only** to match tiles and review options.

**Why not (a).** 675 glosses is a large, error-prone edit, and the capitals are correct
*in the story*. **Why not (b).** "praha" is wrong and teaches the wrong spelling.

**Consequence.** Story text and the tappable glossary still show real capitals, so she
still learns correct orthography — the shape just stops being a matching clue.
`evalMatch()` compares displayed-to-displayed, so two glosses that normalise to the same
English accept either match. **Cost:** the `PROPER` set is hand-built from current content;
a new proper noun renders lowercased in match/review until it's added.

---

## ADR-012 — Weak-spot review draws from the Language Lab, and never dead-ends
**2026-09-03 · owner-reported (Jan: "you click to review, it explains, but there are no exercises — the biggest overhaul")**

**Context.** `skillPool(skill)` only read `STORIES[].quiz`. The Language Lab
(`LESSONS[].practice`, added later) was invisible to it. So `openLesson` showed an
explanation and then offered "Domů · Home" for **7 of 18 skills** — translation,
prepositions, aspect, future, comparatives, reflexives, relative — every one of which had
3–5 real exercises sitting unused in the Language Lab.

**Decision.**
1. `skillPool` unions story quizzes **and** every Language Lab practice bank.
2. `practiceSet(skill, n)` is the single builder and is contractually non-empty.
3. Top-up is **vocab-only**: `vocab-*` skills pad from `skillWords(skill)` (the words from
   the stories carrying that skill's questions, so Food vocabulary drills food words).
   Grammar skills run short rather than off-target.
4. Her own learned words are a last resort **only if the pool would otherwise be empty**.
5. `openLesson` renders the mini-lesson **plus the full Language Lab teaching card**.

**Rejected on first pass.** Padding every skill to 6. A preposition drill came out
containing "Co znamená táta?". A short on-target drill beats a padded off-target one.

**Consequence.** A 5-question drill where a level has only 5 tagged items is correct
behaviour, not a bug. Adding lessons to A1/A2/C1/C2 automatically deepens the review
section — no separate wiring.
