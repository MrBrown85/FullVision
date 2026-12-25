/**
 * What a student wrote of themselves, on the new Write Comments and the printed report, in Demo Mode's class. Generate
 * never quotes it: only the teacher puts it in. Both read the newest answers of the year, whichever report is open.
 */
import { useDemoClass, CID } from './helpers/demo-class.js';
import { beforeAll, expect, it } from 'vitest';
import { noteChoice } from '../data-api/changes.ts';
import { loadCommentEngine } from '../data-api/commentEngine.ts';
import { generate, say } from '../features/reporting/model/act.ts';
import { boxView } from '../features/reporting/model/boxes.ts';
import { readDesk } from '../features/reporting/model/desk.ts';
import { sheetOf } from '../features/reporting/model/lines.ts';

useDemoClass();
beforeAll(loadCommentEngine);

const GOOD = 'Folding paper cranes';
const GOAL = 'Ask the glassblower twice';
/** Cece's answers to each questionnaire, with an older one that says something else of the same questions. */
function answered() {
  const responses = JSON.parse(localStorage.getItem('gb-responses-sci8'));
  const lists = JSON.parse(localStorage.getItem('gb-questionnaires-sci8'));
  const inWords = (kind, find, words) => {
    const { id, questions } = lists.find(each => each.kind === kind);
    const at = questions.findIndex(find.of) + find.after;
    const [last] = Object.values(responses[id])[0];
    const saying = text => ({ ...last.answers, [questions[at].id]: { num: null, text, json: null } });
    responses[id].st1 = [
      { ...last, id: `${kind}-old`, submitted_at: '2026-10-02T19:00:00Z', answers: saying(`Old: ${words}`) },
      { ...last, id: `${kind}-new`, submitted_at: '2026-12-18T19:00:00Z', answers: saying(words) },
    ];
  };
  inWords('about_me', { of: each => each.repeated_key === 'good_at', after: 0 }, GOOD);
  inWords('goal_checkin', { of: each => each.kind === 'core_pick', after: 1 }, GOAL);
  localStorage.setItem('gb-responses-sci8', JSON.stringify(responses));
  noteChoice();
}
const at = report => ({ classId: CID, studentId: 'st1', report });

it('Generate never quotes a student or says an observation or a private answer, though the teacher may quote (I6 K4)', () => {
  answered();
  upsertTermRating(CID, 'st1', 'term-2', { narrative: '' });
  noteChoice();
  const notes = getStudentQuickObs(CID, 'st1').map(({ text }) => text);
  expect(notes.length).toBeGreaterThan(2);
  for (let i = 0; i < 6; i += 1) {
    generate(readDesk(at(2)));
    const { rows, words, answers } = readDesk(at(2));
    expect(rows.length).toBeGreaterThan(2);
    expect(rows.filter(row => row.words)).toEqual([]);
    expect(answers.some(({ isPrivate }) => isPrivate)).toBe(true);
    expect(notes.filter(note => words.includes(note.replace(/[.!?]$/, '')))).toEqual([]);
    expect(answers.map(({ text }) => text)).toEqual(expect.arrayContaining([GOOD, GOAL]));
    for (const { text } of answers) expect(words).not.toContain(text);
  }
  say(readDesk(at(2)), { box: 'voice', fact: 'goal' });
  expect(getStudentTermRating(CID, 'st1', 'term-2').narrative).toMatch(/glassblower/i);
});

it('the Voice box and the printed self-assessment use the newest answers, whichever report is open (I25)', () => {
  answered();
  const student = getStudents(CID).find(({ id }) => id === 'st1');
  for (const report of [1, 2]) {
    const quoted = boxView(sheetOf(readDesk(at(report))), 'voice').facts.map(({ quote }) => quote);
    expect(quoted.filter(quote => /Folding|glassblower/.test(quote))).toHaveLength(2);
    expect(quoted.join()).not.toMatch(/Old:/);
    const printed = ReportBlocks.renderBlockSelfAssessment(CID, student, { termId: `term-${report}` }, {});
    expect(printed).toContain(GOOD);
    expect(printed).toContain(GOAL);
    expect(printed).not.toContain('Old:');
  }
});
