/**
 * The new Grader's side for the student's work (data-api/studentWork.ts, features/grader/model/studentWork.ts) against
 * today's Grader, opened on the same made-up class: the same pages in the same order, the same chips, line and note. It
 * goes when today's Grader does. Then a signed-in class, where the work comes from a server: what each student is shown
 * before it has come, when it doesn't, and when it comes too late.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { noteChoice } from '../data-api/changes.ts';
import { lookForHandIns, openPicture, readStudentWork, whatIsIn } from '../data-api/studentWork.ts';
import { openWriting } from '../data-api/writing.ts';
import { readGrader } from '../features/grader/model/grader.ts';
import { openOn } from '../features/grader/model/queue.ts';
import { settle } from './helpers/fake-supabase.js';
import { clearClass, closePages, openGrader, seedClass, signIn, U } from './helpers/pin-save-paths.js';

const NAMES = ['Ana Avila', 'Bo Bell', 'Cy Cole', 'Dee Dunn', 'Eva Ernst', 'Flo Fry', 'Gus Gray'];
let made = 0;
let cid, piece, who;
/** Today's Grader opens on a page of its own, which puts the class away first. */
let again;

/** A class of its own for each test, so nothing drawn or read for one is there for the next. */
function newClass(more = {}, marked = {}) {
  made += 1000;
  [cid, piece] = [U(made), U(made + 1)];
  who = NAMES.map((_, at) => U(made + 101 + at));
  const students = NAMES.map((name, at) => {
    const [firstName, lastName] = name.split(' ');
    return { id: who[at], firstName, lastName };
  });
  const work = {
    id: piece,
    title: 'Essay',
    tagIds: [U(made + 41)],
    date: '2026-10-20',
    dueDate: '2026-10-30',
    ...more,
  };
  const sections = [{ id: U(made + 51), name: 'Ideas', tags: [{ id: U(made + 41), label: 'Ideas', text: 'Ideas' }] }];
  const statuses = Object.fromEntries(Object.entries(marked).map(([at, code]) => [`${who[at]}:${piece}`, code]));
  again = () =>
    seedClass(cid, {
      statuses,
      students,
      learningMaps: { subjects: [], sections, _customized: true, _version: 1, _flatVersion: 2 },
      assessments: [work],
      courseConfigs: { student_page_enabled: true, return_grades: 'on_return' },
    });
  again();
}

function sent(at, pages, more = {}) {
  const id = U(made + 201 + at);
  const files = Array.from({ length: pages }, (_, n) => {
    const file = U(made + 301 + at * 10 + n);
    const path = [cid, piece, who[at], id, file].join('/');
    // Not in their order: the page's own number says it.
    return {
      id: file,
      page: pages - n,
      path: `${path}.jpg`,
      thumb_path: `${path}-thumb.jpg`,
      width: 1500,
      height: 2000,
    };
  });
  const when = '2026-10-29T20:41:00Z';
  return {
    ...{ id, assessment_id: piece, enrollment_id: who[at], version: 1, state: 'sent', sent_by: 'student' },
    ...{ on_paper: false, is_late: false, note: null, sent_at: when, created_at: when, files, ...more },
  };
}

function keepWork(submissions, settings = {}, course = { send_work: true }) {
  const assessments = [{ id: piece, students_send: 'photos', ...settings }];
  const [seed, keep] = [again, () => saveDemoStudentWork(cid, { course, assessments, submissions })];
  keep();
  again = () => (seed(), keep());
}

const rebuilt = at =>
  readGrader(
    openOn({ classId: cid, assessmentId: piece, studentId: who[at], order: [], byGroup: false, opened: null }, who[at]),
  );

/** What the new one says, then what today's does. */
function both(at) {
  const { work } = rebuilt(at);
  const ours = work && {
    chip: work.chip.words,
    // Both name one thing, and it is Handed In (docs/plans/grader-parity.md, Not Carried Over).
    line: work.chip.line.replace(/^Handed In (?!on)/, 'Submitted ').replace('Handed In on Paper', 'Handed in on paper'),
    late: work.late,
    pages: work.pages.map(({ id }) => id),
    note: work.note ? [work.note.title, work.note.text] : [],
  };
  const page = openGrader(again, cid, piece, who[at]);
  const text = part => page.querySelector(part)?.textContent ?? '';
  const todays = page.querySelector('.grader-dialog.has-work') && {
    chip: text('.grader-work-what'),
    line: page.querySelector('.grader-work-what').getAttribute('aria-label'),
    late: text('.grader-work-line .is-late'),
    pages: [...page.querySelectorAll('.grader-work-surface')].map(each => each.dataset.fileId),
    note: [...page.querySelectorAll('.grader-work-note > *')].map(each => each.textContent),
  };
  closePages();
  return [ours, todays];
}
const isTheSame = at => {
  const [ours, todays] = both(at);
  expect(ours, NAMES[at]).toEqual(todays);
  return ours;
};

let wasDemo;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-05T19:00:00Z'));
  wasDemo = window.isDemoMode;
  window.isDemoMode = () => true;
  localStorage.clear();
});
afterEach(() => {
  closePages();
  clearClass(cid);
  window.isDemoMode = wasDemo;
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('shows each student what today’s does: pages, chips, late, the line and the note (B4 to B6, B8, B10, D1, D22)', () => {
  newClass({}, { 5: 'EXC', 6: 'NS' });
  keepWork([
    sent(0, 3, { note: 'I spent the most time on the letter.' }),
    sent(1, 1, { sent_by: 'teacher' }),
    sent(2, 0, { on_paper: true }),
    // An evening: Oct 30 where the class is, and Oct 31 by the server's clock.
    sent(3, 1, { sent_at: '2026-10-31T03:41:00Z' }),
    sent(6, 1, { sent_at: '2026-11-02T20:00:00Z' }),
  ]);
  expect(isTheSame(0)).toMatchObject({ chip: 'Handed In Oct 29', late: '', pages: { length: 3 } });
  expect(isTheSame(1).chip).toBe('Added by You Oct 29');
  expect(isTheSame(2).chip).toBe('Handed In on Paper');
  expect(isTheSame(3)).toMatchObject({ chip: 'Handed In Oct 30', late: '' });
  expect(isTheSame(4)).toMatchObject({ chip: 'Not In', line: 'Not In · 6 days late', late: '6 Days Late' });
  expect(isTheSame(5)).toMatchObject({ chip: 'Excused', late: '' });
  expect(isTheSame(6)).toMatchObject({ chip: 'Handed In Nov 2', late: 'Late' });
});

it('shows a group’s work together, by who sent it first (B7)', () => {
  newClass({ collaboration: 'group', groups: [[U(made + 1101), U(made + 1102), U(made + 1103)]] });
  keepWork([sent(1, 2, { note: 'Ours.' }), sent(2, 1, { sent_at: '2026-10-28T20:00:00Z' })], { group_work: 'group' });
  const ours = isTheSame(0);
  expect(ours).toMatchObject({
    chip: 'Sent by Cy C. Oct 28',
    pages: { length: 3 },
    note: ['Bo’s Note, Sent for the Group', 'Ours.'],
  });
  expect(isTheSame(3).chip).toBe('Not In');
});

it('shows the second hand-in in place of the first, and a revision in its own words (B8, B9, F16 but looking back)', () => {
  newClass();
  const [first, second] = [sent(0, 2), { ...sent(0, 1), id: U(made + 401), version: 2 }];
  second.files = [{ ...second.files[0], id: U(made + 402) }];
  second.sent_at = '2026-11-03T20:00:00Z';
  // In either order: the version says which is newer.
  for (const kept of [
    [first, second],
    [second, first],
  ]) {
    keepWork(kept);
    expect(isTheSame(0)).toMatchObject({ chip: 'Handed In Nov 3', late: 'Late', pages: [U(made + 402)] });
  }

  newClass();
  keepWork([sent(0, 2)]);
  const asked = {
    assessment_id: piece,
    enrollment_id: who[0],
    what_to_fix: 'The ending.',
    created_at: '2026-11-01T20:00:00Z',
  };
  const page = { path: 'cell-lab-cece-1.jpg', thumb_path: 'cell-lab-cece-1-thumb.jpg' };
  const keep = again;
  again = () => {
    keep();
    expect(saveDemoRevisions(cid, [asked])).toBe(true);
    expect(sendStudentRevision(cid, who[0], piece, [page], null, who[0])).toMatchObject({ ok: true });
  };
  again();
  const [ours] = both(0);
  expect(ours).toMatchObject({ chip: 'Revised Nov 5', late: '', pages: { length: 1 } });
  // The page's id is made afresh for today's, so only its words are held to it.
  const [mine, todays] = both(0);
  expect({ ...mine, pages: 1 }).toEqual({ ...todays, pages: 1 });
  expect(mine.line).toBe('Revised Nov 5, 12:00 pm · 1 new page');
});

it('says the day and the hour by the class’s clock, whatever the computer’s is', () => {
  const zone = process.env.TZ;
  process.env.TZ = 'Asia/Tokyo';
  try {
    // 11:30 pm in Vancouver is the next afternoon here: the computer's clock did change.
    const night = '2026-10-31T06:30:00Z';
    expect(new Date(night).getHours()).toBe(15);
    newClass();
    const lineFor = sent_at => (keepWork([sent(0, 1, { sent_at })]), rebuilt(0).work.chip.line);
    expect(lineFor(night)).toContain('Oct 30, 11:30 pm');
    // BC's clocks went ahead on Mar 8, and have stayed there: in December too it is 7 hours behind.
    expect(lineFor('2026-03-08T10:30:00Z')).toContain('Mar 8, 2026, 3:30 am');
    expect(lineFor('2026-12-23T20:00:00Z')).toContain('Dec 23, 1:00 pm');
    // A class with a zone of its own, on the day its clocks went back.
    COURSES[cid].timezone = 'America/Toronto';
    noteChoice();
    expect(lineFor('2026-11-01T05:30:00Z')).toContain('Nov 1, 1:30 am');
    expect(lineFor('2026-11-01T07:30:00Z')).toContain('Nov 1, 2:30 am');
  } finally {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  }
});

it('has the side only where today’s does (A6, A7 but a draft)', () => {
  newClass();
  keepWork([], { students_send: 'nothing' });
  expect(isTheSame(0)).toBe(null);
  keepWork([sent(1, 1)], { students_send: 'nothing' });
  expect(isTheSame(0).chip).toBe('Not In');
  keepWork([sent(1, 1)], {}, { send_work: false });
  expect(isTheSame(1).chip).toBe('Handed In Oct 29');
  newClass({ scoreMode: 'dibels', evidenceType: 'dibels' });
  keepWork([]);
  expect(rebuilt(0).work).toBe(null);
});

/** A signed-in class, whose list of work the test answers. `came` is told as each picture is asked for. */
function signedIn(answer, more = {}) {
  window.isDemoMode = () => false;
  newClass(more);
  serverSaysPage(cid, true);
  delete _workRead[cid];
  _workCourseRow[cid] = { send_work: true };
  const session = signIn();
  session.fake.on('list_course_submissions_since', answer);
  session.fake.on('get_submission_writing', ({ p_submission_id }) => ({
    data: { body: { v: 1, blocks: [{ t: 'p', c: [{ x: `by ${p_submission_id}` }] }] } },
    error: null,
  }));
  session.fake.storage = {
    from: () => ({
      createSignedUrl: async path => ({ data: { signedUrl: `https://store.example/${path}` }, error: null }),
    }),
  };
  return session;
}
const serverSaysPage = (id, isOn) => _setServerStudentPage(id, isOn);
const list = submissions => ({
  data: {
    course: { send_work: true },
    assessments: [{ id: piece, students_send: 'photos' }],
    submissions,
    version: null,
  },
  error: null,
});
const cellOf = at => ({ classId: cid, assessmentId: piece, studentId: who[at] });

it('says the work is coming, then that it didn’t load, and Not In only once the list is here', async () => {
  const answers = [];
  const session = signedIn(() => new Promise(give => answers.push(give)));
  try {
    expect(rebuilt(0).work).toMatchObject({ load: 'reading', chip: null, late: '' });
    lookForHandIns(cid);
    await settle();
    answers[0]({ data: null, error: { message: 'offline' } });
    await settle();
    expect(rebuilt(0).work).toMatchObject({ load: 'failed', chip: null, late: '', offersAgain: true });
    lookForHandIns(cid);
    expect(rebuilt(0).work.load).toBe('reading');
    await settle();
    answers[1](list([sent(1, 1)]));
    await settle();
    expect(rebuilt(0).work).toMatchObject({
      load: 'ready',
      chip: { words: 'Not In' },
      add: { setTo: expect.any(String) },
    });
    expect(rebuilt(1).work.pages).toHaveLength(1);
    expect(rebuilt(0).workFailed).toBe('');
    // Signed in, and the server can't be reached at all: what is not in the list may still be there.
    _useSupabase = false;
    lookForHandIns(cid);
    expect(rebuilt(0).work).toMatchObject({ load: 'failed', chip: null });
    // Opened that way, the class can't even say whether it takes work.
    delete _workCourseRow[cid];
    noteChoice();
    expect(rebuilt(0).work).toMatchObject({ load: 'failed', chip: null });
    expect(rebuilt(0).work.said).toBe('Work Didn’t Load');
    // Send Work is off, and a teacher may have added work all the same.
    _workCourseRow[cid] = { send_work: false };
    noteChoice();
    expect(rebuilt(0)).toMatchObject({ work: null, workFailed: 'Work Didn’t Load' });
  } finally {
    session.signOut();
  }
});

it('opens a picture or a writing only for its own student, and drops one that is no longer theirs (D20)', async () => {
  const [ana, bo] = [0, 1];
  let submissions = [];
  const session = signedIn(() => list(submissions));
  const [asked, gone] = [[], []];
  vi.stubGlobal('fetch', address => new Promise(come => asked.push({ address, come })));
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:${asked.length}`);
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(address => gone.push(address));
  const arrive = () => asked.at(-1).come({ ok: true, blob: async () => new Blob(['picture']) });
  try {
    const hers = sent(ana, 1);
    // A list that has Bo's page under Ana's name: its own address says whose it is.
    const mixed = { ...hers, files: [...hers.files, ...sent(bo, 1).files] };
    submissions = [mixed, sent(bo, 1, { files: [], writing: { chars: 5, start: 'words' } })];
    lookForHandIns(cid);
    await settle();
    const [page, his] = mixed.files.map(({ id }) => id);

    const opened = openPicture(cellOf(ana), page, 'page');
    await settle();
    expect(asked.at(-1).address).toContain(who[ana]);
    arrive();
    expect(await opened).toBe('blob:1');

    expect(await openPicture(cellOf(bo), page, 'page')).toBe(null);
    expect(await openPicture(cellOf(ana), his, 'page')).toBe(null);
    expect(asked).toHaveLength(1);
    const writing = submissions[1].id;
    expect(await openWriting(cellOf(ana), writing)).toBe(null);
    expect((await openWriting(cellOf(bo), writing)).blocks[0].lines[0].runs[0].text).toBe(`by ${writing}`);

    // Taken back while its picture is on the way.
    const late = openPicture(cellOf(ana), page, 'page');
    await settle();
    [submissions, _workRead[cid].at] = [[], 1];
    lookForHandIns(cid);
    await settle();
    arrive();
    expect(await late).toBe(null);
    expect(gone).toEqual(['blob:2']);
  } finally {
    session.signOut();
  }
});

/** What a student recorded, or a link in its place, kept as today's app keeps it in Demo Mode. */
const keepRecording = (at, rec) =>
  localStorage.setItem(
    `gb-student-recordings-${cid}`,
    JSON.stringify({ v: 1, items: [{ aid: piece, sid: who[at], rec: { status: 'sent', parts: [], ...rec } }] }),
  );

it('never says Not In over a recording or a link that is in, though the piece takes none now', () => {
  newClass({ collaboration: 'group', groups: [[U(made + 1101), U(made + 1102)]] });
  for (const rec of [{ parts: [{ id: 'one' }] }, { link: { url: 'https://example.com', at: '' } }]) {
    keepWork([], { takes_recording: false, takes_link: false });
    keepRecording(0, rec);
    noteChoice();
    expect(rebuilt(0).work).toMatchObject({ chip: null, late: '' });
    expect(rebuilt(0).work.said).toContain('Recordings aren’t here yet.');
    expect(rebuilt(2).work.chip.words).toBe('Not In');
    // One hand-in for the group is every member's.
    keepWork([], { takes_recording: false, group_work: 'group' });
    noteChoice();
    expect(rebuilt(1).work.chip).toBe(null);
  }
});

it('says nothing was handed in, and not over a recording, where the piece takes no work', () => {
  newClass();
  keepWork([], {}, { send_work: false });
  keepRecording(0, { parts: [{ id: 'one' }] });
  noteChoice();
  expect(readStudentWork(cid, who[0], piece)).toBe(null);
  expect(rebuilt(0).noWork).toContain('Recordings aren’t here yet.');
  expect(rebuilt(1).noWork).toBe('Nothing handed in.');
});

it.each(['reading', 'failed'])('doesn’t know what is in while the list is %s', async load => {
  const session = signedIn(() =>
    load === 'reading' ? new Promise(() => {}) : { data: null, error: { message: 'no' } },
  );
  try {
    lookForHandIns(cid);
    await settle();
    expect(readStudentWork(cid, who[0], piece).load).toBe(load);
    expect(whatIsIn({ classId: cid, studentId: who[0], assessmentId: piece })).toBe('unknown');
  } finally {
    session.signOut();
    clearClass(cid);
  }
});

it('has no work for a draft while the list of work is coming: it takes none', () => {
  for (const isDraft of [false, true]) {
    const session = signedIn(() => new Promise(() => {}), { isDraft });
    try {
      expect(readStudentWork(cid, who[0], piece)?.load).toBe(isDraft ? undefined : 'reading');
    } finally {
      session.signOut();
      clearClass(cid);
    }
  }
});
