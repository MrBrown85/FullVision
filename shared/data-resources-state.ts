// @ts-check
/* data-resources-state.ts — Handouts and Links: its limits and what it remembers between reads.
   Moved from shared/data.ts with scripts/split/cut-module.mjs, as text, unchanged (docs/plans/data-split-map.md). */

/* ══════════════════════════════════════════════════════════════════
   Handouts and Links (the assessment form's Handouts and Links; the
   student page's For This Assignment)
   ══════════════════════════════════════════════════════════════════
   A teacher adds to an assessment a handout (a PDF, turned into JPEG pages
   on this device by shared/photo-shrink.js and shared/photo-readers.js, 20
   pages at most) and links (any http:// or https:// address, with an
   optional name students see). Students see them on the assignment's card.
   The contract: start_handout_upload, finish_handout_upload,
   add_assessment_link, remove_assessment_resource and list_course_resources
   (public, each write idempotent through p_idempotency_key);
   student_submit.page's assessments[].resources and student_submit.
   handout_links through the student-submit edge function.

   Handout files (a web page, a text file, an EPUB): shared/data-handout-files.js.

   Kept on this device as gb-assessment-resources-<cid>:
     { rows: [ { id, assessment_id, kind: 'pdf' | 'link' | 'html' | 'txt' |
                 'epub', title, url, page_count, bytes, status: 'uploading'
                 | 'ready', position, created_at, pages: [ path ] | null,
                 file: path | null } ],
       gone: [ id ] }  removed here, the removal not yet landed
   A page still on this device has the path "photo-queue:<id>" (the photo
   queue, IndexedDB), which openAssessmentHandoutPage turns into an
   address. In Demo Mode everything stays there: the queue never sends.

   A signed-in class whose student page is on (_serverKeepsRows) goes to
   the server, the way Add Work does: the pages wait in the photo queue
   under a local resource id, start_handout_upload goes through the outbox
   (the id is re-keyed when it lands, _rekey 'resource'), each page uploads
   to the path the server named, and the queue's commit hands them in with
   finish_handout_upload under the batch's key. Offline, both wait. Any
   other signed-in class is offered none of this.

   A link or a handout added to a new assessment waits behind its
   create_assessment in the outbox (p_assessment_id is held on a local id
   like any write). Sync problems show on the sync dot only: a refused
   write through the outbox's dead letters, a page that will not send
   through the photo queue's failed count. */
export var RESOURCE_MAX_PAGES = 20;
export var RESOURCE_TITLE_MAX = 200;
export var RESOURCE_URL_MAX = 2000;
export var _HANDOUT_UPLOADS_KEY = 'gb-handout-uploads';
export var _RES_REFRESH_MS = 30000;
export var _resMemo = {}; // cid → { raw, value }
export var _resReadAt = {}; // cid → when list_course_resources last answered
export var _resReading = {}; // cid → the read under way
export var _resMissing = false; // the server has no list_course_resources yet: nothing is offered
export var _RES_ENDPOINTS: Record<string, boolean> = {
  add_assessment_link: true,
  start_handout_upload: true,
  start_handout_file: true,
  start_handout_original: true,
  remove_assessment_resource: true,
};

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  RESOURCE_MAX_PAGES,
  RESOURCE_TITLE_MAX,
  RESOURCE_URL_MAX,
  _HANDOUT_UPLOADS_KEY,
  _RES_REFRESH_MS,
  _resMemo,
  _resReadAt,
  _resReading,
});

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  _resMissing: { get: () => _resMissing, set: value => (_resMissing = value) },
});
