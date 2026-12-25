/**
 * What Class Settings saves, on Demo Mode's class: a class list changes only the students it names and takes nothing off
 * them, a grading choice is counted before it is saved, and what students see changes only for those picked.
 */
import { CID, setStyle, useDemoClass } from './helpers/demo-class.js';
import { signIn } from './helpers/pin-save-paths.js';
import { expect, it, vi } from 'vitest';
import { noteChoice } from '../data-api/changes.ts';
import { readGradingSetup, saveSetup } from '../data-api/gradingSetup.ts';
import { saveImport } from '../data-api/importRoster.ts';
import { askForOptions, changeStudents, readPageStudents } from '../data-api/pageStudents.ts';
import { changePage } from '../data-api/pageSwitches.ts';
import { readSent } from '../data-api/reflectAnswers.ts';
import { saveStudentDetails } from '../data-api/classStudents.ts';
import { askSetup } from '../features/class-settings/model/grading.ts';
import { changeCategory, editPercent } from '../features/class-settings/model/percentDraft.ts';
import { askPercent } from '../features/class-settings/model/percentWords.ts';

useDemoClass();
const students = () => JSON.parse(JSON.stringify(getStudents(CID)));

it('an imported class list changes only the student it names, and keeps their designations (G15 G17)', () => {
  const [first, ...rest] = students();
  saveStudents(CID, [{ ...first, designations: ['G'] }, ...rest]);
  const was = students();
  const one = was.find(({ id }) => id === first.id);
  saveImport(CID, {
    added: [],
    changed: [{ id: one.id, details: { number: '777' }, codes: ['ELL'] }],
    withdrawn: [],
    returned: [],
  });
  const now = students();
  expect(now.find(({ id }) => id === one.id)).toMatchObject({
    firstName: one.firstName,
    studentNumber: '777',
    designations: ['G', 'ELL'],
  });
  expect(now.filter(({ id }) => id !== one.id)).toEqual(was.filter(({ id }) => id !== one.id));
});

it('Edit Student keeps what its box doesn’t show, and every other student', () => {
  const [one, ...others] = students();
  saveStudents(CID, [{ ...one, email: 'kept' }, ...others]);
  const details = { firstName: 'Zed', lastName: 'Test', preferred: '', pronouns: '', number: '', born: '', codes: [] };
  expect(saveStudentDetails(CID, one.id, details)).toBeNull();
  const [now, ...rest] = students().sort((a, b) => Number(b.id === one.id) - Number(a.id === one.id));
  expect(now).toMatchObject({ id: one.id, firstName: 'Zed', email: 'kept' });
  expect(rest).toEqual(others);
});

it('asks before a new calculation method moves a grade, with the count it then moves, and saves it (S10 S12)', () => {
  const levels = () => getStudents(CID).map(({ id }) => formatLevel(CID, getOverallProficiency(CID, id)));
  const { method } = readGradingSetup(CID);
  const to = method === 'highest' ? 'average' : 'highest';
  const before = levels();
  const { calcMethod: _was, ...others } = getCourseConfig(CID);
  const question = askSetup(CID, { method: to });
  expect(levels()).toEqual(before);
  expect(saveSetup(CID, { method: to })).toBe(true);
  noteChoice();
  const moved = levels().filter((level, at) => level !== before[at]).length;
  expect(moved).toBeGreaterThan(0);
  expect(question.words[0]).toContain(`for ${moved} of your ${before.length} students`);
  expect([readGradingSetup(CID).method, COURSES[CID].calcMethod]).toEqual([to, to]);
  expect(getCourseConfig(CID)).toEqual({ ...others, calcMethod: to });
});

it('hides an overall grade from the student picked and nobody else (H19 J4)', async () => {
  await askForOptions(CID);
  const hidden = () => readPageStudents(CID).flatMap(({ id, grade }) => (grade === 'hide' ? id : []));
  const was = hidden();
  const { id } = readPageStudents(CID).find(({ grade }) => grade !== 'hide');
  changeStudents(CID, [id], { grade: 'hide' });
  await vi.waitFor(() => expect(hidden().length).toBeGreaterThan(was.length));
  expect(hidden().sort()).toEqual([...was, id].sort());
});

it('never says a class holds its grades back when the server didn’t (H6)', async () => {
  const server = signIn();
  window.isDemoMode = () => false;
  try {
    expect(await changePage(CID, { returns: 'on_return' })).toBe(false);
  } finally {
    server.signOut();
  }
});

it('puts each answer under the student who gave it (N3)', () => {
  let read = 0;
  for (const { id } of Questionnaires.list(CID)) {
    const answers = StudentVoice.responses(CID, id);
    for (const sent of readSent(CID, id)) {
      read++;
      const own = answers[sent.studentId];
      expect(sent.at).toBe(own.submitted_at);
      for (const [question, { words }] of sent.answers)
        if (own.answers[question].text) expect(words).toBe(own.answers[question].text.trim());
    }
  }
  expect(read).toBeGreaterThan(3);
});

it('a changed Calculation names the term that has ended, and its button is Change (U28)', () => {
  setStyle('both');
  saveReportingTerms(CID, [{ ordinal: 1, label: 'Fall', starts_on: '2020-01-01', ends_on: '2020-02-01' }]);
  noteChoice();
  const draft = editPercent(CID);
  const [first, second] = draft.categories;
  const asked = change => askPercent(CID, { ...draft, categories: change });
  const flipped = draft.categories.map(each => ({ ...each, mode: each.mode === 'points' ? 'percent' : 'points' }));
  expect(asked(flipped)).toMatchObject({ title: 'Change the Course %?', yes: 'Change' });
  expect(asked(flipped).words.join()).toContain('including Fall, which has already ended');
  const weights = changeCategory(changeCategory(draft, first.id, { weight: 90 }), second.id, { weight: 5 });
  expect(askPercent(CID, weights)).toMatchObject({ yes: 'Save' });
});
