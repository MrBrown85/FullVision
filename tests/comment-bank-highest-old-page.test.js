/** Tests of the old computer app (teacher/), from tests/comment-bank-highest.test.js. They go with it. */
import './setup.js';
import { describe, expect, it } from 'vitest';

const HE = { subj: 'he', obj: 'him', poss: 'his', refl: 'himself' };
const WORDS = ['Extending', 'Proficient', 'Developing', 'Emerging'];
const RQ = ReportQuestionnaire;

function day(n) {
  const d = new Date(2026, 8, 1 + n);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
const pts = (vs, gap = 7) => vs.map((v, i) => ({ id: 'w' + i, d: day(i * gap), v, title: 'Task ' + i }));
const comp = (id, name, level, n = 3) => ({
  id,
  name,
  scores: pts(Array(n).fill(level)),
  start: level,
  now: level,
  level,
  iCans: [],
});

function facts(comps, over) {
  return Object.assign(
    {
      cid: 'c-high',
      sid: 's1',
      name: 'Noor',
      first: 'Noor',
      course: 'History 12',
      family: 'socials',
      pronouns: HE,
      pronounsOnFile: true,
      comps,
      work: pts([3, 3, 3]),
      voice: {},
      confidence: [],
      record: { total: 6, handed: 6, late: 0, missing: 0 },
      notHandedIn: { count: 0, titles: [], groups: [] },
      habits: {},
      overall: 2.8,
      standing: 'Proficient',
      letter: '',
      grade: { mode: 'proficiency', pieces: [] },
      levelText: () => '',
      enrolled: '',
      classStart: '',
      termStart: '',
      absent: 0,
      late: 0,
    },
    over,
  );
}
/* A staircase: two at 3.0, then 2.8, 2.7, 2.5, and the next step a full
   step and more below. No half-step lead anywhere, so no strongest and no
   tie; a 2.0 spread, so not even. */
const stairs = () => [
  comp('a', 'Evidence', 3.0),
  comp('b', 'Significance', 3.0, 4),
  comp('c', 'Cause and Consequence', 2.8),
  comp('d', 'Continuity and Change', 2.7),
  comp('e', 'Inquiry', 2.5),
  comp('f', 'Perspective', 1.0),
];
const frames = COMMENT_BANK.sentences.filter(s => s.when && s.when.highestWord);

describe('Browse Sentences', () => {
  it('lists Highest Marks by proficiency word under Strengths, and the student’s own first', () => {
    const cases = RQ.browseCases('strengths');
    WORDS.forEach(w => expect(cases.find(c => c.id === 'high:' + w).label).toBe('Highest Marks · ' + w));
    frames.forEach(s => expect(RQ.browseCase('strengths', s), s.id).toEqual(['high:' + s.when.highestWord]));
    const ctx = CommentBank.context(facts(stairs()), {});
    expect(RQ.browseOwn('strengths', ctx)[0]).toBe('high:Proficient');
  });
});
