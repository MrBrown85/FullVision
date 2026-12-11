# How FullVision looks and behaves

The design rules every screen follows, and how a designed screen is built. Colours, type sizes, radii, spacing, shadows and motion are CSS variables in `shared/tokens.css`, which the desktop app, the teacher's phone app and the student page all load first; use them rather than new values. The student page is always light: it and the teacher's preview of it carry `.fv-light`, which the dark and standard-resolution values pass by. Wording rules for labels are also CLAUDE.md rule 9.

## Who it is for

A classroom teacher who is not a software user. They know their rubric and the proficiency words, work in spare minutes, and will not read instructions. FullVision has to be easier than Schoology and Teams, which are free and already approved. Start every screen from who uses it and the one thing they came to do.

## The look

- **One strong control per decision.** Everything else is quiet, or behind one obvious tap: a chevron on the row, ⋯ for rare actions. When several controls on a row carry the same weight, the hierarchy is missing.
- **No grey helper text.** No captions, explainer lines, counts or meta text, even when they are true. A name on a control is fine; a sentence explaining it is not. Exceptions (Late, IEP, a page count) appear only when they exist.
- **FullVision's own shapes**, measured from the running app with `getComputedStyle`, never invented:
  - page `--bg` (#f5f5f7); white cards (`--surface`) with radius `--radius-xl` (20 px) that stand off the page;
  - segmented controls: a `rgba(0,0,0,.08)` track, radius 8–10, a filled thumb;
  - fields: radius `--radius` (12 px), grey fill, no border;
  - buttons: radius 10–14; secondary buttons blue-tinted; a filled primary uses `--active-fill` (#0066cc, 5.57:1 under white words), never `--active` (#007aff, 4.02:1), which is for links, focus rings and switches;
  - toolbar controls 32 px high and chips 24 px (`e2e/toolbar-consistency.spec.js` holds this);
  - no thin outlined capsules. A cloud of chips reads as early design: use short labelled checklists.
- **One typeface everywhere: Inter**, served from fullvision.ca (`shared/fonts.css`, `--font-base`), so a school Dell in Edge shows the same letters as a Mac (Colin, 2026-11-28). A stylesheet never names its own sans stack: use `var(--font-base)`, or `--font-mono` for codes. Print keeps Helvetica Neue / Arial (`@media print` in `teacher/styles.css`). A fit still has to hold in the wide stand-in font (`docs/testing.md`), because the system fonts show while Inter loads and for any letter Inter lacks.
- **Standard-resolution screens get firmer edges.** On a screen under 2x in light mode (a school Dell at 100, 125 or 150%), `teacher/styles.css` darkens the page a shade and firms the hairlines, small shadows and `--text-2`, so cards stand off a dim panel as they do on a Retina Mac (2026-11-29). Build cards from the tokens (`--bg`, `--divider-*`, `--shadow-sm`) so they get it; a hard-coded grey or shadow does not.
- **Spacing comes from one scale.** Every padding, margin and gap on a screen is a `--space-N` step from `teacher/styles.css` (N × 4 px: 4, 8, 12, 16, 20, 24, 32, 40, 48), so gaps match from page to page (Colin, 2026-11-29: "a professionally designed looking app"). Choose the step by what it separates, not by rounding: a fixed-width card can lose a line to wider padding. Hairlines of 1–2 px are outside the scale. Print sheets keep their values, because issued reports reprint with today's CSS. Screens move onto the scale one per pull request, each checked at 1366, 1536 at 125% and 1728, and in the wide font; `tests/spacing-scale.test.js` lists the stylesheets already on it.
- **Printed pages are black and white, always.** Reports, rubrics and handouts print in black and greys, never colour (Colin, 2026-11-27: "it can never be colour, ever"). Tell things apart by weight, shade, shape or a count, never by hue.
- **Fixed sizes.** Controls keep their size so rows line up; a control's width never follows its text.
- **Rows, not stray boxes.** A lone checkbox at the left of its own row reads as broken: make it a row with the label on the left and a switch on the right. A state must not look like a button.
- **Never cover the next step.** Anything that appears while a teacher works (a toast, an Undo bar) sits where it does not cover what they do next.
- **Lead with the data.** A label column beside a text column reads as a form. Things to read before writing go above the box, as text; things to click go below it, as chips.
- **Tight before restructured.** When a screen takes too much room, tighten sizes and spacing first and keep the structure. Count the clicks to the most common action before adding a menu.
- **One name per thing** across a page and the app; never two lists with the same name.
- **Explainable in three sentences.** If a teacher has to ask what a control means, it failed. Never make the teacher choose where something is stored; no codes as markers.

## The phone and lists of students

- The phone is a tool for a job in the moment (grade, observe, post), not for studying a student. Breakdowns by competency stay on the desktop.
- Lists of students stay in the order teachers expect (alphabetical). Nothing that people find by its position moves.
- The teacher's Dashboard is never projected, so students' names on it are fine.
- Never compare a designation group (ELL, IEP, any BC designation) with the class in any statistic. A designation may appear only as a tag beside a student's name.

## Pleasant surprises

Parts of a page that talk to each other and let teachers act on what they see: clicking a competency filters the page instead of leaving it; a list of students comes with an action ("Record an Observation for These 5"); pointing at a student lights them up elsewhere on the page. The rule: point to preview, click to filter, a named link to leave. Vary the form by the question it answers: names for who, a small table for counts, a sparkline for change over time. A surprise never moves something people find by position.

## Words

- Teachers "assess"; they don't "mark" (to a teacher "marks" means grades). Say "competency", not "skill", for a curricular competency.
- Headings say what the part is ("Record Observations on Your Phone"); sentences state what the app does. No slogans, no chatty copy, never a line that names the reader's job.
- Grades are year to date. A report is a date on which the year so far is reported; nothing resets at a report. Say "so far this year" and "since the last report", never "this term" (DECISIONS, Reporting periods).

## Motion

Fast and continuous, about 150–250 ms. An item that changes place glides from where it was to where it lands (FLIP, about 220 ms), so the eye can follow it. No long staggers, no multi-phase shuffles, no spinners, no fade-in at the new spot, and never a list redrawn so that it flashes. Honour Reduce Motion, as below.

**Reduce Motion fades; it does not switch animation off** (`docs/decisions/2026-12-05-reduce-motion-fades.md`; WCAG 2.3.3 is about motion, not animation). With Reduce Motion on, nothing slides, zooms, glides, parallaxes or springs: each of those becomes an opacity fade of about 150 ms (`--motion-fast`, `--motion-ease`) in the same place. Opacity, colour, background, border, shadow and hover transitions run at their normal durations. A spinner or progress that shows state keeps a form that does not move (the loading bar, the transcript's ring), and a control's own small change (a switch's knob, a chevron's turn, a bar filling) is not motion in this sense and keeps running. A change of size (a fold, a zoom, a pane being dragged wider) just changes. With Reduce Motion off, nothing here changes at all. Windows turns "Animation effects" off by policy and over Remote Desktop, so a browser often reports Reduce Motion for a teacher who never asked for it; the app has to look right that way too.

How to build one that follows the rule:

- **A keyframe** multiplies its distance, scale or offset by `--move` (`translateY(calc(12px * var(--move, 1)))`, `scale(calc(1 - 0.04 * var(--move, 1)))`). `--move` is 1, and 0 under Reduce Motion (`teacher/styles.css`, `s/student.css`), so what is left of the animation is its opacity. Start such a keyframe from `opacity: 0`.
- **A transition of `transform`, `margin`, `top` and the like** takes its duration as `calc(200ms * var(--move, 1))` and keeps `opacity` at its own: the part lands at once and the fade runs. Where the thing would otherwise only move, add the opacity change in a `@media (prefers-reduced-motion: reduce)` rule (a panel, a phone screen or sheet, a card stack).
- **A script that glides** (FLIP) skips its transform under Reduce Motion and calls `MotionSafety.fade(el)` (`shared/motion-safety.js`) on what moved, so it fades up in its new place.
- Never wrap a colour, opacity or hover transition in `no-preference`, and never write a rule that sets `transition: none` or `animation: none` for Reduce Motion unless the thing is a size change or a spinner.
- `shared/motion-safety.js` watches the fades like any other animation, so a stalled clock cannot hold a screen at opacity 0.

The grader grows out of what was pressed to open it (`shared/open-glide.js`): a plain card with the dialog's colour, corners and shadow grows from the cell, row or button to the dialog in 220 ms, while the dialog is already drawn in its place, out of sight and taking clicks, so nothing waits on the glide. Another dialog joins by adding its overlay to that file's list.

The student page moves like an app its students already know (`docs/decisions/2026-12-04-student-page-motion.md`): a tab slides the page and a swipe moves between tabs on a phone, a screen opened from a card slides in from the right and Back slides it out, a sheet rises, a button dips when pressed. The screen leaving is a copy (`s/motion.js`) and the new one is real from the first frame. The tab bar along the bottom never slides; its lit tab changes colour, and a tab dips when pressed. With Reduce Motion the screen leaving fades out and the one coming fades in (150 ms), a sheet fades in, and a swipe does not move the page. The teacher's phone moves the same way on a tap (`teacher-mobile/tab-slide.js`, `docs/decisions/2026-12-06-phone-apps-one-family.md`), with no swipe between tabs: there a sideways swipe means the next student.

Decoration never hides a working screen. If the page's animation clock stalls (an embedded browser view has done it), an entrance that starts at opacity 0 or off screen would hold a dialog, menu, sheet or toast invisible for good, and no animation event fires to say so. `shared/motion-safety.js` (loaded first on the desktop, phone and student pages) gives every finite animation and transition one plain timer, its own end plus a small margin, and finishes it if it has not ended and the clock has not moved. A running clock is never touched, so a new entrance needs nothing from this file; it only has to be an ordinary CSS animation, transition or `Element.animate`.

No bounce for anything (Colin, 2026-11-30: "It should feel like a real pro enterprise app. Solid and tested."): no overshoot, spring or bounce, only `--ease-out` or `--motion-ease` (no curve value above 1). A drag follows the pointer one to one, with no lag or easing while it moves, and stays exactly where it is let go (or at the nearest limit); it never snaps back.

## Building a designed screen

- **The built screen matches the approved artboard.** Before a slice merges, the reviewer sets screenshots of the built screen beside the artboard's same view at about 1680, 1440 and 1280 px wide and lists every difference. Each is fixed or put to Colin.
- **Shape the code the house way** (`docs/screens.md`): views that only return `` html`…` ``, one click listener on `data-action`, one state object, a redraw on change.
- **Build it as the screen.** Draw the new markup directly, delete the old markup, CSS and dead code in the same work, and rewrite the tests around the new screen. No CSS layer over old markup, no flag shims, no old assertions patched to fit. A build switch (`shared/build-flags.js`) is for unfinished work while it is built; done means teachers see it after the next release.
- **Least code.** Read the real screen's code first; it usually already does most of what the design shows. Reuse the app's actions and data. No hacks: no hidden old elements, copied markup or forced styles.
- **A screen fits the window it opens in.** A row that fills the window gives its spare height to the tile with more to show (more or bigger items), never to an empty box; what still does not fit goes behind a count ("+ 2 More") or a link, never a scrollbar or fade inside a tile on a first view. On the Dashboard the Students bar is always below the fold. Check a designed screen at 1366 × 640, 910 × 427 (150% zoom), 1536 × 740 and 1920 × 950 (DECISIONS, "The Dashboard row fits the screen").
- **Keep what works.** A redesign keeps every existing function unless Colin removes it.
- **Ask first and offer Undo** whenever a teacher's action moves a grade: the question names the piece and what moves, Cancel sends nothing, Undo puts it back. Actions that move no grade don't ask.
