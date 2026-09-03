# Architecture — Czech_Quest

A static, single-page PWA. No backend, no build step. State persists in `localStorage` (key `czQuestV2`, with one-time migration from v1 `czQuest`).

## Component map
```
index.html      Shell: HUD, view containers (home/reading/quiz/lesson/results/placement),
                settings sheet, Ježek mascot SVG (mood via [data-mood]), confetti <canvas>,
                all CSS, PWA <link>s, SW registration.
app.js          Engine. Sections:
                  - constants (LEVELS, LEVEL_COLOR, XP, LEITNER_DAYS, DAILY_GOAL_XP)
                  - state (DEFAULTS, load/save, v1->v2 migration)
                  - BADGES + award()
                  - VOCAB_INDEX / VOCAB_BY_LEVEL  (built once from all glosses)
                  - SRS: enrollWord / reviewWord / dueWords / vocabQuestion
                  - mascot() + confetti()
                  - HUD + home render (dynamic cards: SRS / boss / weak-spots)
                  - reading (glosses, TTS) | quiz engine (shared) | results
                  - skill lesson + practice | SRS session | boss | placement | settings
content.js      SKILLS map + STORIES array. THE content/QC surface. Schema doc at top.
manifest.json   PWA metadata. sw.js  Network-first SW (bump CACHE per release). icons/  app icons.
```

## Data model (localStorage `czQuestV2`)
`level, xp, streak, lastDate, stars{id:0-3}, recent{level:[acc...]}, miss{skill:n}, seen{skill:n}, vocab{cz:{en,box,due,reps,correct,wrong}}, bossPassed{level}, badges{id:ts}, placed, dayXp, dayKey`

## Learning systems (how leveling works)
- **Placement** (first open): self-contained vocab Qs; clear-all-to-advance; sets starting level. ADR-004.
- **Auto-level:** rolling avg of last 3 story rounds at current level; ≥0.85 → up, <0.45 → down.
- **Streak (habit):** `markActivity()` fires on ANY completed activity (story/review/match/boss/practice), once per day. A missed day auto-consumes a banked **freeze** (start 2, earn 1 per 7-day streak, cap 3) instead of resetting; only resets when freezes can't cover the gap. Home shows a "keep your streak" nudge + banked-freeze count; results shows a "streak saved" banner when a freeze fires.
- **Boss checkpoint:** unlocks after ≥3 stories cleared at a level; 8 mixed Qs; ≥80% certifies the level and unlocks the next (gives +100 XP + badge). No boss at the top level.
- **Weak-spot review (ADR-012):** `weakSkills()` (miss ≥2) → `openLesson(skill)` shows the `SKILLS[skill].lesson` blurb **plus the full Language Lab teaching card** for that skill, then always leads into a drill. `skillPool(skill)` unions story quizzes **and** every `LESSONS[].practice` bank; `practiceSet(skill, n)` guarantees non-empty (vocab-only top-up from `skillWords(skill)`; her own words only as a last resort). ≥70% on the drill clears `S.miss[skill]`. Previously `skillPool` read stories only, so 7 of 18 skills dead-ended on an explanation with no exercises.
- **SRS:** every glossed item → Leitner box (intervals `LEITNER_DAYS`); due items surface as auto-generated MC questions. Wrong → ~6h re-queue. **Two lanes** (ADR-010): `isPhrase(cz)` splits glosses on the Czech side into `word` (530) vs `phrase` (145). `dueWords()` feeds "Word review" + Word match; `duePhrases()` feeds the separate "Phrase review". Distractors are drawn from the same kind.
- **Display-case normalisation (ADR-011):** `showCz()` / `showEn()` strip sentence-initial capitals for DISPLAY in match/review only (story text + glossary untouched), guarded by a `PROPER` noun set and the English pronoun "I". Without it, 86 of 87 capitalised Czech glosses paired with a capitalised English gloss — capital-to-capital was a free match.
- **Per-word mastery:** box≥4 = mastered (shown in the vocab strip).
- **Language Lab (lessons + boss source):** `LESSONS` (content.js) = per-level grammar/language teaching cards, each with a `practice` array of questions (grammar/verb-forms, translation both ways, prepositions/usage, meaning). `lessonsAt(level)`/`langBank(level)` expose them. Home shows a "Lekce" section (opens `openGrammarLesson` → teaching card → `startGrammarPractice`, mode `grammar`, marks `S.lessonsDone[id]`). **Boss** (`startBoss`) now pulls mostly from `langBank(level)` + a couple story items, falling back to stories only where a level has no lessons yet. B1 seeded (5 lessons/25 Qs); other levels TODO. New skills: `translation`, `prepositions`.
- **Word match (recap):** always-available practice from the home `practiceBox`. Tap-to-match, 6 Czech ↔ 6 English per board, up to 3 boards of her most-recently-learned words (`recentVocab`, sorted by `added` ts, topped up from current-level story glosses). A clean match credits the SRS (`reviewWord` true); a messy one re-queues sooner. Awards XP and (via ADR-008) counts toward the daily streak. View id `match`.

## Known constraints (gate-relevant)
- Quiz items must be answerable from what's on screen (placement has no story → vocab only).
- Fill matching is accent-insensitive (`norm()` strips diacritics); answers array holds accepted forms; feedback shows `a[0]` accented.
- Content is AI-DRAFT until native review (ADR-003).
- TTS needs a device `cs-CZ` voice (ADR-006). Progress is per-device only (ADR-007).
- Deploy: bump `sw.js` CACHE, push, poll live URL with cache-bust. (Now at `czech-quest-v14`.)
- Levels: `A1 A2 B1 B2 C1 C2`. Story `diff` (1..n) orders within a level (array order irrelevant).

## Persistence & data safety
- Auto-save: all state in `localStorage` key `czQuestV2` on every `save()`. Per-device; survives refreshes + updates.
- **Backup/Restore** (Settings): `exportProgress()`/`importProgress()` — UTF-8-safe base64 of `S` (must use `b64encodeUTF8`/`b64decodeUTF8`, NOT plain btoa, because vocab keys contain Czech diacritics). Manual bridge between devices + safety net. No backend (ADR-009).
- Push reminders were built and then removed (ADR-009). If re-added: needs a backend/cron + VAPID + install-to-home-screen + a subscription-capture step.

## How to verify a change (there is no test framework)
No build step means no test runner. The working method, from 2026-09-03:

1. `preview_start` the `czech-quest` config in `SANDBOX_1/.claude/launch.json`
   (python http.server on 8077, absolute `--directory`).
2. **Seed state, don't click your way there.** In the console, rebuild a vocab map
   straight from `STORIES` glosses and assign `S.vocab` / `S.level` / `S.miss`, then call
   the function under test. Every engine function is a global.
3. **Assert in bulk, not by eyeball.** Loop 300 simulated boards / all 18 skills / every
   due-count split and count violations. "0 of 1800" is a result; a screenshot is not.
4. **Then click it for real** — `find` the button, `computer` click through one full
   round to results. Seeded state and real clicks catch different bugs (the padding bug
   only showed on a real click-through).
5. Sweep the systems you did NOT touch: boss, placement, streak+freezes, backup codec
   round-trip with diacritics, story-reading enrolment, Language Lab, fresh-user boot.
6. `read_console_messages onlyErrors` — must be empty.
7. Clear `localStorage` before you leave, and again after testing against the LIVE origin.

**The trap this catches:** all three regressions in the 2026-09-03 QC audit were in code
adjacent to the change, in low-count or first-render states that a comfortably-seeded
manual test sails straight past. Test the states a real user actually lives in — a nearly
empty vocab, 4 items due, the very first render.
