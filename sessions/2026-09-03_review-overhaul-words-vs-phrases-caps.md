# Session — 2026-09-03 · Review overhaul, word/phrase split, capitalisation leak

**Source:** Jan's update notes (3 items). Applied verbatim, narrow to what was reported.

---

## Note 1 — "Word overview has sentences in it. Needs to be strictly word review."

**Confirmed.** `VOCAB_INDEX` is built from every `[cz|en]` gloss in `content.js`, with no
distinction between a word and a phrase. Of 675 glosses, **145 have a multi-word Czech
side** ("podle mého názoru", "nechtěl bych se vrátit"). Those were landing in Word review
*and* Word match.

**Fix**
- `isPhrase(cz)` / `isWord(cz)` — split on whitespace in the **Czech** side. (A one-word
  Czech gloss with a multi-word English gloss — `nádraží` = "train station" — is still a
  word. 530 words / 145 phrases.)
- `VOCAB_INDEX[cz].kind` is now `"word"` or `"phrase"`.
- `dueAll()` is the raw queue; `dueWords()` and `duePhrases()` are the two lanes.
- Word review (`startSrs`) and Word match (`recentVocab`) are **words only**.
- **New phrase lane** (Jan: *"If we have a place to review phrases great"*):
  `startPhraseReview()` + a "🗣️ Fráze na opakování · Phrase review" home card, same
  Leitner queue, same engine. Phrases are taught as whole units.
- `vocabQuestion()` draws distractors from the **same kind**, so a one-word question is
  never sitting next to a five-word option that gives itself away.

## Note 2 — "Some of the words are capitalized so the caps always match — it's cheating."

**Confirmed, and it was worse than it looks.** 87 Czech glosses are capitalised, and **86
of those pair with a capitalised English gloss** — a 99% correlation. On a 6-tile match
board a capital on the left could be matched to the capital on the right without reading
either word.

Cause: the capital is an artifact of the word happening to start a sentence in its story
("Ráno vstávám…" → gloss `Ráno`), not real orthography.

**Fix** — display-only case normalisation, both sides:
- `showCz(cz)` / `showEn(cz, en)` lowercase the leading capital, with guards: genuine
  proper nouns (`PROPER` set — Vánoce, Ježíšek, Karlův most, Pražský hrad, …), the English
  pronoun "I"/"I'm"/"I'd"/"I've", and acronyms are left alone.
- Applied in **Word match tiles and Word review/Phrase review options only** — story text
  and the glossary are untouched, so she still reads real Czech with real capitals.
- `evalMatch()` now compares displayed-to-displayed so a board with two glosses that
  normalise to the same English accepts either.
- **Measured after the fix: 0 capital-pairs across 1800 simulated match tiles.**

## Note 3 — "Review section goes to a screen that explains but there are no exercises." (the big one)

**Confirmed, and this was the real bug.** `openLesson(skill)` showed
`SKILLS[skill].lesson` then offered practice only if `skillPool(skill)` was non-empty —
and `skillPool` **only looked at story quizzes**. It never looked at the Language Lab
(`LESSONS[].practice`), which is where the newer exercises live.

Result: **7 of 18 skills dead-ended** on an explanation with a "Domů · Home" button:
`translation`, `prepositions`, `aspect`, `future`, `comparatives`, `reflexives`,
`relative`. Every one of them had 3–5 real exercises sitting in the Language Lab, unused.

**Fix**
- `skillPool(skill)` now unions **story quizzes + every Language Lab practice bank**.
- `skillWords(skill)` — for `vocab-*` skills, the words from the stories that carry that
  skill's questions, so "Food vocabulary" drills food words rather than random ones.
- `practiceSet(skill, n)` builds the drill: tagged questions first; top up **only for
  `vocab-*` skills** from `skillWords`; last-resort her own learned words **only if the
  pool would otherwise be empty**. (First pass padded every skill — a preposition drill
  came out with an unrelated vocab question in it. Grammar drills are now 100% on-target.)
- `openLesson` shows the mini-lesson **plus the full Language Lab teaching card** for that
  skill (new `.fulllesson` block in `index.html`), then always leads into the drill.
- Home weak-spot rows now show how many exercises are ready and say the 70% clear rule out
  loud.

**Result: 0 dead ends. All 18 skills produce a drill (3–6 questions, on-target).**

---

## Verified in browser (localhost:8077, seeded state)

| Check | Result |
|---|---|
| Word review contains only single Czech words | ✅ 40/40 |
| Phrase review lane populated and separate | ✅ 20 phrases |
| Word match tiles: phrases | ✅ 0 |
| Word match: capital-on-both-sides pairs (1800 tiles) | ✅ 0 |
| Word review: capital leaks (60 options) | ✅ 0 |
| Skills with no exercises | ✅ 0 of 18 (was 7) |
| Grammar drills containing off-target questions | ✅ 0 |
| `relative` drill end-to-end → results → weak spot clears | ✅ |
| Match still scores correctly after display change | ✅ |
| Console errors | ✅ none |

Shipped as `czech-quest-v14`.

## Not done (flagged, out of scope of the notes)
- The **placement test** has its own vocab-question generator (`app.js`, in the placement
  section) that still mixes phrases in and doesn't normalise case. Jan's notes named word
  review and word match specifically, so it was left alone. Same one-line fix if wanted.
- The `PROPER` noun set is hand-built from the current 675 glosses. New content with a
  proper noun will render lowercased in match/review until it's added to the set.

---

# QC AUDIT (pre-push) — 3 self-inflicted bugs caught and fixed

Run before pushing to the live app. The audit hunted for **non-survivors**: not "do the
three fixes work" (they did) but "what did the three fixes break that I never looked at".
All three findings were regressions **I introduced this session**, none visible in my
original verification pass.

### Bug A — `renderHome()` silently grew her vocabulary (severity: high)
To show "6 cvičení ready" on each weak-spot row, `renderHome()` called `practiceSet()` —
which called `enrollWord()`. **A render function with a write side effect.**

Measured: vocab 0 → 4 after one `renderHome()`, → 7 after two. It grew on *every* paint of
the home screen. She'd accumulate phantom "learned" words just by navigating, inflating the
mastery strip and flooding word review — and because `renderHome` never calls `save()`, it
persisted only when some later action happened to save, so the corruption was
non-deterministic.

**Fix:** `practiceSet()` is now pure. Enrollment moved into `startPractice()`, where it's a
deliberate act on a drill the user actually started, followed by `save()`.

### Bug B — generated practice words were due immediately (severity: medium)
I enrolled at `box 0`, and `LEITNER_DAYS[0] === 0` → `due = Date.now()`. Measured
`dueInMs: -1`. Every generated word landed in the review queue instantly. Reading a story
uses `enrollWord(cz, 1)` — I'd diverged from the established path for no reason.
**Fix:** enrol at box 1, matching the reading path.

### Bug C — splitting one queue into two hid BOTH review cards (severity: high)
The old single pool showed a review card at `due >= 4`. I gave each new lane its own
`>= 4` gate — so **3 words + 3 phrases = 6 items due and no card at all.** Enumerated
every split from 4–12 due: **6 combinations where she'd get no review whatsoever**, a
straight regression on behaviour that worked before I touched it.

**Fix:** gate on the **combined** due count, then render each lane that has anything in it.
Restores the old semantics exactly. Re-tested every split 4–12: **0 gaps.**

### Also checked, no issue found
- **Proper-noun blind spot** — scanned every gloss for an English side starting with a real
  proper noun whose Czech side isn't in `PROPER` (would render "prague"): **0 found**. The
  hand-built set covers current content. (Still logged in `_PIPELINE_FIXES.md` — it's a
  content-growth hazard, not a present bug.)

### Full regression sweep after the fixes (all green)
| | |
|---|---|
| Word review words-only / phrase lane separate / match words-only | ✅ |
| Cap-pairs across 1800 match tiles · 75 review options | ✅ 0 · 0 |
| Dead-end skills · off-target grammar questions | ✅ 0 · 0 |
| `renderHome()` pure across 3 renders | ✅ vocab stays 0 |
| Generated words enrol at box 1, none immediately due | ✅ |
| No 4–12 due split hides both cards | ✅ 0 gaps |
| Boss: available, 8 valid questions | ✅ |
| Placement: 8 valid questions | ✅ |
| Streak: first activity, freeze consumed on 3-day gap | ✅ froze, 5→6, freezes 2→0 |
| Backup codec round-trip + diacritic keys survive | ✅ |
| Story reading still enrols phrases **and** words | ✅ |
| Language Lab B1/B2 intact, lesson opens | ✅ 5/5 |
| Story text + gloss popups keep real capitals | ✅ |
| Fresh-user boot → placement welcome | ✅ |
| Real click-through: weak spot → lesson → 5 on-target Qs → results → weak spot cleared | ✅ |
| Console errors | ✅ none |

**Note:** the prepositions drill now correctly reports **5** exercises, not 6 — that's the
padding fix, not a shortfall.
