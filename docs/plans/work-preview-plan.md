# What a Picture of Student Work Shows While It Loads: Plan

**Decided by Colin on Dec 10 2026: option C, a plain page. Built in the pull request that changed this file.** This plan first proposed a blurred preview (a ThumbHash per page, with a migration). Colin saw it on the sample pages and said "the blurred picture doesn't look great", so it was dropped (`docs/decisions/2026-12-10-waiting-work-picture-plain-page.md`).

## What Colin Asked For

Dec 10 2026: pictures of student work load "quick, but definitely not at a level that anyone would pay for". PR 2612 made every return visit instant (thumbnails kept in memory). On a first visit each thumbnail takes 0.3 to 0.6 s after one request that signs the links, and until then the tile was a flat grey box: the same grey as a tile that says "No work sent".

## The Five Ways Weighed

![Five ways a tile can look before its picture arrives, on three Demo Mode pages](work-preview-options.jpg)

- **A. Today:** a grey box.
- **B. A blurred preview** (ThumbHash, 21 bytes a page): on white paper it is pale smudges that say nothing. It needed a migration, a change to what students send, and the edge function.
- **C. A plain page:** white, with a hairline edge, filling the tile in a page's shape. One CSS rule.
- **D. A tiny real photo, blurred** (about 900 bytes): still smudges.
- **E. A 48-pixel real photo** (about 1.2 KB): you can see the page's layout, but about 1 MB more in a 900-page class's list of work, or a change to the request that signs the links, plus the migration and the student page change.

What apps that show documents do (Google Drive, Dropbox, Notion): no blur on documents. They keep the page's shape with a plain placeholder and work on getting the real thumbnail there fast. Blurred previews suit colourful photos.

## What Was Built (Option C)

`img[data-work-pic]:not([src])` in `teacher/styles.css`, which the desktop and the phone both load: `var(--surface)` with an inset `var(--divider-medium)` hairline, `aspect-ratio: 3 / 4`, filling its tile. It shows on the Work tab, the Work Wall, the Inbox stacks, the viewer and the phone grader, wherever `shared/work-thumbs.js` draws a picture. In dark mode the page is the dark surface. A tile with no work keeps its grey, so the two no longer look alike. The thumbnail replaces the page in place, with no fade (`docs/design.md`, Motion).

Tests: `tests/picture-waiting-grey.test.js` (the rule) and `e2e/work-waiting-page.spec.js` (a signed-in class with every picture held back: each waiting tile is a page that covers its tile, in the page font and the wide font, a student with no work stays grey on the Work Wall, and the thumbnails replace the pages when let through). The spec fails on the old grey rule.

## Speed Comes From Elsewhere

The fix for the wait itself is the work-pictures lane's step 2, "Load a student's work pictures before the click" (fetching a student's thumbnails when their page opens), built separately. If a wait is still visible after that, E is the next look to try.

## Not in This Plan

- Keeping thumbnails across a reload (on the device's disk): Colin's call, not asked here.
- The bulletin pictures' grey box (`teacher/bulletins.css`): not student work; unchanged.
