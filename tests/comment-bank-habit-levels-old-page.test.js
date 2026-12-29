/** Tests of the old computer app (teacher/), from tests/comment-bank-habit-levels.test.js. They go with it. */
import './setup.js';
import { describe, expect, it } from 'vitest';

const RQ = ReportQuestionnaire;
const HE = { subj: 'he', obj: 'him', poss: 'his', refl: 'himself' };
const KEYS = ['completes', 'ready', 'others', 'part', 'feedback', 'devices'];
const LEVELS = [1, 2, 3, 4];
const all = v => Object.fromEntries(KEYS.map(k => [k, v]));
const cells = () => COMMENT_BANK.sentences.filter(s => s.group === 'Habit Ratings');
const cell = (habit, level) => cells().filter(s => s.habit === habit && s.level === level);
const FAMILY = ['Habits in Class', 'More Habits in Class', 'Habits That Would Help'];
const summaries = () => COMMENT_BANK.sentences.filter(s => FAMILY.indexOf(s.group) >= 0);
/* The Next Step frames, excluded where a cell frame is to be drafted: with
   a next step in the comment, the habits step takes the summary. */
const nextSteps = () => COMMENT_BANK.sentences.filter(s => s.group === 'Next Step').map(s => s.id);

function piece(day, pct) {
  const d = new Date(2026, 8, 1 + day);
  const iso =
    d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  return { id: 'p' + day, d: iso, pct };
}
/* A B student with eight even pieces and no record of handed-in work, so
   every habit is only what the teacher rates. */
function facts(over) {
  return Object.assign(
    {
      cid: 'cls-cells',
      sid: 'gabriel',
      name: 'Gabriel',
      first: 'Gabriel',
      course: 'History 12',
      family: 'socials',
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
const ctxFor = (habits, over) => CommentBank.context(facts(Object.assign({ habits }, over || {})), {});

describe('the Habit Ratings cells', () => {
  it('is offered by Browse Sentences for every cell: the fitting frames are its own', () => {
    KEYS.forEach(habit =>
      LEVELS.forEach(level => {
        const ctx = ctxFor({ ...all(4), [habit]: level });
        const list = RQ.browseList('habits', ctx, { fits: true });
        const ids = list.rows.map(r => r.id);
        cell(habit, level).forEach(s => expect(ids, s.id).toContain(s.id));
        cells()
          .filter(s => s.habit !== habit || s.level !== level)
          .forEach(s => {
            // Another cell fits only when it is a habit rated Consistently.
            expect(ids.indexOf(s.id) >= 0, s.id).toBe(s.habit !== habit && s.level === 4);
          });
      }),
    );
  });
});

describe('Generate and the Habit Ratings frames', () => {
  it('a rating change redraws the habits part, and nothing else (#586)', () => {
    const prev = CommentBank.draft(ctxFor({ ...all(4), feedback: 2 }), { seed: 1, exclude: nextSteps() });
    const d = CommentBank.redrawHabits(ctxFor({ ...all(4), devices: 1 }), prev);
    expect(d.habits.after).toMatch(/keeping his phone and devices on his work\.$/);
    expect(d.sentences.map(x => x.step)).toEqual(prev.sentences.map(x => x.step));
    expect(d.text).toBe(prev.text.replace(d.habits.before, d.habits.after));
  });
});

describe('Other Wording and the Habit Ratings frames', () => {
  const rowOf = s => ({ id: s.id, step: CommentBank.stepOf(s), s, text: s.text });

  it('on a cell row offers only that cell’s other frames', () => {
    KEYS.forEach(habit =>
      LEVELS.forEach(level => {
        const ctx = ctxFor({ ...all(4), [habit]: level });
        const mine = cell(habit, level);
        const alts = RQ.alternatives(rowOf(mine[0]), ctx, {}, {});
        expect(alts.length, habit + ' ' + level).toBe(2);
        alts.forEach(s => {
          expect(s.habit, s.id).toBe(habit);
          expect(s.level, s.id).toBe(level);
          expect(s.id).not.toBe(mine[0].id);
        });
      }),
    );
  });

  it('on a row of the habits part for families, offers only that part’s frames, never a cell frame', () => {
    const ctx = ctxFor({ ...all(4), part: 2 });
    FAMILY.forEach(group => {
      const row = summaries().find(s => s.group === group && CommentBank.fits(s, ctx));
      if (!row) return;
      const alts = RQ.alternatives(rowOf(row), ctx, {}, {});
      expect(alts.length, group).toBeGreaterThan(0);
      alts.forEach(s => {
        expect(s.group).toBe(group);
        expect(CommentBank.fits(s, ctx)).toBe(true);
      });
    });
  });
});
