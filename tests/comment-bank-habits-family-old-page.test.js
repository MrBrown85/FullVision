/** Tests of the old computer app (teacher/), from tests/comment-bank-habits-family.test.js. They go with it. */
import './setup.js';
import { describe, expect, it } from 'vitest';

const RQ = ReportQuestionnaire;
const HE = { subj: 'he', obj: 'him', poss: 'his', refl: 'himself' };
const KEYS = ['completes', 'ready', 'others', 'part', 'feedback', 'devices'];
// Rule 1: no label, count, verdict or rating word. "usually" and "some
// days" describing what the student does are fine.
const BANNED =
  /\bwork habits?\b|\bsix\b|\b(all|every|each)( one)? of (his|her|their|[A-Z]\w+’s) habits\b|\ball (his|her|their) habits\b|\bexcellent\b|\bgood\b|\bconsistently\b|\bsometimes\b|\brarely\b|\brated\b|\bUsually\b/i;
const BANNED_WORDS = t => BANNED.test(t.replace(/\busually\b/g, ''));

function piece(day, pct) {
  const d = new Date(2026, 8, 1 + day);
  const iso =
    d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  return { id: 'p' + day, d: iso, pct };
}
function facts(over) {
  return Object.assign(
    {
      cid: 'cls-family',
      sid: 'stu',
      name: 'Liam',
      first: 'Liam',
      course: 'Science 8',
      family: 'science',
      pronouns: HE,
      pronounsOnFile: true,
      comps: [],
      work: [],
      voice: {},
      confidence: [],
      record: { total: 0, handed: 0, late: 0, missing: 0 },
      notHandedIn: { count: 0, titles: [], groups: [] },
      habits: {},
      overall: 3,
      standing: '',
      letter: '',
      levelText: () => '',
      grade: {
        mode: 'letter',
        letter: 'B',
        pct: 80,
        next: null,
        pieces: Array.from({ length: 8 }, (_, i) => piece(i * 7, 80)),
      },
      enrolled: '2026-09-03',
      classStart: '2026-09-03',
      termStart: '2026-09-03',
    },
    over || {},
  );
}
/* "423432" (the grid's order) as ratings; a space is a blank habit. */
const rated = profile => {
  const out = {};
  KEYS.forEach((k, i) => {
    if (profile[i] && profile[i] !== ' ') out[k] = Number(profile[i]);
  });
  return out;
};

const PROFILES = [
  '444444',
  '333333',
  '434334',
  '423432',
  '223123',
  '443424',
  '122212',
  '344344',
  '111111',
  '222222',
  '121212',
  '4 4 4 ',
  '  3   ',
  '1     ',
  '5 5 4 ',
  '453453',
  '412341',
];
const FAMILIES = ['science', 'pe', 'arts'];

describe('Browse Sentences and Other Wording for the habits part', () => {
  it('offer none of the banned words for these students', () => {
    PROFILES.forEach(profile =>
      FAMILIES.forEach(family => {
        const ctx = CommentBank.context(facts({ family, habits: rated(profile) }), {});
        const rows = RQ.browseList('habits', ctx, { fits: true }).rows;
        rows.forEach(r => expect(BANNED_WORDS(r.text), profile + ' ' + r.id + ': ' + r.text).toBe(false));
        CommentBank.parts(ctx, '', { more: { habits: true } })[0].rows.forEach(r =>
          expect(BANNED_WORDS(r.text), r.id + ': ' + r.text).toBe(false),
        );
      }),
    );
  });
});
