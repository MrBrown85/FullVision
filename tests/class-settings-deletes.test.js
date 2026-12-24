/**
 * What each delete in Class Settings takes, and everything it leaves (data-api/deletes.ts, mapChanges.ts, saveTerms.ts).
 * Two classes hold every kind of record under the same student ids, and all of both is compared before and after: a delete
 * that takes too much fails here, whatever it took.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readClassMap } from '../data-api/classMap.ts';
import { deleteClass, deleteStudent, hasPhotos } from '../data-api/deletes.ts';
import { withdraw } from '../data-api/enrolment.ts';
import { saveMap } from '../data-api/mapChanges.ts';
import { planTerms, saveTerms } from '../data-api/saveTerms.ts';
import { numberTerms } from '../data-api/termDates.ts';
import { askDeleteSubject } from '../features/class-settings/model/deleting.ts';
import { makeFakeSupabase, settle } from './helpers/fake-supabase.js';

const [ONE, OTHER] = [1, 2].map(n => `d0000000-0000-4000-8000-00000000000${n}`);
const [ANA, BEN] = ['a', 'b'].map(n => `${n}0000000-0000-4000-8000-000000000009`);
const kept = { getSupabase, _useSupabase, showSyncToast };
// By their names here; the server's own ids are of this shape, and one that isn't waits to be named.
const [ENGLISH, SOCIALS, EMPTY, READ, WRITE, MAP] = [1, 2, 3, 4, 5, 6].map(
  n => `c0000000-0000-4000-8000-00000000000${n}`,
);
let server;
const setOnline = online => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online });

const tagOf = id => id.replace(/^c/, 'e');
const section = (id, subject) => ({ id, subject, name: id, color: '#111111', tags: [{ id: tagOf(id), label: id }] });
const each = value => ({ [ANA]: structuredClone(value), [BEN]: structuredClone(value) });
const TERMS = [
  ['Term 1', '2026-09-08', '2026-11-15'],
  ['Term 2', '2026-11-16', '2027-01-31'],
].map(([label, starts_on, ends_on], at) => ({ ordinal: at + 1, label, starts_on, ends_on }));

/** One class with every kind of record for both students. */
function seed(cid) {
  const score = (tagId, value) => ({ id: tagId + value, assessmentId: 'a1', tagId, score: value });
  Object.assign(_cache.students, { [cid]: [ANA, BEN].map(id => ({ id, firstName: id[0], lastName: 'Osei' })) });
  _cache.assessments[cid] = [
    { id: 'a1', title: 'Lab', pairs: [[ANA, BEN]] },
    { id: 'a2', title: 'Essay', excludedStudents: [ANA] },
  ];
  _cache.scores[cid] = each([score(tagOf(READ), 3), score(tagOf(MAP), 4)]);
  _cache.overrides[cid] = each({ [READ]: { level: 4 } });
  _cache.notes[cid] = each([{ id: 'n', text: 'A note' }]);
  _cache.goals[cid] = each({ [READ]: 'A goal' });
  _cache.reflections[cid] = each({ [READ]: { text: 'A reflection' } });
  _cache.observations[cid] = each([{ id: 'o', text: 'Seen' }]);
  _cache.flags[cid] = each(true);
  _cache.termRatings[cid] = each({ 'term-1': { narrative: 'One' }, 'term-2': { narrative: 'Two' } });
  _cache.statuses[cid] = { [`${ANA}:a2`]: 'LATE', [`${BEN}:a2`]: 'NS' };
  _cache.courseConfigs[cid] = { calcMethod: 'average', reportingTerms: structuredClone(TERMS) };
  _cache.learningMaps[cid] = {
    subjects: [
      { id: ENGLISH, name: 'English' },
      { id: SOCIALS, name: 'Socials' },
      { id: EMPTY, name: 'Empty' },
    ],
    competencyGroups: [],
    sections: [section(READ, ENGLISH), section(WRITE, ENGLISH), section(MAP, SOCIALS)],
    _customized: true,
    _version: 1,
    _flatVersion: 2,
  };
  _rememberServerState('learningMaps', cid, _cache.learningMaps[cid]);
  _rememberServerState('students', cid, _cache.students[cid]);
  _rememberServerState('courseConfigs', cid, _cache.courseConfigs[cid]);
  localStorage.setItem('gb-reflection-draft-' + cid, '"kept"');
}

const FIELDS = [
  ...['students', 'assessments', 'scores', 'overrides', 'notes', 'goals', 'reflections', 'observations', 'flags'],
  ...['termRatings', 'statuses', 'courseConfigs', 'learningMaps'],
];
/** All a class holds on this device. */
const allOf = cid =>
  structuredClone({
    ...Object.fromEntries(FIELDS.map(field => [field, _cache[field][cid]])),
    course: COURSES[cid],
    withdrawn: getWithdrawnStudents(cid).map(({ student }) => student.id),
    removed: getRemovedSections(cid).map(row => row.section.id),
    draft: localStorage.getItem('gb-reflection-draft-' + cid),
  });
const sent = () =>
  server.calls
    .map(({ name, params: { p_idempotency_key: _, ...params } }) => [name, params])
    .filter(([name]) => /delete|remove|withdraw/.test(name));

beforeEach(() => {
  localStorage.clear();
  server = makeFakeSupabase();
  globalThis.getSupabase = () => server;
  globalThis.showSyncToast = () => {}; // today's page draws it; the new one has none
  _useSupabase = true;
  _supabaseDegraded = false;
  _teacherId = 'teacher-uuid';
  _serverState = {};
  setOnline(true);
  _learningMapSaveQueue = {};
  _learningMapIdRemap = {};
  window.v2Queue.clear();
  saveCourses({ [ONE]: { id: ONE, name: 'Humanities 8' }, [OTHER]: { id: OTHER, name: 'Science 8' } });
  setActiveCourse(OTHER);
  for (const cid of [ONE, OTHER]) {
    seed(cid);
    _classLoads[cid] = true;
    _classFresh[cid] = true;
  }
  clearProfCache();
  server.calls.length = 0;
});
afterEach(async () => {
  window.v2Queue.clear();
  await settle(5);
  vi.restoreAllMocks();
  for (const cid of [ONE, OTHER]) for (const field of FIELDS) delete _cache[field][cid];
  globalThis.getSupabase = kept.getSupabase;
  _useSupabase = kept._useSupabase;
  globalThis.showSyncToast = kept.showSyncToast;
});

describe('Delete Class', () => {
  it('takes an archived class and all it holds here, and nothing of another (P15, P18, P20)', async () => {
    COURSES[ONE].archived = true;
    const other = allOf(OTHER);
    expect(await deleteClass(ONE)).toBe(true);
    expect(sent()).toEqual([['delete_course', { p_course_id: ONE }]]);
    expect(COURSES[ONE]).toBeUndefined();
    for (const field of FIELDS) expect([field, _cache[field][ONE]]).toEqual([field, undefined]);
    expect(Object.keys(localStorage).filter(key => key.includes(ONE))).toEqual([]);
    expect(allOf(OTHER)).toEqual(other);
  });

  it('refuses a class in use, and leaves everything when the server says no (P15, P19)', async () => {
    const all = [allOf(ONE), allOf(OTHER)];
    expect(await deleteClass(ONE)).toBe(false);
    expect(sent()).toEqual([]);
    expect([allOf(ONE), allOf(OTHER)]).toEqual(all);
    COURSES[ONE].archived = true;
    const archived = allOf(ONE);
    server.on('delete_course', () => ({ data: null, error: { code: '42501', message: 'no' } }));
    expect(await deleteClass(ONE)).toBe(false);
    expect(allOf(ONE)).toEqual(archived);
  });
});

describe('Delete Permanently', () => {
  it('takes one withdrawn student from this class, and no one and nothing else (E7, E8)', async () => {
    withdraw(ONE, ANA);
    await vi.waitFor(() => expect(sent()).toEqual([['withdraw_student', { p_enrollment_id: ANA }]]));
    server.calls.length = 0;
    const [before, other] = [allOf(ONE), allOf(OTHER)];
    expect(deleteStudent(ONE, ANA)).toBe(true);
    await vi.waitFor(() => expect(sent()).toEqual([['delete_withdrawn_student', { p_enrollment_id: ANA }]]));
    const [lab, essay] = before.assessments;
    expect(allOf(ONE)).toEqual({
      ...before,
      withdrawn: [],
      // They leave the pairs and exclusions; the pieces stay.
      assessments: [
        { ...lab, pairs: [[BEN]] },
        { id: essay.id, title: essay.title },
      ],
    });
    expect(before.scores[BEN]).toHaveLength(2);
    expect(allOf(OTHER)).toEqual(other);
  });

  it('refuses a student who is still in the class (E7)', () => {
    const before = allOf(ONE);
    expect(deleteStudent(ONE, BEN)).toBe(false);
    expect(allOf(ONE)).toEqual(before);
    expect(sent()).toEqual([]);
  });
});

it('warns of photos whenever it can’t tell that there are none (E9, P17)', async () => {
  _cache.courseConfigs[ONE].student_page_enabled = true;
  _serverStudentPage[ONE] = true;
  server.on('list_course_submissions_since', ({ p_course_id: cid }) =>
    cid === ONE
      ? { data: null, error: { code: '57014', message: 'slow' } }
      : { data: { submissions: [] }, error: null },
  );
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  expect(await hasPhotos(ONE, null)).toBe(true);
  expect(await hasPhotos(OTHER, null)).toBe(false);
  delete _serverStudentPage[ONE];
});

describe('Delete Subject', () => {
  const ask = subject => askDeleteSubject(ONE, 'here', readClassMap(ONE), subject);
  const shown = () => readClassMap(ONE).subjects.flatMap(({ id, isGone }) => (isGone ? [] : id));

  it('takes its competencies out and keeps every score on them (Colin, Dec 23 2026: decision 5)', async () => {
    const { question, change } = ask(ENGLISH);
    expect(question.words[0]).toBe('This deletes English and its 2 competencies.');
    expect(question.words.at(-1)).toBe('Their scores are kept, so Re-link can put them back.');
    const [before, other] = [allOf(ONE), allOf(OTHER)];
    expect(saveMap(ONE, [change])).toBe(true);
    await vi.waitFor(() => expect(sent()).toHaveLength(2));
    // Never delete_subject: the server erases the scores of all that is under one.
    expect(sent()).toEqual([READ, WRITE].map(id => ['remove_section', { p_id: id }]));
    const { learningMaps, removed, ...rest } = allOf(ONE);
    const { learningMaps: was, removed: none, ...restBefore } = before;
    expect(rest).toEqual(restBefore);
    expect([none, removed.sort()]).toEqual([[], [READ, WRITE]]);
    expect(learningMaps.sections.map(({ id }) => id)).toEqual([MAP]);
    expect(learningMaps.subjects).toEqual(was.subjects);
    expect(shown()).toEqual([SOCIALS, EMPTY]);
    expect(allOf(OTHER)).toEqual(other);
  });

  it('comes back whole when its competencies are put back', () => {
    const scores = structuredClone(_cache.scores[ONE]);
    saveMap(ONE, [ask(ENGLISH).change]);
    saveMap(ONE, [{ kind: 'put back', ids: [READ, WRITE] }]);
    expect(shown()).toEqual([ENGLISH, SOCIALS, EMPTY]);
    expect(_cache.scores[ONE]).toEqual(scores);
  });

  it('deletes one on the server only when nothing was ever under it', async () => {
    saveMap(ONE, [ask(ENGLISH).change]);
    expect(saveMap(ONE, [{ kind: 'drop subject', id: ENGLISH }])).toBe(false);
    expect(saveMap(ONE, [{ kind: 'drop subject', id: SOCIALS }])).toBe(false);
    expect(ask(EMPTY)).toBeNull();
    expect(saveMap(ONE, [{ kind: 'drop subject', id: EMPTY }])).toBe(true);
    await vi.waitFor(() => expect(sent().filter(([name]) => name === 'delete_subject')).toHaveLength(1));
    expect(sent().find(([name]) => name === 'delete_subject')[1]).toEqual({ p_id: EMPTY });
  });
});

it('a term removed takes its dates and no report, score or student (X14)', async () => {
  const [before, other] = [allOf(ONE), allOf(OTHER)];
  const first = numberTerms([{ number: 1, name: 'Term 1', starts: '2026-09-08', ends: '2026-11-15' }]);
  const plan = await planTerms(ONE, first, []);
  expect(saveTerms(plan).saved).toEqual([ONE]);
  const { courseConfigs, ...rest } = allOf(ONE);
  const { courseConfigs: was, ...restBefore } = before;
  expect(rest).toEqual(restBefore);
  expect(rest.termRatings[ANA]['term-2']).toEqual({ narrative: 'Two' });
  expect(courseConfigs).toEqual({ ...was, reportingTerms: [TERMS[0]] });
  expect(sent()).toEqual([]);
  expect(allOf(OTHER)).toEqual(other);
});
