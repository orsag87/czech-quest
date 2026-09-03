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
