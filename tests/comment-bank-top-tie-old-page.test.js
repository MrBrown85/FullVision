/** Tests of the old computer app (teacher/), from tests/comment-bank-top-tie.test.js. They go with it. */
import './setup.js';
import { describe, expect, it } from 'vitest';

const HE = { subj: 'he', obj: 'him', poss: 'his', refl: 'himself' };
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
      cid: 'c-tie',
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
      overall: 3.2,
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
/* Three at the top within half a step (3.6, 3.4, 3.3), one a full step
   below: a tie, no strongest. */
const tieComps = () => [
  comp('a', 'Evidence', 3.6),
  comp('b', 'Significance', 3.4),
  comp('c', 'Cause and Consequence', 3.3),
  comp('d', 'Inquiry', 2.6),
];

describe('the per-skill frames under a tie', () => {
  it('Browse Sentences files a tie frame under its skill, and the student’s own case names the skill', () => {
    expect(
      RQ.browseCase('strengths', { when: { topSkill: 'evidence' }, needs: ['topSkill'], subjects: ['socials'] }),
    ).toEqual(['skill:socials:evidence']);
    const ctx = CommentBank.context(facts(tieComps(), { cid: 'c-tie-browse' }), {});
    expect(RQ.browseOwn('strengths', ctx)[0]).toBe('skill:socials:' + ctx._topSkill);
  });

  it('the At a Glance tag still means strongest: none under a tie', () => {
    expect(RQ.skillTags(tieComps())).toEqual({ d: 'Next step' });
  });
});
