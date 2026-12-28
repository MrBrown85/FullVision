# How FullVision looks and behaves

Colours, type sizes, radii, spacing, shadows and motion are CSS variables in `shared/tokens.css`; use them, not new values. The student page and its preview are always light (`.fv-light`). Label wording: CLAUDE.md rule 9.

## Who it is for

A classroom teacher, not a software user, who works in spare minutes and reads no instructions. It must be easier than Schoology and Teams, which are free and approved. Start every screen from who uses it and the one thing they came to do.

## The look

- **One strong control per decision.** Everything else is quiet, or behind one obvious tap (a row's chevron, ⋯ for rare actions).
- **A gear opens settings; ⋯ holds more actions on that screen or row** (Colin, Dec 19 2026). Never one for the other.
- **No grey helper text.** No captions, explainer lines, counts or meta text, however true. A name on a control is fine; a sentence explaining it is not. Exceptions (Late, IEP, a page count) appear only when they apply.
- **FullVision's own shapes**, measured from the running app, never invented:
  - page `--bg`; white cards (`--surface`, `--radius-xl`) that stand off the page;
  - segmented controls: a `rgba(0,0,0,.08)` track, radius 8–10, a filled thumb;
  - fields: radius `--radius`, grey fill, no border;
  - buttons: radius 10–14; secondary ones blue-tinted; a filled primary uses `--active-fill`, never `--active` (links, focus rings, switches);
  - toolbar controls 32 px high, chips 24 px (`e2e/toolbar-consistency.spec.js`);
  - no thin outlined capsules or clouds of chips: use short labelled checklists.
- **One typeface: Inter** (`--font-base`; `--font-mono` for codes); no stylesheet names its own sans stack. Print keeps Helvetica Neue / Arial. A fit still holds in the wide font (`docs/testing.md`), which shows while Inter loads.
- **Build cards from the tokens** (`--bg`, `--divider-*`, `--shadow-sm`), never a hard-coded grey or shadow, so standard-resolution screens get firmer edges.
- **Spacing comes from one scale.** Every padding, margin and gap is a `--space-N` step (N × 4 px), chosen by what it separates. Hairlines and print sheets are outside it. Screens move onto it one per pull request, checked at 1366, 1536 at 125% and 1728, and in the wide font (`tests/spacing-scale.test.js`).
- **Printed pages are black and white, always.** Tell things apart by weight, shade, shape or a count, never by hue.
- **Fixed sizes.** A control's width never follows its text.
- **Rows, not stray boxes.** A lone checkbox becomes a row: label left, switch right. A state never looks like a button.
- **Never cover the next step.** A toast or Undo bar never covers what the teacher does next.
- **Lead with the data.** Things to read before writing go above the box; things to click go below it. A label column beside a text column reads as a form.
- **Tight before restructured.** When a screen takes too much room, tighten it first. Count clicks to the most common action before adding a menu.
- **One name per thing**; never two lists with the same name.
- **Explainable in three sentences.** A control a teacher has to ask about has failed. Never make the teacher choose where something is stored; no codes as markers.

## The phone and lists of students

- The phone is for a job in the moment (grade, observe, post); breakdowns by competency stay on the desktop.
- Lists of students stay alphabetical. Nothing that people find by its position moves.
- The Dashboard is never projected, so students' names on it are fine.
- Never compare a designation group (ELL, IEP, any BC designation) with the class in a statistic. A designation appears only as a tag beside a name.

## Pleasant surprises

Parts of a page talk to each other: point to preview, click to filter, a named link to leave. A list of students comes with an action ("Record an Observation for These 5"). The form fits the question: names for who, a table for counts, a sparkline for change.

## Words

- Teachers "assess", not "mark". A curricular competency is a "competency", not a "skill".
- **What students read is formal and alike, in the iPhone app and on the web page** (`ios/StudentApp/`, `s/`: change both; Colin, Dec 21 2026). A button is a verb and a noun, in Title Case. No "my", "your", "it", "a" or "the", no contractions, no questions. One verb for one act: View (never See or Look), Hand In (an assignment or a recording), Submit (quiz answers, reflections, questions), Withdraw, Replace, Delete, Choose, Create, Continue, Retake (a quiz), Try Again (after an error only), Cancel. An error title is the thing and what did not happen: "Quiz Not Loaded", "Page 2 Not Handed In". Its messages are plain formal sentences: no contractions or chat, what happened, then what to do ("FullVision could not be reached. Check the internet connection and try again."). A student's own words, such as sentence starters, stay in their voice.
- Headings say what the part is; sentences say what the app does. No slogans, chatty copy or lines naming the reader's job.
- Grades are year to date; nothing resets at a report. Say "so far this year" and "since the last report", never "this term".

## Motion

Fast and continuous, 150–250 ms. An item that changes place glides there (FLIP, about 220 ms). No staggers, shuffles, spinners, fade-in at the new spot or flashing redraws. No bounce, overshoot or spring: only `--ease-out` or `--motion-ease`. A drag follows the pointer exactly and stays where it is let go (or at the nearest limit).

**Reduce Motion fades; it does not switch animation off** (`docs/decisions/2026-12-05-reduce-motion-fades.md` says what keeps running). Whatever slides, zooms, glides or springs becomes a fade of about 150 ms in place. Windows often reports Reduce Motion unasked, so the app must look right that way.

- **A keyframe** multiplies its distance, scale or offset by `--move` (`translateY(calc(12px * var(--move, 1)))`), which is 0 under Reduce Motion, and starts from `opacity: 0`.
- **A transition of `transform`, `margin`, `top` and the like** lasts `calc(200ms * var(--move, 1))`; `opacity` keeps its own. If nothing else would fade, add an opacity change under `prefers-reduced-motion: reduce`.
- **A script that glides** skips its transform under Reduce Motion and calls `MotionSafety.fade(el)`.
- Never wrap a colour, opacity or hover transition in `no-preference`, and never set `transition: none` or `animation: none` for Reduce Motion except on a size change or a spinner.

A new dialog grows from what opened it by joining `shared/open-glide.ts`'s list. The student page and the phone move like apps their users know (`docs/decisions/2026-12-04-student-page-motion.md`, `2026-12-06-phone-apps-one-family.md`). An entrance is an ordinary CSS animation, transition or `Element.animate`, so `shared/motion-safety.js` can finish it if the clock stalls.

## Building a designed screen

- **The built screen matches the approved artboard.** Before a slice merges, the reviewer compares both at 1680, 1440 and 1280 px wide and lists every difference; each is fixed or put to Colin.
- **Shape the code the house way** (`docs/screens.md`).
- **Build it as the screen.** Draw the new markup; delete the old markup, CSS and dead code in the same work; rewrite the tests for the new screen. No CSS layer over old markup, flag shims or patched old assertions. A build switch (`shared/build-flags.ts`) is for unfinished work; done means teachers see it after the next release.
- **Least code.** Read the real screen's code first and reuse its actions and data. No hidden old elements, copied markup or forced styles.
- **A screen fits the window it opens in.** Spare height goes to the tile with more to show; the rest goes behind a count ("+ 2 More") or a link, never a scrollbar or fade inside a tile on a first view. The Dashboard's Students bar is always below the fold. Check at 1366 × 640, 910 × 427, 1536 × 740 and 1920 × 950.
- **Keep what works.** A redesign keeps every function unless Colin removes it.
- **Ask first and offer Undo** whenever a teacher's action moves a grade: the question names the piece and what moves, Cancel sends nothing, Undo puts it back. Actions that move no grade don't ask.

## The two apps side by side

`scripts/look/boards.mjs` lays the new web app and the Mac app beside each other, page by page and part by part, with what
differs by number. It is to judge by, not a test: it passes and fails nothing. It can't see motion, or how a page feels.
Everything goes to `~/FullVision-notes/look-boards-2026-12-25/` (`FV_LOOK_OUT` names another folder): `index.html` is for
Colin, `builders.html` has every measurement, `values.html` the colours, sizes and movements that differ in the code.

```bash
node scripts/look/boards.mjs web --only new-assessment            # the web's pictures, in Demo Mode; no --only is all
FV_PICTURES=/tmp/mine m5-test GradebookPictures/takesTheGrader    # the Mac's: one test, or the whole suite
node scripts/look/boards.mjs board --only grader --mac claude/my-branch --from /tmp/mine   # their boards; starts no Swift
```

The states, and the Mac picture each is beside, are listed in `scripts/look/states.mjs`. A part's Mac picture has its web
picture's name: `segments--tabs.png`, `button-main--resting-hover.png`.
