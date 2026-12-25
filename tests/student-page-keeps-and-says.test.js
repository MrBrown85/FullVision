/**
 * What the rebuilt Student page saves about a student, and the marks and words it shows of them, on Demo Mode's class:
 * nothing saved takes something else away, and nothing shown is another student's.
 */
import { CID, useDemoClass } from './helpers/demo-class.js';
import { afterEach, expect, it, vi } from 'vitest';
import { noteChoice } from '../data-api/changes.ts';
import { readCompetencyScores } from '../data-api/competencyScores.ts';
import { readFeedbackSaid } from '../data-api/feedbackSaid.ts';
import { readGoals, setGoal, setReflection } from '../data-api/goals.ts';
import { readCoreSelves, setSelfAssessment } from '../data-api/selfAssessments.ts';
import { readLevelByHand, setLevelByHand } from '../data-api/setLevel.ts';
import { readHandIns } from '../data-api/studentHandIns.ts';
import { readPieces } from '../data-api/studentPieces.ts';
import { readVoice } from '../data-api/studentVoice.ts';

useDemoClass();
afterEach(() => vi.restoreAllMocks());
const ANA = 'st1';
const competencies = () => getSections(CID).map(({ id }) => id);
const goalOf = id => readGoals(CID, ANA).find(each => each.id === id);

it('keeps a student’s other goals and reflections when one is saved, and sends each one (W6 W9)', () => {
  const [one, two] = competencies();
  const sent = ['saveGoal', 'saveReflection'].map(save => vi.spyOn(window.v2, save).mockResolvedValue(null));
  setGoal(CID, ANA, one, { text: 'Use units', at: '' });
  setGoal(CID, ANA, two, { text: 'Label the graph', at: '' });
  setReflection(CID, ANA, one, { words: 'I forget units', confidence: 2 });
  setReflection(CID, ANA, two, { words: 'I can graph', confidence: 4 });
  noteChoice();
  expect(goalOf(one)).toMatchObject({ goal: { text: 'Use units' }, words: 'I forget units', confidence: 2 });
  expect(goalOf(two)).toMatchObject({ goal: { text: 'Label the graph' }, words: 'I can graph', confidence: 4 });
  expect(sent.map(({ mock }) => mock.calls)).toEqual([
    [
      [ANA, one, 'Use units'],
      [ANA, two, 'Label the graph'],
    ],
    [
      [ANA, one, 'I forget units', 2],
      [ANA, two, 'I can graph', 4],
    ],
  ]);
});

it('saves a self-assessment under the term it was written for, and no other (X7)', () => {
  const at = term => readCoreSelves(CID, ANA, String(term)).cores[0].entered;
  const now = at(2);
  const core = readCoreSelves(CID, ANA, '1').cores[0].id;
  setSelfAssessment(CID, ANA, { term: 1, core }, { step: 4, words: 'I led the lab', goal: '' });
  noteChoice();
  expect(at(1)).toMatchObject({ step: 4, words: 'I led the lab' });
  expect(at(2)).toEqual(now);
});

it('takes off what the teacher entered on a self-assessment, and leaves what the student sent and the other terms (X8)', () => {
  const at = term => readCoreSelves(CID, ANA, String(term)).cores[0];
  const core = at(1).id;
  const said = { step: 4, words: 'I led the lab', goal: 'Lead again' };
  const { sent } = at(1);
  for (const term of [1, 2]) setSelfAssessment(CID, ANA, { term, core }, said);
  setSelfAssessment(CID, ANA, { term: 1, core }, null);
  noteChoice();
  expect([at(1).entered, at(1).sent]).toEqual([null, sent]);
  expect(at(2).entered).toMatchObject(said);
});

it('sets the level that was picked on that competency alone, and the grade follows (P5 P6)', () => {
  const [one, two] = competencies();
  const other = getSectionProficiency(CID, ANA, two);
  expect(setLevelByHand(CID, ANA, one, { level: 1, reason: 'Seen in class' })).toBe(true);
  noteChoice();
  expect(readLevelByHand(CID, ANA, one).set).toEqual({ level: 1, reason: 'Seen in class' });
  expect([getSectionProficiency(CID, ANA, one), getSectionProficiency(CID, ANA, two)]).toEqual([1, other]);
});

it('says a 3+ as 3+, and points as a percent of their own total (N3 H4)', () => {
  const [{ id, tags }] = getSections(CID);
  const levels = 'by-level';
  _cache.assessments[CID].push({ id: levels, title: 'Lab', date: '2026-12-01', tagIds: [tags[0].id], isDraft: false });
  upsertScore(CID, ANA, levels, tags[0].id, 3, '2026-12-01', 'summative', '', 1);
  const points = getAssessments(CID).find(({ scoreMode, maxPoints }) => scoreMode === 'points' && maxPoints !== 100);
  setPointsScore(CID, ANA, points.id, points.maxPoints / 2);
  noteChoice();
  expect(readCompetencyScores(CID, ANA, id).scores.find(({ assessmentId }) => assessmentId === levels).score).toBe(
    '3+',
  );
  expect(readPieces(CID, ANA).find(piece => piece.id === points.id)).toMatchObject({
    score: '50%',
    points: `${points.maxPoints / 2} / ${points.maxPoints}`,
  });
});

it('says a grade the student hasn’t got back is a draft (S7)', () => {
  const [{ assessmentId }] = readHandIns(CID, 'st9').filter(({ state }) => state === 'toGrade');
  Grader.setOverallComment(CID, 'st9', assessmentId, 'Seen.');
  const now = () => (noteChoice(), readHandIns(CID, 'st9').find(each => each.assessmentId === assessmentId));
  expect(now()).toMatchObject({ state: 'toReturn', isDraft: true });
  Grader.returnGrades(CID, assessmentId, ['st9']);
  expect(now()).toMatchObject({ state: 'returned', isDraft: false });
});

it('has only this student’s words on their feedback, and leaves what they told the teacher alone out of the rest (Y2 V3)', () => {
  saveCourseConfig(CID, { ...getCourseConfig(CID), reflect_on_feedback: true });
  noteChoice();
  const said = id => readFeedbackSaid(CID, id).said.map(({ question }) => question?.words ?? null);
  expect(said('st10')).toEqual(['How do I know which cell is which? They look the same to me.']);
  expect([said('st2').length, said('st4').length, said(ANA)]).toEqual([1, 1, []]);
  expect([...said('st2'), ...said('st4')]).not.toContain(said('st10')[0]);
  const { note } = readVoice(CID, ANA).about;
  expect(note).toMatch(/grandma/);
  const { profile } = StudentVoice;
  vi.spyOn(StudentVoice, 'profile').mockImplementation(entries => {
    const said = profile.call(StudentVoice, entries);
    const q = { prompt: 'Anything private?', kind: 'text', teacher_only: true };
    return { ...said, about: { ...said.about, rest: [{ q, v: { text: 'Please don’t read out' } }] } };
  });
  noteChoice();
  expect(JSON.stringify(readVoice(CID, ANA).about.answers)).not.toMatch(/private|read out/);
});
