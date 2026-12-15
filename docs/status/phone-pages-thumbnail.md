# Phone: a Page's Thumbnail While It Loads

The phone's screens that open a whole page of student work show that page's thumbnail at once while the whole page loads, and take pictures already in memory instead of fetching them again (Colin, Dec 10, 2026: pictures of student work "take a while to load"). In a pull request, not merged. No grade and no data change; Demo Mode works as before.

- **Full Screen** (`teacher-mobile/grade-reader.js`) and **the class list's peek** (`teacher-mobile/grade-look.js`): each page's img asks `shared/work-thumbs.js` for the thumbnail first. When the thumbnail is in memory (the pinned strip, the Work Wall or the Work tab showed it), it is on screen at once with no request; the whole page takes its place when it is in.
- **Mark Up** (`teacher-mobile/markup.js`): its page goes through a `WorkThumbs.holder()` instead of its own fetch. The thumbnail stands in, and the page takes its shape from whichever picture is in (a thumbnail has the page's shape, and marks are saved as fractions of the page, so a mark drawn on the stand-in lands where it would on the whole page). `data-page-shown` is set only once the whole page is in. A page the grading card already shows is not fetched a second time.
- **Add Work's "already sent" sheet** (`teacher-mobile/add-work.js`): the pages already in come from the thumbnails in memory, with no request, and a redraw of the sheet asks for nothing new.

Nothing is kept longer than before: a whole page is let go when its screen closes (Mark Up and Add Work let go of everything they hold on close; Full Screen and the peek as the grading screen did before). Thumbnails stay in memory under `shared/work-kept.js`'s limits. Nothing is written to disk.

Tests: `tests/phone-pages-thumbnail.test.js` (Full Screen, the peek, Mark Up), `tests/mobile-add-work.test.js` (the already-sent sheet), and the Mark Up test in `e2e/mobile-student-work-signed-in.spec.js` that holds the whole page back and counts requests.
