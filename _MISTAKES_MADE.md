# Mistakes Made — Czech_Quest

Lessons learned the hard way. Read before touching this code.

---

### 1. Placement test reused comprehension questions about unread stories
**Symptom:** First live test of the placement flow showed "V kolik hodin vstává?" ("At what time does she get up?") with no story present — unanswerable except by guessing.
**Root cause:** `buildPlacement` pulled random quiz questions from stories. Story quizzes assume the reader just read the story; in placement there is no story, so comprehension questions have no basis.
**Fix:** Placement now generates self-contained, level-graded vocabulary questions ("Co znamená X?") from the vocab index, with distractors from other glosses.
**Lesson:** Never use context-dependent (comprehension) questions in any quiz where the source text is not shown. A test item must be answerable from what the learner can actually see at that moment.

### 2. Placement test over-placed lucky guessers
**Symptom:** QC audit found that getting even ONE question right at a level placed the learner at that level. With 3-option questions and 2 items per B1/B2/C1, a pure guesser reached C1 ~55% of the time.
**Root cause:** `finishPlacement` set `best = highest level with score > 0`, ignoring how many questions that level had and whether lower levels were cleared.
**Fix:** Walk levels upward; a level only counts as cleared if ALL its questions are correct; stop at the first un-cleared level and place there. Verified across 5 scenarios (lucky-only-C1 → A1; all-correct → C1).
**Lesson:** Never derive a placement/level decision from "≥1 correct"; require clearing a level's full question set before promoting, so guessing cannot vault a learner upward.

### 3. Fill-in answers were accent-sensitive
**Symptom:** A correct answer typed without Czech diacritics (e.g. "vysetril" for "vyšetřil") was marked wrong. 18 of the fill answers contain diacritics.
**Root cause:** `norm()` lowercased and stripped punctuation but kept diacritics, so accent-free input never matched.
**Fix:** `norm()` now NFD-normalizes and strips combining marks (accent-insensitive). Feedback still DISPLAYS the correctly-accented answer so spelling is still taught. Guard-tested that distinct words don't collapse.
**Lesson:** For a learner-facing free-text checker on a diacritic-heavy language, match accent-insensitively but always show the correctly-accented form — never penalize a right answer for a missing accent the keyboard may not have.

### 4. AI-generated Czech had a number-agreement slip
**Symptom:** In `c1-media`, "Dezinformace se šíří … než **jejich** opravy, protože **pracuje** s emocemi" mixed plural (`jejich`) and singular (`pracuje`).
**Root cause:** AI-written B1–C2 Czech can carry subtle subject–verb / pronoun agreement errors that pass every structural/automated check.
**Fix:** Made it plural throughout (`pracují`). Flagged the whole wave for native review.
**Lesson:** Never treat AI-generated Czech as verified — structural validation (ids, answer indices, gloss brackets) cannot catch agreement/naturalness errors. Native-speaker review is a required gate before content ships.

### 5. Claimed a "streak-aware" push message with no backend to source the streak
**Symptom:** While proposing daily reminders, I told the user the push text would be personalized (e.g. "Keep your 5-day streak"). The streak lives only in the device's localStorage; the GitHub Actions cron sender has no way to read it, so it can only send a generic rotating message. I had to walk the claim back.
**Root cause:** Described a server-driven feature using client-only state, without tracing where the data actually lives at send time.
**Fix:** Corrected to a rotating static message; made the number-aware nudges in-app only. (Feature later removed entirely per ADR-009.)
**Lesson:** Never promise server-side personalization (live user state inside a push/email/notification) when the architecture has no backend that can read that state at send time. Trace the data path before describing the feature.

### 6. Built a second content system and never rewired the first one to see it
**Symptom (owner-reported, 2026-09-03):** Jan clicked a weak spot in the Review section
and got an explanation screen with no exercises. 7 of 18 skills were dead ends.
**Root cause:** The Language Lab (`LESSONS[].practice`) was added in a later session and
wired into the **Boss** (`startBoss` → `langBank`) — but `skillPool()`, which feeds the
weak-spot review, was left reading `STORIES[].quiz` only. The exercises existed; the
older consumer just never learned about the new source. Worse, the failure was silent:
`openLesson` gracefully degraded to a "Domů · Home" button, so it looked like a design
choice rather than a hole.
**Fix:** `skillPool` unions both sources; `practiceSet()` is contractually non-empty.
**Lesson:** When adding a second source of the same kind of data, enumerate **every**
existing consumer of the first source and rewire or consciously exempt each one. And
never let a missing-content path degrade silently into a plausible-looking UI — if a
screen can't do its job, that should be loud, not a polite button home.

### 7. Padded a targeted drill with off-target filler
**Symptom:** First pass at `practiceSet()` topped every skill up to 6 questions. The
"Prepositions & cases" drill opened with "Co znamená „táta"?" — a random vocab word in a
grammar drill. Caught in browser verification, not by reading the code.
**Root cause:** Optimised for a full-looking drill (a uniform count) over a correct one.
**Fix:** Top-up restricted to `vocab-*` skills; grammar skills run short (5) rather than
off-target. Last-resort filler only when the pool would otherwise be empty.
**Lesson:** A consistent-looking number is not a quality signal. For targeted practice,
fewer on-target items beats a padded set — and click the thing before believing it.

### 8. Put a write side effect inside a render function
**Symptom (caught in pre-push QC audit, 2026-09-03):** `renderHome()` grew `S.vocab` from
0 → 4 → 7 across successive paints. Merely looking at the home screen enrolled new
vocabulary.
**Root cause:** I wanted a "6 cvičení ready" count on the weak-spot rows and reached for
the function that *builds* the drill — which enrols words — instead of one that counts
them. A generator and a query got conflated.
**Fix:** `practiceSet()` made pure; enrollment moved to `startPractice()` + `save()`.
**Lesson:** A function called from a render path must be pure. If you need a count, the
counter must not be the builder. And the tell was there in the name — `practiceSet` *sets*
something up; that's not a thing to call while painting a screen.

### 9. Split one queue into two and duplicated the threshold instead of moving it
**Symptom:** The single SRS pool surfaced a review card at `due >= 4`. After splitting into
words and phrases I gave each lane its own `>= 4` gate — so 3 words + 3 phrases (6 due)
showed **no review card at all**. 6 such combinations between 4 and 12 due.
**Root cause:** Copied the threshold onto both halves rather than asking what the threshold
was *for*. It gated "is there enough to be worth reviewing" — a property of the total, not
of either lane.
**Lesson:** When splitting one thing into two, every constant attached to the original has
to be re-derived, not duplicated. Ask what the number was protecting; if it was protecting
a total, it stays on the total. This class of bug is invisible in normal testing because
seeded/large states sail past both gates — it only bites the low-count states real users
actually live in.
