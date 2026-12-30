/**
 * The Assignments page and the desktop grader: what is waiting to return
 * (S1-F2, docs/plans/student-page-build-plan.md S1).
 *
 * 1. With the build switch off, with Return Grades on As Soon As I Save, and
 *    for a signed-in teacher, the Assignments page's HTML is byte for byte
 *    what it was before this change. tests/fixtures/assignments-switch-off.json
 *    holds the page as origin/main drew it (commit c14d30ec, before S1-F2):
 *    the toolbar and the list with nothing open and with every card open,
 *    for every kind of work (competency levels, points, an Advanced rubric,
 *    Complete/Incomplete, an Overall level, a single-point rubric, pair work
 *    and a DIBELS benchmark); the same after grading in place and after a
 *    redraw; the Filter menu; the roster; one student's view, before and
 *    after a level; and the grader dialog. A Both and a Letter class: the
 *    list, every card open, and one student. The largest pictures that
 *    repeat another (the list with nothing open, redrawn, and a Both or
 *    Letter class's) are kept as a SHA-256 of their HTML, which is still
 *    byte for byte; the rest are kept whole, so a failure can be read.
 *    Signed in, origin/main draws the same HTML as in Demo Mode, so one
 *    snapshot serves both. It was written by this file's own walk, run in a
 *    checkout of origin/main with only this file added:
 *      UPDATE_ASSIGNMENTS_SNAPSHOT=1 npx vitest run tests/assignments-return.test.js
 *    On Dec 16 2026 the Missing and Excused buttons' lock (disabled and its
 *    title) was taken out of every picture, as Colin asked; nothing else
 *    changed (main's "after grading in place" with its 22 locks taken out is
 *    byte for byte the new one, whose hash replaced the old).
 *    Run that only on code from before a change the page is meant to keep
 *    out; never to make a failing comparison pass. The toolbar's seven pictures
 *    were written again on Nov 25 2026 for the "Three Things" toolbar
 *    (docs/DECISIONS.md), and again that day for the icons before its menus'
 *    items (each differs from the last only by those icons); every other
 *    picture is still the old one, the category pill put back as the span it
 *    was (see PILL below). The three dialog pictures were written again on
 *    Nov 29 2026 for the grader's approved new frame (the board "The Grader
 *    With Mark Up Built In"); the page's own pictures are unchanged, and the
 *    grading inside the dialog was checked to be byte for byte the same,
 *    then once more that day without the cards' Suggested line (Colin),
 *    and after the review for the rubric's name and Title Case labels alone.
 * 2. With the switch on and When I Return Them, on the page: the Show bar's
 *    To Return option and its filter; a card's chips and Return N Graded, which
 *    asks first; the Draft or Returned mark on every kind of row; grading in
 *    place; one student's Return beside the Draft mark; pair work; Missing
 *    and Excused; and that no number moves. In the grader dialog: Show and
 *    its counts, what the arrows step through, and Return N Graded.
 *
 * Every count is read through GradeState.draftsIn and draftsWaiting, and
 * every question's words through GradeState's shared helpers (S1-T5);
 * tests/assignments-return-counts.test.js holds the page, the gradebook and
 * the phone together on one class.
 */
import './setup.js';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  U,
  signIn,
  seedClass,
  clearClass,
  click,
  typeAndLeave,
  openAssignments,
  openGrader,
  closePages,
} from './helpers/pin-save-paths.js';

const SNAPSHOT = join(new URL('.', import.meta.url).pathname, 'fixtures', 'assignments-switch-off.json');
const UPDATE = process.env.UPDATE_ASSIGNMENTS_SNAPSHOT === '1';

const CID = U(1);
const AVA = U(11);
const BEN = U(12);
const CARA = U(13);
const DEV = U(14);
const ELI = U(15);
const ESSAY = U(31); // levels on two competencies
const QUIZ = U(32); // points, out of 10
const LAB = U(33); // an Advanced rubric
const EXIT = U(34); // Complete/Incomplete
const JOURNAL = U(35); // one Overall level, no competency
const CLAIM = U(36); // a single-point rubric
const TALK = U(37); // pair work: Ava and Ben are graded together
const BENCH = U(38); // a DIBELS benchmark
const QUESTION = U(41);
const PLAN = U(42);
const LAB_RUBRIC = U(71);
const SAFETY = U(72);
const METHOD = U(73);
const GOGGLES = U(74);
const CLAIM_RUBRIC = U(81);
const STATES = U(82);
const WORDS = { 1: 'With help', 2: 'With reminders', 3: 'On their own', 4: 'And helps others' };

const entry = (sid, aid, tid, score, more) => ({
  id: sid + ':' + aid + ':' + tid,
  assessmentId: aid,
  tagId: tid,
  score,
  date: '2026-10-10',
  type: 'summative',
  note: '',
  created: '2026-10-10T17:00:00.000Z',
  ...more,
});

// Ava has a grade on every piece; Ben on the pair's; Eli a Late essay.
const SCORES = {
  [AVA]: [
    entry(AVA, ESSAY, QUESTION, 3, { note: 'Careful work.' }),
    entry(AVA, ESSAY, PLAN, 2, { mod: 1, note: 'Careful work.' }),
    entry(AVA, QUIZ, QUESTION, 7),
    entry(AVA, LAB, SAFETY, 3, { mod: -1 }),
    entry(AVA, LAB, METHOD, 4),
    entry(AVA, EXIT, QUESTION, 1),
    entry(AVA, JOURNAL, 'overall', 3),
    entry(AVA, CLAIM, STATES, 3, { critNote: 'Say why' }),
    entry(AVA, TALK, QUESTION, 3),
  ],
  [BEN]: [entry(BEN, TALK, QUESTION, 3)],
  [ELI]: [entry(ELI, ESSAY, QUESTION, 4), entry(ELI, ESSAY, PLAN, 3)],
};
// Missing, Excused and Late, each with nothing else, and Late on a grade.
const STATUSES = {
  [CARA + ':' + ESSAY]: 'NS',
  [DEV + ':' + QUIZ]: 'EXC',
  [ELI + ':' + QUIZ]: 'LATE',
  [ELI + ':' + ESSAY]: 'LATE',
};

function seedWith({ config = {}, system = 'proficiency', ...more } = {}) {
  return () => {
    seedClass(CID, {
      students: [
        { id: AVA, firstName: 'Ava', lastName: 'Adams' },
        { id: BEN, firstName: 'Ben', lastName: 'Brown' },
        { id: CARA, firstName: 'Cara', lastName: 'Chen' },
        { id: DEV, firstName: 'Dev', lastName: 'Dhillon' },
        { id: ELI, firstName: 'Eli', lastName: 'Evans' },
      ],
      learningMaps: {
        subjects: [],
        sections: [
          { id: U(51), name: 'Question', tags: [{ id: QUESTION, label: 'Question', text: 'Ask questions' }] },
          { id: U(52), name: 'Plan', tags: [{ id: PLAN, label: 'Plan', text: 'Plan a test' }] },
        ],
        _customized: true,
        _version: 1,
        _flatVersion: 2,
      },
      rubrics: [
        {
          id: LAB_RUBRIC,
          name: 'Lab Skills',
          style: 'advanced',
          criteria: [
            {
              id: SAFETY,
              name: 'Safety',
              tagIds: [QUESTION],
              levels: WORDS,
              checks: [{ id: GOGGLES, level: 3, label: 'Goggles on' }],
            },
            { id: METHOD, name: 'Method', tagIds: [PLAN], levels: WORDS, checks: [] },
          ],
        },
        {
          id: CLAIM_RUBRIC,
          name: 'Claim',
          style: 'single_point',
          criteria: [{ id: STATES, name: 'States a Claim', tagIds: [], levels: { 3: 'States a claim' }, checks: [] }],
        },
      ],
      assessments: [
        { id: ESSAY, title: 'Essay', tagIds: [QUESTION, PLAN], date: '2026-10-10', type: 'summative' },
        { id: QUIZ, title: 'Quiz', scoreMode: 'points', maxPoints: 10, tagIds: [QUESTION], date: '2026-10-11' },
        { id: LAB, title: 'Lab', rubricId: LAB_RUBRIC, tagIds: [], date: '2026-10-12', type: 'summative' },
        { id: EXIT, title: 'Exit Ticket', scoreMode: 'complete', maxPoints: 1, tagIds: [QUESTION], date: '2026-10-13' },
        { id: JOURNAL, title: 'Journal', tagIds: [], date: '2026-10-14', type: 'summative' },
        { id: CLAIM, title: 'Claim', rubricId: CLAIM_RUBRIC, tagIds: [], date: '2026-10-15', type: 'summative' },
        {
          id: TALK,
          title: 'Pair Talk',
          tagIds: [QUESTION],
          date: '2026-10-16',
          type: 'summative',
          collaboration: 'pair',
          pairs: [[AVA, BEN]],
        },
        { id: BENCH, title: 'Reading Benchmark', scoreMode: 'dibels', tagIds: [], date: '2026-10-17' },
      ],
      scores: SCORES,
      statuses: STATUSES,
      rubricChecks: { [AVA + ':' + LAB]: [GOGGLES] },
      courseConfigs: config,
      ...more,
    });
    COURSES[CID].gradingSystem = system;
  };
}

/* ── The page's parts and controls. Rows are redrawn after some saves, so
   each is looked up when it is used. ──────────────────────────────────── */
const toolbar = () => document.getElementById('page-toolbar-mount').innerHTML;
const main = () => document.getElementById('main').innerHTML;
const roster = () => document.getElementById('sidebar-mount').innerHTML;
const overlay = () => document.getElementById('grader-overlay');
const card = aid => document.getElementById('ac-' + aid);
const inCard = (aid, selector) => card(aid).querySelector(selector);
const tagRow = (aid, sid, tag) =>
  inCard(aid, '.rsg-criterion-row.is-tag[data-student="' + sid + '"][data-tag="' + tag + '"]');
const critRow = (aid, sid, criterion) =>
  inCard(aid, '.rsg-criterion-row[data-student="' + sid + '"][data-criterion="' + criterion + '"]');
const levelOf = (row, n) => row.querySelector('.rsg-level.l' + n);
const statusButton = (aid, sid, which) =>
  inCard(aid, '[data-action="toggleStudentStatus"][data-sid="' + sid + '"][data-status="' + which + '"]');
const pointsBox = (aid, sid) => inCard(aid, '.ldg-pts-input[data-sid="' + sid + '"]');
const markButton = (aid, sid, which) =>
  inCard(aid, '[data-action="setCompletion"][data-sid="' + sid + '"][data-mark="' + which + '"]');
// One student's view and the dialog: the grader's own controls.
const graderTagLevel = (root, tag, n) =>
  root.querySelector('[data-action="graderTagLevel"][data-tag="' + tag + '"][data-level="' + n + '"]');
// The page brings itself up to date a moment after each event.
// A test that waits on the page's own timers moves the clock (movedClock) instead of sleeping.
let clockMoved = false;
const settled = () => (clockMoved ? vi.advanceTimersByTimeAsync(10) : new Promise(r => setTimeout(r, 10)));
const expandAll = () => click(document.querySelector('[data-action="expandAllAssess"]'));

/* The walk the snapshot records. Returns { name: html }. */
async function walk(config) {
  const out = {};
  for (const system of ['proficiency', 'both', 'letter']) {
    const name = what => system + ' › ' + what;
    const whole = system === 'proficiency';
    const seed = seedWith({ config, system });

    // The whole class.
    openAssignments(seed, CID);
    await settled();
    out[name('toolbar')] = toolbar();
    out[name('list, nothing open')] = main();
    if (whole) out[name('roster')] = roster();
    expandAll();
    await settled();
    out[name('list, every card open')] = main();
    if (whole) {
      out[name('toolbar, every card open')] = toolbar();
      // Graded in place: a level, points, a mark, a rubric level, statuses.
      click(levelOf(tagRow(ESSAY, BEN, QUESTION), 2));
      typeAndLeave(pointsBox(QUIZ, CARA), '6');
      click(markButton(EXIT, BEN, 'complete'));
      click(levelOf(critRow(LAB, CARA, SAFETY), 3));
      click(statusButton(ESSAY, DEV, 'LATE'));
      click(statusButton(JOURNAL, DEV, 'NS'));
      await settled();
      out[name('list, after grading in place')] = main();
      out[name('toolbar, after grading in place')] = toolbar();
      window.PageAssignments.render();
      await settled();
      out[name('list, redrawn after grading')] = main();
      click(document.querySelector('[data-action="toggleAssessFilterMenu"]'));
      await settled();
      out[name('toolbar, Filter open')] = toolbar();
    }
    closePages();
    clearClass(CID);

    // One student.
    openAssignments(seed, CID, { student: AVA });
    await settled();
    out[name('one student, Ava')] = main();
    if (whole) {
      out[name('one student, toolbar')] = toolbar();
      window.PageAssignments.toggleFocusStudent(BEN);
      await settled();
      out[name('one student, Ben')] = main();
      click(graderTagLevel(card(ESSAY), QUESTION, 3));
      await settled();
      out[name('one student, Ben after a level')] = main();
      window.PageAssignments.toggleFocusStudent(BEN);
      await settled();
      out[name('back to the whole class')] = main();
    }
    closePages();
    clearClass(CID);
    if (!whole) continue;

    // The grader dialog, over the gradebook.
    openGrader(seed, CID, ESSAY, AVA);
    await settled();
    out[name('dialog, Essay, Ava')] = overlay().outerHTML;
    click(overlay().querySelector('[data-grader="next"]'));
    await settled();
    click(graderTagLevel(overlay(), QUESTION, 3));
    await settled();
    out[name('dialog, Essay, Ben after a level')] = overlay().outerHTML;
    closePages();
    clearClass(CID);
    openGrader(seed, CID, TALK, AVA);
    await settled();
    out[name('dialog, Pair Talk')] = overlay().outerHTML;
    closePages();
    clearClass(CID);
    openGrader(seed, CID, BENCH, AVA);
    await settled();
    out[name('dialog, Reading Benchmark')] = overlay().outerHTML;
    closePages();
    clearClass(CID);
  }
  return out;
}

/* The pictures kept as a hash: each is 245,000 characters and all but a
   few of them are in a picture kept whole. */
const HASHED = [
  'proficiency › list, nothing open',
  'proficiency › list, after grading in place',
  'proficiency › list, redrawn after grading',
  'proficiency › one student, Ben',
  'proficiency › back to the whole class',
  'both › list, nothing open',
  'both › list, every card open',
  'both › one student, Ava',
  'letter › list, nothing open',
  'letter › list, every card open',
  'letter › one student, Ava',
];
function pack(out) {
  const packed = {};
  Object.keys(out).forEach(name => {
    packed[name] = HASHED.includes(name)
      ? 'sha256:' + createHash('sha256').update(out[name]).digest('hex') + ' of ' + out[name].length + ' characters'
      : out[name];
  });
  return packed;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-10T18:00:00.000Z'));
});
afterEach(() => {
  clockMoved = false;
  vi.useRealTimers();
  const page = window.PageAssignments;
  closePages();
  clearClass(CID);
  localStorage.clear();
});

describe('with the build switch off the Assignments page is what it was', () => {
  if (UPDATE) {
    it('writes the snapshot (run on the code from before the change)', async () => {
      const demo = await walk();
      // Signed in, the page must be the same HTML for one snapshot to serve.
      const session = signIn();
      try {
        const signedIn = await walk({ student_page_enabled: true, return_grades: 'on_return' });
        Object.keys(demo).forEach(name => expect(signedIn[name] === demo[name], name).toBe(true));
      } finally {
        session.signOut();
      }
      // Grading in place changed the page; a redraw is other HTML again.
      expect(demo['proficiency › list, after grading in place']).not.toBe(demo['proficiency › list, every card open']);
      expect(demo['proficiency › list, redrawn after grading']).not.toBe(
        demo['proficiency › list, after grading in place'],
      );
      writeFileSync(SNAPSHOT, JSON.stringify(pack(demo), null, 2) + '\n');
    });
    return;
  }
  const before = existsSync(SNAPSHOT) ? JSON.parse(readFileSync(SNAPSHOT, 'utf-8')) : {};
  // Pin moved on purpose (plan decision 2, Colin, Nov 17 2026): Add Work for
  // the Class is offered in every class, so its card-menu item is drawn with
  // the switch off too. That item alone is taken out before comparing; every
  // other byte must still be what it was. The snapshot is not re-recorded.
  const ADD_WORK =
    /<button type="button" role="menuitem" class="assess-menu-item assess-add-class-btn" data-action="openAddWorkClass" [^>]*>[\s\S]*?<\/button>/g;
  // Pin moved on purpose (Colin, Nov 24; Nov 25): New Quiz is an item of the toolbar's ▾ menu where
  // the class's Student Page is on, and the ▾ is drawn only when its menu has an item. The item
  // alone is taken out before comparing, with the ▾ when it was the only one.
  const NEW_QUIZ =
    /<button type="button" role="menuitem" class="assess-menu-item" data-action="newQuiz"><svg[^>]*>[\s\S]*?<\/svg><span>New Quiz<\/span><\/button>/g;
  const EMPTY_NEW_MENU =
    /<div class="assess-menu-wrap atb-new-wrap"><button [^>]*><svg[\s\S]*?<\/svg><\/button><div class="assess-menu" role="menu" aria-label="More Ways to Add" hidden><\/div><\/div>/;
  // Pin moved on purpose (Colin, Nov 25, "Three Things"): the category pill is a button, and the
  // toolbar's pictures were written again (they are the toolbar keys below). The pill is put back
  // as the span it was before comparing, so every other byte of the list is still what it was.
  const PILL =
    /<button type="button" data-action="toggleCategoryFilter" data-catid="[^"]*" aria-pressed="(?:true|false)"( class="type-badge type-badge-s"[^>]*>[^<]*)<\/button>/g;
  // Pin moved on purpose (Colin, Nov 26 2026): a card and a folder are no longer draggable as a whole, only
  // from their grip (teacher/assign-drag-events.ts), so their draggable="true" is gone. It is put back before
  // comparing, so every other byte of the list is still what it was.
  const DRAG = / data-(assess|module)-drag="/g;
  // Added on purpose (Colin, Nov 27 2026): View as Student, in a card's ⋯ menu while the class's Student Page is on
  // (teacher/view-as-student.ts). It is taken out before comparing, so every other byte is still what it was.
  const VIEW_AS =
    /<button type="button" role="menuitem" class="assess-menu-item" data-action="viewAsStudent"[^>]*><svg[^>]*>[\s\S]*?<\/svg><span>View as Student<\/span><\/button>/g;
  // Added on purpose (Colin, Nov 30 2026: "where are the little icons in the menu???"): the grader's menus
  // show a line icon before each item, its words in a name span. Both are taken out before comparing.
  // Added on purpose (Colin, Nov 30 2026: "it should read DEV+"): each level button holds its whole name, its code
  // and, when fine-tuned, "DEV+" (GraderFoot), named by its whole name. All taken out before comparing.
  const LEVEL_WRAP =
    /<span class="lvl-full">([^<]*)<\/span><span class="lvl-short" aria-hidden="true">[^<]*<\/span><span(?: data-form="[a-z]+")? class="lvl-code" aria-hidden="true"(?: data-form="[a-z]+")?>[^<]*<\/span>/g;
  const LEVEL_NAME = /<button (?:title="[^"]*" )?aria-label="[^"]*" (type="button" class="grdl-level)/g;
  const LEVEL_CODE_ON = /(class="grdl-level[^"]*) has-code"/g;
  // Changed on purpose (Colin, Nov 30 2026: "leave it just as the proficiency, and allow the user to see that a minus or
  // plus is highlighted"): the chosen level reads its name alone, its − or + pressed beside it. Its sign is put back
  // from the pressed button before comparing, so every other byte is still what it was.
  const LEVEL_SIGN =
    /(<span class="rsg-level-name">)([A-Za-z]+)(<\/span>)(?=<span class="rsg-mods"[^>]*>(?:(?!rsg-level-name)[\s\S]){0,1500}?class="rsg-mod[^"]* active"[^>]*data-mod="(-?1)")/g;
  const MENU_ICON =
    /<span class="grader-menu-tick grader-menu-ic" aria-hidden="true"><svg[^>]*>[\s\S]*?<\/svg><\/span>/g;
  const MENU_NAME =
    /(<button type="button" class="grader-menu-item grader-(?:print|work-unsubmit)"[^>]*>)<span class="grader-menu-name">([^<]*)<\/span>/g;
  // Added on purpose (Colin, Dec 1 2026: "flip those switches on"): Change Groups, in a card's ⋯ menu now that
  // Work Together is on by default (teacher/team-hooks.ts). It is taken out before comparing, so every other byte
  // of the list is still what it was.
  const CHANGE_GROUPS =
    /<button type="button" role="menuitem" class="assess-menu-item team-menu-change" data-team-act="change"[^>]*><svg[^>]*>[\s\S]*?<\/svg><span>Change Groups<\/span><\/button>/g;
  // Added on purpose (Colin, Dec 1 2026: "Build it", docs/plans/assignments-calendar-plan.md, slice B4): Calendar,
  // in the toolbar's ⋯ menu beside Bulk Edit, now that the calendar is on for every teacher. It is taken out before
  // comparing, so every other byte of the toolbar is still what it was.
  const CALENDAR =
    /<button type="button" role="menuitem" class="assess-menu-item"\s+data-acal="open">[\s\S]*?<\/button>/g;
  // Changed on purpose (Colin, Dec 2 2026: "Assess - Calendar - Bulk Edit", "Keep it in";
  // docs/decisions/2026-12-02-assignments-views-switch.md): the views are a switch after the class picker, and
  // Bulk Edit leaves the ⋯ menu, whose line before Rubrics stays only after Expand All or Collapse All. The switch
  // is taken out, and Bulk Edit and the line put back as they were, before comparing, so every other byte of the
  // toolbar is still what it was.
  const VIEWS = /<div class="seg atb-views" role="tablist" aria-label="View">[\s\S]*?<\/div>/g;
  const MORE_TAIL =
    /(<div class="assess-menu" role="menu" aria-label="More" hidden>(?:(?!<\/div>)[\s\S])*?)(?:<span class="assess-menu-sep" role="separator"><\/span>)?(<button type="button" role="menuitem" class="assess-menu-item" data-action="openRubricBank">)/g;
  // Added on purpose (Colin, Dec 4 2026: "Fix it."): signed in, where the server says the class's Student Page is
  // on, each card holds an empty hidden place for its quiz line while the page asks whether the server keeps
  // quizzes (teacher/quiz-card-line.ts). The place is taken out before comparing, so every other byte of the
  // list is still what it was. A class whose Student Page is off holds no place and is asked nothing.
  const QUIZ_PLACE = /<span data-quiz-line="[^"]*" hidden(?:="")?><\/span>/g;
  const BULK_EDIT =
    '<button type="button" role="menuitem" class="assess-menu-item" data-alv-view="list">' +
    // As the page's HTML is read back: each empty tag closed with " />".
    LINE_ICONS.checklist.replace(/"\/>/g, '" />') +
    '<span>Bulk Edit</span></button><span class="assess-menu-sep" role="separator"></span>';
  // Pin moved on purpose (Dec 23 2026): work with no competency has one comment box, the Overall Comment ("Assignment
  // feedback", 1, Colin, Nov 1 2026). The box under its level sent nothing. It is put back before comparing.
  const OVERALL_CARD = /<section class="grdl-card" tabindex="0" data-tag="overall"[\s\S]*?(?=<\/section>)/g;
  const withNote = card => {
    const id = 'grdl-note-' + JOURNAL + '-overall';
    return (
      card +
      `<label class="grdt-note-label grdl-note-label" for="${id}">Comment (Optional)</label>` +
      `<textarea id="${id}" class="grdt-note" rows="1" data-action-blur="graderTagNote" data-tag="overall"></textarea>`
    );
  };
  const same = now => {
    const stripped = {};
    Object.keys(now).forEach(name => {
      const html = String(now[name])
        .replace(OVERALL_CARD, withNote)
        .replace(LEVEL_SIGN, (m, a, name, b, mod) => a + name + (mod === '1' ? ' +' : ' \u2212') + b)
        .replace(LEVEL_NAME, '<button $1')
        .replace(LEVEL_WRAP, '$1')
        .replace(LEVEL_CODE_ON, '$1"')
        .replace(MENU_ICON, '')
        .replace(MENU_NAME, '$1$2')
        .replace(ADD_WORK, '')
        .replace(NEW_QUIZ, '')
        .replace(VIEW_AS, '')
        .replace(CHANGE_GROUPS, '')
        .replace(CALENDAR, '')
        .replace(VIEWS, '')
        .replace(QUIZ_PLACE, '')
        .replace(MORE_TAIL, (m, head, rubrics) => head + BULK_EDIT + rubrics)
        .replace(PILL, '<span$1</span>')
        .replace(DRAG, ' draggable="true" data-$1-drag="');
      stripped[name] = EMPTY_NEW_MENU.test(html) ? html.replace(EMPTY_NEW_MENU, '').replace(' atb-split', '') : html;
    });
    const packed = pack(stripped);
    expect(Object.keys(packed)).toEqual(Object.keys(before));
    Object.keys(before).forEach(name => expect(packed[name] === before[name], name).toBe(true));
  };

  it('the snapshot covers the list, one student and the dialog, for each way a class shows grades', () => {
    expect(Object.keys(before).length).toBe(26);
    Object.keys(before).forEach(name => {
      if (HASHED.includes(name)) expect(before[name], name).toMatch(/^sha256:[0-9a-f]{64} of \d{5,} characters$/);
      else expect(before[name].length, name).toBeGreaterThan(800);
    });
    // The one-student view changed when a level was clicked.
    expect(before['proficiency › one student, Ben after a level'].length).toBeGreaterThan(60000);
    // No two hashed pictures of different things are the same picture.
    expect(before['proficiency › list, after grading in place']).not.toBe(
      before['proficiency › list, redrawn after grading'],
    );
  });
});

const text = el => (el ? el.textContent.replace(/\s+/g, ' ').trim() : null);
