// @ts-check
/* Demo Mode's data code: the sample class's script, the student features switch, Reset Demo Data and Leave Demo Mode.
   Moved from shared/data.js on 2026-11-12 (S19 split, move only). */
import { CURRICULUM_INDEX } from './data-curriculum-index.ts';

/* seed-data.js, fetched once, in Demo Mode only. shared/data-grades.ts says where from: the live site's Demo Mode has a
   class of its own (data-api/demo.ts), and none of this. It holds the demo class (DEFAULT_COURSES), read when the classes are,
   and seedIfNeeded. Resolves at once where it has already run; a failed fetch resolves too, and is forgotten, so the
   next start tries again. */
let seedScript: (() => Promise<unknown>) | null = null;
export const seedFrom = (load: () => Promise<unknown>): void => void (seedScript = load);
export var _seedScript: Promise<void> | null = null;
export function _loadSeedScript() {
  if (typeof DEFAULT_COURSES !== 'undefined' || !seedScript) return Promise.resolve();
  if (!_seedScript) {
    _seedScript = seedScript().then(
      function () {},
      function () {
        _seedScript = null;
      },
    );
  }
  return _seedScript;
}

/**
 * Lazily loads seed-data.js and calls seedIfNeeded() — only fetches the 113KB
 * script when actually needed (new accounts, or after explicit data reset).
 * Existing teachers with data already in localStorage never trigger the fetch.
 * Safe to call from any portal — seed-data.js has its own internal guards.
 */
export const loadSeedIfNeeded = function () {
  // Sample data is for Demo Mode only. A signed-in teacher with no classes
  // gets the empty class manager, never a fake class.
  if (typeof isDemoMode !== 'function' || !isDemoMode()) return Promise.resolve();
  // Already loaded this session — call directly (handles re-seed after data reset)
  // The demo class is built from the curriculum bank, so it loads first; a
  // failed load seeds the old built-in map instead.
  var bank = loadCurriculumIndex().catch(function () {});
  if (typeof seedIfNeeded === 'function') {
    return bank.then(function () {
      _clearDemoMadeWithoutBank();
      seedIfNeeded();
      _applyDemoStudentPageAndDrafts();
    });
  }
  // User deliberately wiped all data — never auto-seed
  if (localStorage.getItem('gb-data-wiped') === '1') return Promise.resolve();
  // Lazy-load the script, then seed
  return Promise.all([_loadSeedScript(), bank]).then(function () {
    if (typeof seedIfNeeded === 'function') {
      _clearDemoMadeWithoutBank();
      seedIfNeeded();
    }
    _applyDemoStudentPageAndDrafts();
  });
};

/* The sample class made without the curriculum bank has the built-in map: six competencies, and no quizzes. Safari makes
   one when the page is left while the bank is on its way: it fails the request, and runs what waits on it. Once the bank
   is here its work is cleared, and seedIfNeeded makes it whole. Section QAP is only in the built-in map, and _version
   goes past 1 when a visitor changes the competencies: theirs stays. */
function _clearDemoMadeWithoutBank() {
  const cid = DEMO_STUDENT_CLASS;
  const course = COURSES[cid];
  if (!course || !CURRICULUM_INDEX || !CURRICULUM_INDEX.SCI8) return;
  const map = getLearningMap(cid);
  if (map._version !== 1 || !map.sections.some((sec: FvSection) => sec.id === 'QAP')) return;
  const config = getConfig();
  _clearCourseLocalState(cid);
  COURSES[cid] = course;
  saveCourses(COURSES);
  saveConfig(config); // the class that was open
  localStorage.removeItem(DEMO_STUDENT_KEY);
}

/* The sample drafts (seedDemoDrafts, Maya's and Liv's Light Refraction Lab)
   are made only while Send Work is on, and seedIfNeeded runs before the
   front page's Demo Mode turns it on. Without this the first load showed
   their work as To Grade (6 To Grade, 0 Not Returned) on the Dashboard and
   in Assignments alike, and the next full page load made the drafts and
   showed 4 and 2. So the drafts are made the moment Send Work comes on.
   seedDemoDrafts leaves a student the teacher has already graded alone. */
export function _applyDemoStudentPageAndDrafts() {
  var on = applyDemoStudentPage();
  if (typeof seedDemoAfterStudentPage === 'function') seedDemoAfterStudentPage(on);
}

/* Demo Mode always starts with the student features showing, however it is
   entered (Try Demo Mode, /login.html?demo=1, Open Demo Mode, Reset Demo
   Data), so Bulletins, Send Work and the student card have something to
   show. Once the sample class is there, this turns on for it, through the
   same writers Class Settings uses: the Student Page switch, Return Grades
   set to When I Return Them, Send Work, Reflect on Feedback and Show My
   Learning. It does this once; the key then reads 'on', so a visitor's own
   changes stick. Reset Demo Data clears the key, so the sample class gets
   them again. No grade moves: Return Grades only decides when a grade is
   shown to a student. */
export var DEMO_STUDENT_KEY = 'gb-demo-student-page';
export var DEMO_STUDENT_CLASS = 'sci8';
export function applyDemoStudentPage() {
  if (!_isDemoSession()) return false;
  var mark: string | null = null;
  try {
    mark = localStorage.getItem(DEMO_STUDENT_KEY);
  } catch (e) {
    return false;
  }
  if (mark === 'on' || !COURSES[DEMO_STUDENT_CLASS]) return false;
  var cid = DEMO_STUDENT_CLASS;
  saveReturnSettings(cid, { student_page_enabled: true });
  saveReturnSettings(cid, { return_grades: 'on_return' });
  setCourseSendWork(cid, { send_work: true });
  setCourseFeedbackOptions(cid, { reflect_on_feedback: true }, _newEntryId());
  setCourseFeedbackOptions(cid, { show_my_learning: true }, _newEntryId());
  try {
    localStorage.setItem(DEMO_STUDENT_KEY, 'on');
  } catch (e) {
    /* storage blocked: it applies again next load, harmlessly */
  }
  return true;
}

/** Whether this device is in Demo Mode, for data-api/. */
export const inDemoMode = (): boolean => isDemoMode();

/* Reset Demo Data: every class goes back to the sample Science 8 class.
   Demo Mode only, since it deletes every class before reseeding. The
   desktop account menu, the desktop Demo Mode pill and the phone's Demo
   Mode sheet all run this. */
export const resetDemoData = async function () {
  if (typeof isDemoMode !== 'function' || !isDemoMode()) return;
  await Promise.all(
    Object.keys(COURSES).map(function (cid) {
      return deleteCourseData(cid);
    }),
  );
  Object.keys(COURSES).forEach(function (cid) {
    delete COURSES[cid];
  });
  // seed-data.js has run by now (Demo Mode loads it at start); if it has
  // not, seedIfNeeded puts the class back itself.
  if (typeof DEFAULT_COURSES !== 'undefined') Object.assign(COURSES, structuredClone(DEFAULT_COURSES));
  saveCourses(COURSES);
  // Photos added in Demo Mode wait in the photo queue (IndexedDB), not in
  // the class data: they go too.
  var q = window.PhotoQueue;
  if (q && typeof q.wipe === 'function') {
    try {
      await q.wipe();
    } catch (e) {
      console.warn('Could not clear waiting photos:', e);
    }
  }
  // The sample quiz's answers on the student page (s/quiz.js) go with the rest.
  try {
    localStorage.removeItem('gb-student-quiz-demo');
  } catch (e) {
    /* storage blocked */
  }
  // The sample class gets the student features back, and its sample quizzes confirmed and returned again.
  try {
    localStorage.removeItem(DEMO_STUDENT_KEY);
    localStorage.removeItem('gb-demo-quiz-returned');
    localStorage.removeItem('gb-demo-quiz-types-returned');
  } catch (e) {
    /* storage blocked */
  }
  await window.loadSeedIfNeeded();
};

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _loadSeedScript,
  _applyDemoStudentPageAndDrafts,
  applyDemoStudentPage,
  loadSeedIfNeeded,
  resetDemoData,
});
