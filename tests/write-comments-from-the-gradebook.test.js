/**
 * The new Write Comments on real made-up classes (tests/helpers/comment-engine-classes.js), read and saved through the
 * data layer itself: what each box says of a student is the gradebook's, as of the open report's last day, and what the
 * teacher does is in the stored comment afterwards. What Generate writes is tests/comment-generated-same-as-today.test.js.
 */
import './setup.js';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { noteChoice } from '../data-api/changes.ts';
import { loadCommentEngine } from '../data-api/commentEngine.ts';
import { readAttendance, readSavedComment } from '../data-api/commentSaved.ts';
import {
  approve,
  changeSentence,
  generate,
  keepAsIs,
  rate,
  say,
  sayClassLine,
  setAttendance,
  takeNewSentence,
  writeSentence,
} from '../features/reporting/model/act.ts';
import { basisSwitch, chooseBasis } from '../features/reporting/model/basis.ts';
import { boxView } from '../features/reporting/model/boxes.ts';
import { readChecked, stopsApproval } from '../features/reporting/model/checks.ts';
import {
  addForClass,
  hasLine,
  languageMenu,
  pickForStudent,
  saveForClass,
  supportMenu,
  tickForClass,
} from '../features/reporting/model/classLines.ts';
import { readDesk } from '../features/reporting/model/desk.ts';
import { sheetOf } from '../features/reporting/model/lines.ts';
import { skillsPanel } from '../features/reporting/model/panels.ts';
import { dropClasses, seedClasses, TODAY } from './helpers/comment-engine-classes.js';

const [PROF, LETTER, BOTH] = ['engine-prof', 'engine-letter', 'engine-both'];
const wasToday = globalThis.courseToday;

beforeAll(async () => {
  vi.useFakeTimers({ now: new Date(`${TODAY}T19:00:00Z`), toFake: ['Date'] });
  await loadCommentEngine();
});
beforeEach(() => {
  localStorage.clear();
  seedClasses();
  noteChoice();
});
afterAll(() => {
  dropClasses();
  vi.useRealTimers();
  globalThis.courseToday = wasToday;
});

const at = (classId, who, report = 2) => ({ classId, studentId: `${classId}-${who}`, report });
const box = (place, key) => boxView(sheetOf(readDesk(place)), key);
const words = place => readSavedComment(place).words;
/** What the gradebook has stored, not what the page says. */
const stored = ({ classId, studentId, report }) => _cache.termRatings[classId][studentId][`term-${report}`];
const setMark = (classId, who, i, score) => {
  const mark = _cache.scores[classId][`${classId}-${who}`].find(({ assessmentId }) => assessmentId === `a${i}`);
  mark.score = score;
  clearProfCache();
  noteChoice();
};

it('the boxes read the year up to the open report’s last day, as the class shows grades (A13 B6 G1 G12 G21 J1)', () => {
  const said = report => {
    const [own] = box(at(LETTER, 'Chris', report), 'grade').facts;
    return [own.value, own.chips[0].text, box(at(LETTER, 'Chris', report), 'missing').facts[0].chips[0].text];
  };
  expect(said(1)).toEqual(['B · 74%', '5 of 6 handed in', '1 of 6']);
  expect(said(2)).toEqual(['C- · 57%', '9 of 12 handed in', '3 of 12']);
  expect(box(at(PROF, 'Noor'), 'grade').head).toBe('3.2');
  expect(box(at(BOTH, 'Noor'), 'grade').head).toBe('3.2 · B 83%');
  const skills = box(at(LETTER, 'Chris'), 'strength').facts;
  expect(skills.map(({ name, value, chips }) => [name, value, ...chips.map(({ text }) => text)])).toEqual([
    ['Evidence', '88%', '2 pieces'],
    ['Significance', '75%', 'Down From 100%', '2 pieces'],
    ['Cause and Consequence', '63%', 'Down From 88%', '3 pieces'],
    ['Perspective', '63%', 'Down From 75%', '2 pieces'],
  ]);
  const [{ skills: inPanel }] = skillsPanel(readDesk(at(PROF, 'Noor'))).groups;
  expect(inPanel[0]).toMatchObject({ figure: '3.0 · 3 pieces', change: 'Up From 2.5', word: 'Proficient' });
});

it('each report keeps its own habits, attendance and approval, and one taken out of the class keeps them (B6 B12 H27)', () => {
  const [one, two] = [1, 2].map(report => at(LETTER, 'Chris', report));
  rate(readDesk(one), 'part', 1);
  rate(readDesk(two), 'part', 4);
  generate(readDesk(one));
  approve(one);
  expect([one, two].map(place => [readSavedComment(place).habits.part, readDesk(place).isApproved])).toEqual([
    [1, true],
    [4, false],
  ]);
  // This term is the total less the earlier report's, each by itself.
  setAttendance(two, { absences: 11, lates: null });
  const { absences, lates, before } = readAttendance(two);
  expect([absences, lates, before.absences, before.lates]).toEqual([11, null, 9, 4]);
  const kept = words(one);
  _cache.courseConfigs[LETTER].reportingTerms = [];
  clearProfCache();
  noteChoice();
  expect([words(one), readDesk(one).isApproved, readAttendance(two).absences]).toEqual([kept, true, 11]);
});

it('a class with no terms shows every report the same marks (B10)', () => {
  for (const cid of [LETTER, PROF]) _cache.courseConfigs[cid].reportingTerms = [];
  clearProfCache();
  noteChoice();
  const heads = [1, 2, 5].map(report => box(at(LETTER, 'Chris', report), 'grade').head);
  expect(new Set(heads).size).toBe(1);
  expect(box(at(PROF, 'Chris', 1), 'grade').head).toBe('2.9');
});

it('IE, goals and no marks say so in place of a grade (G2 G18 G19 G27 N43)', () => {
  const own = (who, report = 1) => box(at(LETTER, who, report), 'grade').facts[0];
  expect(own('Maya')).toMatchObject({ value: 'IE', chips: [{ text: 'Insufficient Evidence' }], say: null });
  expect(own('Ines')).toMatchObject({ value: 'No Letter Grade', chips: [{ text: 'Assessed on language goals' }] });
  expect(own('Ines').say).toBeNull();
  expect(own('Lee')).toMatchObject({ value: '—', chips: [] });
  expect(own('Chris').say).toMatchObject({ box: 'grade' });
  // Under 50% it is IE with nobody choosing it, and wants a deadline, until the course ends.
  expect(own('Omar')).toMatchObject({ value: 'IE · 10%' });
  expect(stopsApproval(readDesk(at(LETTER, 'Omar', 1)))).toBe('deadline');
  expect(own('Omar', 2).value).toBe('F · 16%');
  // The gradebook's own IE isn't a choice, and goals come before it.
  const all = _cache.scores[LETTER][`${LETTER}-Omar`];
  _cache.scores[LETTER][`${LETTER}-Omar`] = all.slice(0, 1); // too little marked, which would offer it to anyone else
  clearProfCache();
  noteChoice();
  expect(own('Omar').value).toMatch(/^IE/);
  expect(basisSwitch(readDesk(at(LETTER, 'Omar', 1)))).toBeNull();
  chooseBasis(readDesk(at(LETTER, 'Omar', 1)), 'iep_goals');
  expect(own('Omar')).toMatchObject({ value: 'No Letter Grade', chips: [{ text: 'Assessed on IEP goals' }] });
});

it('a choice is saved at once, the gradebook reads it, and it can be changed back once its reason goes (N3 N33 N34 N35)', () => {
  const [maya, zed] = [at(LETTER, 'Maya', 1), at(LETTER, 'Zed')];
  const letterTip = place => basisSwitch(readDesk(place)).choices[0].tip;
  expect(letterTip(maya)).toBe('Report B 75% from the 2 marked assignments.');
  expect(letterTip(at(LETTER, 'Ines'))).toBe('Report a letter grade, as for every other student.');
  chooseBasis(readDesk(zed), 'ie');
  expect(stored(zed).reportingBasis).toBe('ie');
  expect(box(zed, 'grade').head).toBe('IE');
  expect(studentGradeSummary(LETTER, zed.studentId, 'term-2').text).toBe('IE');
  // Every piece marked since: the choice stays, its reason goes.
  const own = _cache.scores[LETTER][maya.studentId];
  for (let i = 0; i < 6; i += 1) {
    if (own.some(({ assessmentId }) => assessmentId === `a${i}`)) continue;
    own.push({
      assessmentId: `a${i}`,
      tagId: `t${i % 4}`,
      score: i === 5 ? 15 : 3,
      date: '2026-10-01',
      type: 'summative',
    });
  }
  clearProfCache();
  noteChoice();
  const now = basisSwitch(readDesk(maya));
  expect([now.chosen, now.choices.map(({ id }) => id), now.why.some(why => why.startsWith('Only'))]).toEqual([
    'ie',
    ['grade', 'ie'],
    false,
  ]);
  chooseBasis(readDesk(maya), 'grade');
  expect(stored(maya).reportingBasis).toBe('grade');
});

it('changing the choice writes a new draft Generate wrote here, with the teacher’s sentences, and leaves any other (N9 N13)', () => {
  const [ines, theo] = [at(LETTER, 'Ines'), at(LETTER, 'Theo')];
  generate(readDesk(ines));
  expect(words(ines)).toMatch(/goals for English language/i);
  expect(words(ines)).not.toMatch(/\b(has|earned) an? [A-F]\b/);
  writeSentence(readDesk(ines), 'yours', 'She sings.');
  approve(ines);
  chooseBasis(readDesk(ines), 'grade');
  expect(words(ines)).toMatch(/\bInes has a\b|\bInes’s\b/);
  expect(words(ines)).toContain('She sings.');
  expect(words(ines)).not.toMatch(/goals for English/i);
  expect(stored(ines).narrative).toBe(words(ines));
  writeSentence(readDesk(theo), 'yours', 'He paints.');
  chooseBasis(readDesk(theo), 'grade');
  expect(words(theo)).toBe('He paints.');
});

it('a total goes in the comment and out of it with no Generate, never as this term’s, and 0 says nothing (H22 H24 H25)', () => {
  const place = at(LETTER, 'Robin');
  const said = () => readDesk(place).rows.filter(({ step }) => step === 'attendance');
  generate(readDesk(place));
  expect(said()).toEqual([]);
  setAttendance(place, { absences: 7, lates: 0 });
  expect(said()).toHaveLength(1);
  expect(said()[0].text).toMatch(/seven|7/);
  expect(said()[0].text).not.toMatch(/this term|late/i);
  expect(readAttendance(place)).toMatchObject({ absences: 7, lates: 0 });
  setAttendance(place, { absences: null, lates: null });
  expect(said()).toEqual([]);
  approve(place);
  const before = words(place);
  setAttendance(place, { absences: 7, lates: 0 });
  expect([words(place), readDesk(place).isApproved]).toEqual([before, true]);
});

it('Name This One says the piece in place of a reworded sentence, and Undo brings the words back (G8 G20)', () => {
  const place = at(LETTER, 'Noor');
  generate(readDesk(place));
  const best = () => readDesk(place).rows.findIndex(({ step }) => step === 'example');
  changeSentence(readDesk(place), best(), 'Her poster was a joy to read.');
  const told = say(readDesk(place), { box: 'best', fact: 'work:a8' });
  expect(told.words).toBe('Named instead.');
  expect(words(place)).toContain('Group Presentation');
  expect(words(place)).not.toContain('a joy to read');
  told.undo();
  expect(stored(place).narrative).toContain('Her poster was a joy to read.');
});

it('says how many earlier sentences Generate took out (K15)', () => {
  const place = at(LETTER, 'Noor', 1);
  upsertTermRating(LETTER, place.studentId, 'term-1', { narrative: 'She was a joy to teach. She draws maps.' });
  noteChoice();
  const told = generate(readDesk(place));
  expect(told.words).toBe('Replaced, with 2 sentences from the earlier comment.');
  told.undo();
  expect(stored(place).narrative).toBe('She was a joy to teach. She draws maps.');
});

it('the class’s lines: the one that fits is used, one of the teacher’s own only when picked (J9 J10 J11 J32)', () => {
  const place = at(LETTER, 'Chris');
  const used = () => supportMenu(readDesk(place)).choices.find(({ isUsed }) => isUsed);
  generate(readDesk(place));
  expect(used()).toMatchObject({ id: 'sl-missing', fits: 'Completes Work' });
  addForClass(readDesk(place), 'support', 'I will sit beside him on Tuesdays');
  const own = supportMenu(readDesk(place)).choices.at(-1);
  expect(own).toMatchObject({ text: 'I will sit beside him on Tuesdays', isOn: true, isUsed: false });
  for (const line of ['sl-missing', 'sl-revise']) tickForClass(readDesk(place), 'support', line, false);
  expect(used()).toBeUndefined();
  generate(readDesk(place));
  expect(readDesk(place).rows.some(({ step }) => step === 'support')).toBe(false);
  pickForStudent(readDesk(place), 'support', own.id);
  expect(stored(place).narrative).toContain('I will sit beside him on Tuesdays');
  // For this student alone.
  expect(supportMenu(readDesk(at(LETTER, 'Robin'))).choices.some(({ isUsed }) => isUsed)).toBe(false);
  pickForStudent(readDesk(place), 'support', 'none');
  expect(stored(place).narrative).not.toContain('I will sit beside him');
  expect(supportMenu(readDesk(place)).isLeftOut).toBe(true);
});

it('a language goal is left out until one is picked, says each student’s pronouns, and goes in a comment not written here by Say This (J19 J23)', () => {
  const place = at(LETTER, 'Ines');
  const report = getReportConfig(LETTER);
  saveReportConfig(LETTER, { ...report, commentSettings: { ...report.commentSettings, languageGoalsFor: {} } });
  noteChoice();
  writeSentence(readDesk(place), 'yours', 'She sings.');
  addForClass(readDesk(place), 'language', '{He} reads {his} own work aloud.');
  const own = languageMenu(readDesk(place)).choices.at(-1);
  expect(own).toMatchObject({ text: 'She reads her own work aloud.', isOn: true, isUsed: false });
  pickForStudent(readDesk(place), 'language', own.id);
  expect(words(place)).toBe('She sings.');
  sayClassLine(readDesk(place), 'language');
  expect(hasLine(readDesk(place), 'language')).toBe(true);
  expect(stored(place).narrative).toContain('She reads her own work aloud.');
});

it('a first closing line goes into a comment Generate wrote here, and any other says it by Say This; the late line is the class’s policy (J17 J22 J28)', () => {
  const [noor, robin] = [at(LETTER, 'Noor'), at(LETTER, 'Robin')];
  const clear = () => saveForClass(readDesk(noor), 'closing', '');
  clear();
  generate(readDesk(noor));
  writeSentence(readDesk(robin), 'yours', 'Xe sings.');
  saveForClass(readDesk(noor), 'closing', 'Come by.');
  expect(words(noor)).toMatch(/Come by\.$/);
  expect(words(robin)).toBe('Xe sings.');
  clear();
  saveForClass(readDesk(robin), 'closing', 'Write to me.');
  expect(words(robin)).toBe('Xe sings.');
  sayClassLine(readDesk(robin), 'closing');
  expect(stored(robin).narrative).toBe('Write to me. Xe sings.');
  saveForClass(readDesk(robin), 'late', 'Late work is fine until June.');
  expect(COURSES[LETTER].lateWorkPolicy).toBe('Late work is fine until June.');
});

it('an empty comment can be approved, and one approved with no record of its making is never flagged (M6 M21)', () => {
  const [lee, noor] = [at(LETTER, 'Lee'), at(LETTER, 'Noor')];
  expect(approve(lee)).toBe('approved');
  expect(stored(lee)).toMatchObject({ narrative: '' });
  expect(stored(lee).approvedAt).toBeTruthy();
  upsertTermRating(LETTER, noor.studentId, 'term-2', {
    narrative: 'Overall, she has a C- this term.',
    approvedAt: '2027-01-02T19:00:00Z',
    draftMeta: null,
  });
  noteChoice();
  expect(readChecked(noor).changes).toEqual([]);
});

it('a sentence kept as approved is never checked again, however the marks move (M12 M29)', () => {
  const place = at(LETTER, 'Noor');
  generate(readDesk(place));
  approve(place);
  for (let i = 0; i < 6; i += 1) setMark(LETTER, 'Noor', i, 1);
  const [change] = readChecked(place).changes;
  keepAsIs(readDesk(place), change);
  for (let i = 6; i < 11; i += 1) if (i !== 10) setMark(LETTER, 'Noor', i, 1);
  expect(readChecked(place).changes.map(({ before }) => before)).not.toContain(change.before);
  expect(stored(place).draftMeta.sentences.find(({ text }) => text === change.before).kept).toBe(true);
  expect(readDesk(place).isApproved).toBe(true);
});

it('a new name is put right in every sentence at once but the ones kept, which are remembered with the comment (M25 M26)', () => {
  const place = at(LETTER, 'Noor');
  generate(readDesk(place));
  for (const text of ['Noor sings.', 'I will miss Noor.', 'Noor paints.'])
    writeSentence(readDesk(place), 'yours', text);
  approve(place);
  _cache.students[LETTER].find(({ id }) => id === place.studentId).preferred = 'Nora';
  clearProfCache();
  noteChoice();
  const named = text => readChecked(place).changes.find(({ before }) => before === text);
  keepAsIs(readDesk(place), named('Noor paints.'));
  expect(stored(place).draftMeta.name_kept).toEqual(['Noor paints.']);
  expect(named('Noor paints.')).toBeUndefined();
  takeNewSentence(readDesk(place), named('Noor sings.'), readChecked(place).changes);
  expect(stored(place).narrative).toContain('Nora sings.');
  expect(stored(place).narrative).toContain('I will miss Nora.');
  // The one kept, and no sentence says the old name again.
  expect(stored(place).narrative.match(/Noor\b/g)).toHaveLength(1);
});
