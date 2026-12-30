# Speed: What Is Left From the Nov 13 Assessment

Colin, 2026-11-13: "do a major speed assessment of fullvision ... it needs to feel magic." The bar: 0.1 s for a click, 1 s for a page, on a slowed machine with a class the size of History 12. The full assessment (findings, the council's view, file and line numbers of Nov 13) is in git history.

**The guard:** `e2e-perf/new-app.spec.js` times the Gradebook, the Grader and Assignments on a class with 640 pieces of work in, after each merge, and is red over its limits. The old app’s `tests/speed-guard.test.js` went with the old app. `scripts/perf-ab.mjs` times a loading change against its base on one runner (#2582).

**Built:** Assignments builds a card's grid when it opens and redraws only that card (#1381, #1396); events refresh only the student and piece touched (#1407); focus and scrolling lay nothing out (A1, A2, #1418). The work readers and lookups use the index (findings 4 and 5). The work list asks "changed since?" (#1400). The worker answers from its copy first (caching plan step 6). The phone grader: thumbnails, a level tap changes the buttons in place, the card off screen is not laid out (P1 to P4); its scroll listeners are added only when a swipe starts (P5). Reports: only what changed is laid out (R1, R5, R6, R7, #1417), the − buttons read then place (R2, #1423), Browse Sentences keeps usage and waits for a pause (R3, #1428). Dashboard clicks and Class Settings tabs redraw only what changed (D1, D4, #1873, #1876). The decay slider saves when let go (D5). One date formatter (D3, #1435). The student's page draws each tab's figures once and builds a drawer when it opens (S1, S2). Uploads go three at a time (B2); photos shrink off the main thread (B3). No `transition: all` left (E5); no `:has()` anchored at the page top (E3).

## Not Confirmed Built (Unsure: Built?)

Each needs a look at the code before it is built or struck off.

- **G1.** Closing the grader redraws the whole gradebook, laying the table out three times; one entered score calls `render()` (finding 3). Fix: redraw only when a score changed; update the cell, the student's Overall and the class row.
- **G2.** Moving the pointer across a column sets a highlight class on about 60 cells, each with a transition.
- **R4.** Generate and every student change rescan the comment bank (about 110 ms on the slow machine).
- **R8.** Each key in a questionnaire comment measures the box and rebuilds a 1,884-entry map.
- **D2.** Student cards look a category up for every score through the grade function with no cache.
- **D6.** Observations redraws all its cards on every search or filter. **D7.** Dashboard cards measure one by one while moving after a sort.
- **P6.** The phone opens on Students after a network call, not on the last screen. **P7.** Observe draws every observation of the class. **P8.** Background blurs over the phone's swiper.
- **B1.** A student's first list waits for more script after the card is entered; fetch it while the student types.
- **E1.** The sidebar slides by changing its width; slide it with `transform`. **E2.** `content-visibility: auto` on closed cards, report sheets and long lists (measure each). **E4.** Blurs on desktop (assignments, grader). **E6.** Moving between pages builds the new page from nothing.
- **Finding 6.** Start-up's three calls: the desktop draws the saved class list meanwhile (DECISIONS, decision 23); the phone has no re-check and is unchanged.
- **Finding 8.** Netlify sometimes sent scripts uncompressed when its edge re-checked a file. Check again on the Vite build.

## Rules That Still Hold

- Set a time limit only outside the spread of ten runs on `main`. Count, don't time, in unit tests; each fix has a test that fails without it.
- Test at production size. Never copy an unbounded list where one row is wanted.
- Speed is never bought by keeping more student data on the device, and no screen may show a grade from a stale copy.
