# A Blurred Preview for Every Page of Student Work: Plan

**Proposed Dec 10 2026, not approved. Nothing is built.** It needs one migration and changes what the student page sends, so it waits on Colin's OK.

**In one line:** when a page of work is shrunk on the device, a 21-byte sketch of it (a ThumbHash) is made too and kept with the page's row. A work tile paints that sketch, soft and in the page's colours and shape, the moment it is drawn; the sharp thumbnail takes its place when it arrives.

![Today's grey box, the preview, and the thumbnail, for six Demo Mode pages](work-preview-board.jpg)

The middle column of `work-preview-board.jpg` is what a tile would show before its thumbnail arrives. It is made from each page's real thumbnail with the encoder this plan adds (prototype, Dec 10). On sheets of white paper the preview is mostly a pale page with the darker table or edge around it; it says "a picture is coming, this shape, this tone", not what is written on it.

## What Colin Asked For

Dec 10 2026: pictures of student work load "quick, but definitely not at a level that anyone would pay for". PR 2612 makes every return visit instant (thumbnails kept in memory). This plan is for the first visit, where each thumbnail takes 0.3 to 0.6 s after one request that signs the links, and the tile is a flat grey box until then (`img[data-work-pic]:not([src])`, `teacher/styles.css`).

## Why ThumbHash

ThumbHash (Evan Wallace's algorithm, MIT licence) stores a picture as a few cosine terms: 21 bytes for these portrait pages, 28 characters of base64. It keeps the page's aspect ratio and colour better than BlurHash at the same size, and needs no settings. Measured on the 18 Demo Mode pages in Chromium: encoding takes about 1 ms per page (12 ms for the first, while the code warms up), decoding and making a picture address about 0.3 ms.

The encoder, the decoder and a tiny PNG writer (the decoded 24 × 32 picture becomes a `data:image/png` address with no canvas) are written into one new file, about 200 lines, with the licence notice at the top. No new dependency.

Weighed and not chosen: a tiny JPEG per page (300 to 600 bytes, so a class of 1,000 pages adds about half a megabyte to every list of work; ThumbHash adds 28 KB); an average colour (smaller still, but a flat tile is what we have now in another colour).

## What Changes

### The database (one migration, `migrations/2026121101_work_page_preview.sql`)

One nullable column and two functions patched in place. Every page row is made by `_work_begin` (the teacher's `start_work_upload`, the student's `_send_begin` and `revision_start`) and every page reaches the app through `_submission_json` (`list_course_submissions`, `_since`, the finish answers), so those are the only two functions that change.

```sql
begin;
set local lock_timeout = '5s';
-- Guards first (the file stops with nothing changed otherwise): PostgreSQL 17;
-- _work_begin and _submission_json are the ones fingerprinted on live
-- (md5 658a51b97817bfa115aa8dc048003c26 and 23f9fc6b3022f46b88ee2733c2b2adc2),
-- or as this file leaves them (a second run).

alter table public.submission_file add column if not exists preview text;
-- ThumbHash bytes in base64 with no padding: 21 to 25 bytes for a page.
-- The ranges are code points in PostgreSQL's regex, not collation.
alter table public.submission_file add constraint submission_file_preview_check
    check (preview ~ '^[A-Za-z0-9+/]{16,64}$');   -- added only if missing

-- _work_begin: the insert takes one more column. A page's preview is kept when it
-- is a string of the right shape and left null otherwise: a preview is never a
-- reason to refuse a student's work.
    insert into submission_file (id, submission_id, page, path, thumb_path, width, height, added_by,
                                 declared_bytes, declared_thumb_bytes, link_dies_at, preview)
    values (..., as now ...,
            case when jsonb_typeof(_p.x->'preview') = 'string'
                  and _p.x->>'preview' ~ '^[A-Za-z0-9+/]{16,64}$'
                 then _p.x->>'preview' end);

-- _submission_json: each file says its preview.
    'rotation', f.rotation, 'sha256', f.sha256, 'added_by', f.added_by, 'preview', f.preview
commit;
```

What it does to existing rows: adds an empty column. Every existing page keeps the grey box. `_work_check_pages` is not changed: it reads only width, height, bytes and thumb_bytes, so a page that says a preview is taken by the server running today, and by this one. The list's version (`list_course_submissions_since`) changes once for every class, so each teacher's next visit loads the class's work in full once.

Undo: put the two functions back as they were, then drop the column (its check goes with it). Both are rehearsed on the local PostgreSQL 17 harness (`migrations/local-test/sections/2026-12-11-work-page-preview.md`), with the live fingerprint query and a pre-check (count of `submission_file` rows), per `docs/migrations.md`. Nothing is tested against `gradebook-prod`.

Privacy: the preview sits in the page's own row in `gradebook-prod` (ca-central-1), so it is deleted with the row by Unsend, Replace, a teacher's delete, an assessment or student deleted, or a class purged, as the photo is. Nothing new is written to a device's disk: on a signed-in teacher's device the list of work stays in memory as now. The one place it touches a device is a teacher's own upload on its way, where it rides in the upload's record beside the photo the photo queue already keeps until it is sent.

### What the student page sends

One more key per page in the pages it already sends with Send Work, Replace, a revision and a Word file's pages: `preview`, 28 characters such as `"OggCBQATKXZoOIeHd5NnBwp5sZAX"`, made on the student's device from the page they are uploading. Nothing else changes in what they send or see. The `student-submit` edge function's `pages()` (`supabase/functions/student-submit/send-routes.ts`, used by all three routes) copies `preview` when it has that shape and drops it, without refusing, when it does not. It is deployed with Supabase's CLI from the commit, then downloaded and compared, per `docs/migrations.md`.

Any order of migration, edge function and release works: today's server and today's edge function ignore the new key, and today's app sends none. Previews start on new pages once all three are live. Old pages keep the grey box.

### The app

| File                                                                                                        | Change                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shared/thumb-hash.js` (new ES module, `window.ThumbHash` bridge)                                           | `encode(w, h, rgba)` → base64 string; `dataUrl(preview)` → a `data:image/png` address, or null for anything malformed, remembered in memory for the page's life.                                                                                                                                                                                                                                                                            |
| `shared/photo-shrink.js`                                                                                    | `_page` draws a copy at most 100 px on its long side from the thumbnail it already makes, through the same surface, and gives each page `preview` (null when ThumbHash is not loaded or anything fails: never a refusal). The file is at its 1,061-line limit and `_page` at 56 lines: the thumbnail, preview and sharpness copies move into one helper, and the file's limit rises by about 6 lines, with that reason in the pull request. |
| `teacher/app.html`, `teacher-mobile/index.html`, `tests/setup*.js`, `docs/ARCHITECTURE.md`                  | The new module's tag, beside `photo-shrink.js`.                                                                                                                                                                                                                                                                                                                                                                                             |
| `s/send.js`                                                                                                 | `sizeOf` adds the page's `preview`. `whenShrinkIsIn` also loads `shared/thumb-hash.js` (as a module) when a send opens, as it loads `photo-shrink.js` now. Nothing on the student page draws a preview.                                                                                                                                                                                                                                     |
| `shared/data-student-work.js`                                                                               | A teacher's Add Work: `rec.pages` and `_workPagesJson` carry `preview` (checked for shape), so `start_work_upload` stores it; Demo Mode's and the waiting upload's file rows carry it too. Not the two functions PR 2612 changes.                                                                                                                                                                                                           |
| `shared/data-revisions.js`                                                                                  | Demo Mode's revision stand-in copies `preview`.                                                                                                                                                                                                                                                                                                                                                                                             |
| `shared/seed-data.js`                                                                                       | `DEMO_WORK_PAGES` gains each sample page's preview (computed once from `assets/sample-work/` by the prototype; a fourth item in each row), and `_demoSubmission` puts it on the file.                                                                                                                                                                                                                                                       |
| `shared/work-thumbs.js`                                                                                     | `fill`, before it asks for a file, paints the file's preview on an img with no picture yet (`--work-preview` on the img) and gives the img the file's shape (`aspect-ratio` from width and height). Every screen that draws work through it gets this: the Work tab and Work Wall (`ww-img`, `ovw-img`), the Inbox stacks, the page viewer and the phone grader.                                                                            |
| `teacher/styles.css`                                                                                        | `img[data-work-pic]:not([src])` paints `var(--work-preview, none)` over the grey, centred, cover. The phone loads this file too.                                                                                                                                                                                                                                                                                                            |
| `types/data-shapes.d.ts`, `types/globals/shared/thumb-hash.d.ts`, `schema.sql`, `docs/schema.generated.sql` | `preview?: string \| null` on a work file; the module's globals; the column (the database files only after PR 2590 is applied and merged).                                                                                                                                                                                                                                                                                                  |
| `docs/status/work-previews.md` (new)                                                                        | What is built and released. `docs/status/work-pictures-kept.md` belongs to the lane's earlier steps and is not edited.                                                                                                                                                                                                                                                                                                                      |

The sharp thumbnail replaces the preview in the same place with no fade (`docs/design.md`, Motion). Giving the waiting img its page's shape also stops today's jump on the Work Wall, where a grey square grows to the page's height when the picture lands; that holds for old pages too, since they have width and height.

Not covered: the phone's Add Work loads pictures its own way, not through `work-thumbs.js`, and shows what it shows now. The grader's page joins `work-thumbs.js` in the lane's step 2b; if it has by then, it gets the preview with no more work.

No new file builds HTML: `thumb-hash.js` returns strings and pixels, and the paint sets two style properties on an img that already exists. If a file does come to build HTML, it uses the `html` template from `shared/html.js` (PR 2613's rule).

## Tests

- `tests/thumb-hash.test.js`: a page of pale paper on a dark table decodes darker at the edges than the middle; portrait and landscape keep their shape; every preview is 16 to 64 characters of the stored alphabet; the PNG address is a valid PNG (header and checksums); a malformed preview gives null, never an error.
- `tests/photo-shrink.test.js`: `prepare` gives each page a preview through the fake surface; with no ThumbHash loaded it gives null and the page is otherwise the same.
- The write path: `_workPagesJson` passes a good preview and drops a bad one; `sizeOf` sends it; Demo Mode's Add Work and revision rows carry it.
- The edge function: `pages()` copies a good preview and drops a bad one without refusing the send (`tests/student-submit-send-routes.test.js`).
- The database: on the local harness, a send with a preview stores and returns it, one with a bad preview stores null and is not refused, and `list_course_submissions` carries it.
- `e2e/work-preview.spec.js`: Demo Mode, the teacher's student page Work tab, every thumbnail held back by the test (`*-thumb.jpg` never answered). Each tile has the preview as its background, is not flat grey (pixels from a screenshot of the tile vary), and makes no request for it; released, the thumbnail takes its place. The same check on the Work Wall and the Inbox. Run in the wide font too, since the tile's size changes.
- Before the pull request: the whole unit suite, both type checks, Prettier, the size and audit tests, the specs that load a changed file (`work-wall`, `work-thumbs-requests`, the Inbox and phone grader specs, `student-send*`), and the live student run `e2e-real/student/` when the shared account is free.

## Pull Requests

Both come after the work-pictures lane's earlier steps (`pr-pipeline.md`, kept by the PR 2612 session): PR 2612, then "Load a student's work pictures before the click" and the grader's page (2b), each merged first. Each pull request is cut from `origin/main` after those merge.

1. **The preview on screen** (about half a day of builder time). `shared/thumb-hash.js`, the paint in `work-thumbs.js` and the CSS, Demo Mode's previews, the spec. No database change. Demo Mode shows previews from the next release after it merges.
2. **Previews for new pages** (about a day, most of it the migration's rehearsal). The encoder in `photo-shrink.js`, the teacher's and the student's write paths, the edge function, the migration. Second in the database lane, behind PR 2590 (mark audit): the migration file can be written and rehearsed before then, but `schema.sql`, `docs/schema.generated.sql`, `migrations/baseline/*` and `types/database.d.ts` change only once 2590 is applied and merged. A draft until Colin applies the migration and the edge function is deployed (each on his OK), then merged.

## Not in This Plan

- Asking for a student's thumbnails before the Work tab is clicked: that is the lane's step 2, built separately. With it, many first visits are sharp from the start, and the preview covers the rest (a Work Wall of a whole class, the Inbox, a slow network).
- Keeping thumbnails across a reload (on the device's disk): Colin's call, not asked here.
- Previews for pages already handed in. They would need each old thumbnail read once by a job with the storage key. Pages from before this change keep the grey box.

## Colin's Answers

Not yet asked. The one decision: build it as planned, both pull requests, migration and edge function included?
