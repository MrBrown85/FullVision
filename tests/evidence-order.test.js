/**
 * On the same date, the piece made later counts later (S0-F1e).
 *
 * Colin, 2026-11-10, "The one made later": when two pieces of work on the
 * same competency have the same date, they count in the order they were
 * made, whatever order they were graded in.
 *
 * Before, shared/calc.js sorted evidence by date alone and a tie fell to
 * where each score sat in the student's score list, so re-entering a score
 * (which moves it to the end of that list) could change Most Recent, Mode's
 * tie, Decaying Average and the trend.
 *
 * The order, as calc.js now reads it:
 *   1. by date;
 *   2. same date: the piece made earlier counts first, the one made later
 *      later (so it is the "most recent"). A piece's time is the server's
 *      created_at when it has one, else this device's `created`, each read
 *      to the millisecond. Pieces made in the same millisecond, or with no
 *      time known, fall to a fixed order by id; a piece with no time known
 *      counts before one that has one;
 *   3. the scores of one piece: in the order the piece lists what it
 *      measures (its competencies, or its rubric's criteria);
 *   never by position in the score list, a drag on the Assignments page, a
 *   folder, or the order the pieces are stored in.
 *
 * In this file the small class's pieces are made in the order a test lists
 * them, a minute apart, unless the test says otherwise.
 *
 * Neither golden class has two pieces with the same date, so the golden
 * file cannot see this rule: the small class below pins it by hand. The
 * property test at the end then shuffles every student's score list in the
 * Demo class and the eval fixture and gets the golden file back, byte for
 * byte, in all work and in returned-only grades.
 */
import './setup.js';
import { calcAsScript } from './helpers/calc-as-script.js';
import { readFileSync } from 'fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FROZEN_AT, GOLDEN, canonical, loadDemoClass, loadEvalClass, recordClass } from './helpers/golden-grades.js';

/* ── A small class: three pieces on one day ──────────────────── */

const CID = 'course-order';
const DAY = '2026-10-05';
const METHODS = ['mostRecent', 'highest', 'average', 'median', 'mode', 'decayingAvg'];

// Every order a list can be in.
function orders(list) {
  if (list.length < 2) return [list.slice()];
  const out = [];
  list.forEach((item, i) => {
    orders(list.slice(0, i).concat(list.slice(i + 1))).forEach(rest => out.push([item].concat(rest)));
  });
  return out;
}

let pieces;
// A time on Oct 1, 2026, n minutes after 9:00 UTC, as this device writes it.
const at = n => new Date(Date.UTC(2026, 9, 1, 9, n)).toISOString();
let madeSoFar = 0;
/* A piece of work, made on this device a minute after the one before it
   (in the order a test makes them). `extra` can give its own `created` or
   `created_at`; `noTime: true` leaves it with no time known, as a piece
   loaded from a server that does not send one. */
function piece(id, extra) {
  const a = Object.assign(
    { id, title: id, scoreMode: 'proficiency', tagIds: ['T1'], date: DAY, categoryId: 'cat' },
    extra,
  );
  if (a.noTime) delete a.noTime;
  else if (!a.created && !a.created_at) a.created = at(++madeSoFar);
  return a;
}
const score = (assessmentId, level, extra) =>
  Object.assign({ assessmentId, tagId: 'T1', score: level, date: DAY }, extra);

function seed(list, method, config) {
  pieces = list;
  COURSES[CID] = { id: CID, name: 'Science 9', gradingSystem: 'proficiency', levelOrder: 'asc' };
  _cache.students[CID] = [{ id: 'sam', firstName: 'Sam', lastName: 'Test' }];
  _cache.assessments[CID] = pieces;
  _cache.scores[CID] = { sam: [] };
  _cache.statuses[CID] = {};
  _cache.overrides[CID] = {};
  _cache.rubrics[CID] = [];
  _cache.categories[CID] = [{ id: 'cat', name: 'Work', weight: 100 }];
  _cache.learningMaps[CID] = {
    _flatVersion: 2,
    subjects: [{ id: 'SUB', name: 'Science 9' }],
    sections: [
      { id: 'S1', subject: 'SUB', name: 'Inquiry', tags: [{ id: 'T1', label: 'Inquiry' }] },
      { id: 'S2', subject: 'SUB', name: 'Method', tags: [{ id: 'T2', label: 'Method' }] },
    ],
  };
  _cache.courseConfigs[CID] = Object.assign({ calcMethod: method || 'mostRecent', decayWeight: 0.65 }, config);
  setActiveTerm(CID, null);
  clearProfCache();
}
function drop() {
  delete globalThis.getReturnedScores;
  _scoreSet = 'all';
  delete COURSES[CID];
  localStorage.clear();
  clearProfCache();
}
// Sam's score list in the order given, read from cold caches.
function graded(list) {
  _cache.scores[CID] = { sam: list };
  clearProfCache();
}
const level = () => getTagProficiency(CID, 'sam', 'T1');
const setMethod = method => {
  _cache.courseConfigs[CID].calcMethod = method;
  clearProfCache();
};

describe('same-date pieces count in the order they were made', () => {
  afterEach(drop);

  // Made in the order A, B, C. Scores: A 1, B 4, C 2.
  const A = () => score('A', 1);
  const B = () => score('B', 4);
  const C = () => score('C', 2);

  /* By hand, in the order made:
     two pieces (1 then 4): most recent 4; highest 4; average 2.5; median 2.5;
       mode: one of each, so the most recent, 4; decaying 1×0.35 + 4×0.65 = 2.95.
     three (1, 4, 2): most recent 2; highest 4; average 7/3; median 2;
       mode: one of each, so the most recent, 2;
       decaying 2.95×0.35 + 2×0.65 = 2.3325. */
  const TWO = { mostRecent: 4, highest: 4, average: 2.5, median: 2.5, mode: 4, decayingAvg: 2.95 };
  const THREE = { mostRecent: 2, highest: 4, average: 7 / 3, median: 2, mode: 2, decayingAvg: 2.3325 };

  it.each(METHODS)('two pieces, %s: the same whichever was graded first', method => {
    seed([piece('A'), piece('B')], method);
    orders([A(), B()]).forEach(list => {
      graded(list);
      expect(level(), list.map(e => e.assessmentId).join(',')).toBeCloseTo(TWO[method], 12);
    });
  });

  it.each(METHODS)('three pieces, %s: the same in all six grading orders', method => {
    seed([piece('A'), piece('B'), piece('C')], method);
    const got = orders([A(), B(), C()]).map(list => {
      graded(list);
      return level();
    });
    got.forEach(v => expect(v).toBeCloseTo(THREE[method], 12));
    // Not merely close: the very same number each time.
    expect(new Set(got).size).toBe(1);
  });

  it('re-entering a score, or clearing it and entering it again, does not move it', () => {
    seed([piece('A'), piece('B'), piece('C')], 'mostRecent');
    graded([A(), B(), C()]);
    expect(level()).toBe(2); // C, the last made
    // B is re-entered: its entry now sits at the end of the score list.
    graded([A(), C(), B()]);
    expect(level()).toBe(2);
    // C is cleared: B is now the last piece with a score.
    graded([A(), B()]);
    expect(level()).toBe(4);
    // C is entered again, then A re-entered after it.
    graded([B(), C(), A()]);
    expect(level()).toBe(2);
    METHODS.forEach(method => {
      setMethod(method);
      expect(level(), method).toBeCloseTo(THREE[method], 12);
    });
  });

  it('Mode’s tie goes to the piece made later, however the scores were entered', () => {
    // A 3, B 3, C 1, D 1: two at each level; the most recent of those is D.
    seed([piece('A'), piece('B'), piece('C'), piece('D')], 'mode');
    const four = [score('A', 3), score('B', 3), score('C', 1), score('D', 1)];
    orders(four).forEach(list => {
      graded(list);
      expect(level()).toBe(1);
    });
    // Had D been made first and B last, B would be the latest of the tied pieces.
    seed(
      [
        piece('A', { created: at(2) }),
        piece('B', { created: at(4) }),
        piece('C', { created: at(3) }),
        piece('D', { created: at(1) }),
      ],
      'mode',
    );
    orders(four).forEach(list => {
      graded(list);
      expect(level()).toBe(3);
    });
  });

  it('Count Only the Most Recent 2 keeps the two made last', () => {
    seed([piece('A'), piece('B'), piece('C')], 'average', { recentScoreLimit: 2 });
    orders([A(), B(), C()]).forEach(list => {
      graded(list);
      expect(level()).toBe(3); // B 4 and C 2
    });
  });

  it('the trend and the first-to-last change follow the order made too', () => {
    seed([piece('A'), piece('B'), piece('C')], 'mostRecent');
    orders([A(), B(), C()]).forEach(list => {
      graded(list);
      // The last two are B (4) then C (2): down.
      expect(getSectionTrend(CID, 'sam', 'S1')).toBe('down');
      expect(sectionCountedEvidence(CID, 'sam', 'S1').map(e => e.assessmentId)).toEqual(['A', 'B', 'C']);
      expect(evidenceChange(sectionCountedEvidence(CID, 'sam', 'S1'))).toMatchObject({ first: 1, last: 2, dir: 1 });
      expect(getTagScores(CID, 'sam', 'T1').map(e => e.assessmentId)).toEqual(['A', 'B', 'C']);
      expect(getSectionGrowthData(CID, 'sam', 'S1')).toEqual([{ date: DAY, prof: 2 }]);
    });
  });
});

describe('what decides the order of same-date pieces', () => {
  afterEach(drop);
  const scores = () => [score('A', 1), score('B', 4), score('C', 2)];
  // The most recent level, the same in all six grading orders.
  const mostRecent = list => {
    seed(list, 'mostRecent');
    const got = orders(scores()).map(order => {
      graded(order);
      return level();
    });
    expect(new Set(got).size).toBe(1);
    return got[0];
  };

  it('the piece made later, whatever the pieces’ ids', () => {
    // Made C, then B, then A: A is the latest. By id it would be C.
    expect(
      mostRecent([piece('C', { created: at(1) }), piece('B', { created: at(2) }), piece('A', { created: at(3) })]),
    ).toBe(1);
    // Made B, C, A.
    expect(
      mostRecent([piece('A', { created: at(3) }), piece('B', { created: at(1) }), piece('C', { created: at(2) })]),
    ).toBe(1);
    // Made A, C, B: B is the latest.
    expect(
      mostRecent([piece('A', { created: at(1) }), piece('B', { created: at(3) }), piece('C', { created: at(2) })]),
    ).toBe(4);
  });

  it('not a drag on the Assignments page, a folder, or the order the pieces are stored in', () => {
    const made = () => [piece('A', { created: at(1) }), piece('B', { created: at(3) }), piece('C', { created: at(2) })];
    expect(mostRecent(made())).toBe(4);
    // Dragged so that B is at the top and A at the bottom.
    const dragged = made();
    [3, 1, 2].forEach((place, i) => (dragged[i].display_order = place));
    expect(mostRecent(dragged)).toBe(4);
    // Filed in folders, C in the last one.
    const filed = made();
    ['m2', 'm1', 'm3'].forEach((folder, i) => (filed[i].moduleId = folder));
    expect(mostRecent(filed)).toBe(4);
    // Stored the other way round, as another load might send them.
    expect(mostRecent(made().reverse())).toBe(4);
    expect(mostRecent([made()[2], made()[0], made()[1]])).toBe(4);
  });

  it('loaded pieces made in the same instant: a fixed order by id, in any stored order', () => {
    // (Two pieces made on this device in one instant are further down.)
    const batch = () => ['B', 'C', 'A'].map(id => piece(id, { created_at: at(5) }));
    expect(mostRecent(batch())).toBe(2); // A, B, C by id: C is last
    expect(mostRecent(batch().reverse())).toBe(2);
    // Two in the same instant, one made after them: the later one is last.
    expect(
      mostRecent([
        piece('C', { created_at: at(5) }),
        piece('B', { created_at: at(5) }),
        piece('A', { created_at: at(6) }),
      ]),
    ).toBe(1);
  });

  it('no time known for any piece (a class loaded before the server sends it): a fixed order by id', () => {
    const loaded = () => ['B', 'C', 'A'].map(id => piece(id, { noTime: true }));
    expect(mostRecent(loaded())).toBe(2);
    expect(mostRecent(loaded().reverse())).toBe(2);
    expect(mostRecent(loaded().map((a, i) => Object.assign(a, { display_order: 3 - i })))).toBe(2);
  });

  it('a piece with no time known counts before one that has a time', () => {
    // A and C were loaded with no time; B was made on this device since.
    expect(
      mostRecent([piece('A', { noTime: true }), piece('C', { noTime: true }), piece('B', { created: at(1) })]),
    ).toBe(4);
    // The same whatever the ids say.
    expect(
      mostRecent([piece('B', { noTime: true }), piece('C', { noTime: true }), piece('A', { created: at(1) })]),
    ).toBe(1);
  });

  it('the server’s created_at is read for a loaded piece; a piece that also has this device’s time is read by that', () => {
    // A carries the server's 9:30 and this device's 9:00 (a copy made here of
    // a loaded piece carries both). The device's time is the one read, so A
    // is the earliest and C, at 9:20, the latest.
    expect(
      mostRecent([
        piece('A', { created_at: '2026-10-01T09:30:00+00:00', created: at(0) }),
        piece('B', { created_at: '2026-10-01T09:10:00+00:00' }),
        piece('C', { created_at: '2026-10-01T09:20:00+00:00' }),
      ]),
    ).toBe(2);
    // With the server's time alone, A at 9:30 is the latest.
    expect(
      mostRecent([
        piece('A', { created_at: '2026-10-01T09:30:00+00:00' }),
        piece('B', { created_at: '2026-10-01T09:10:00+00:00' }),
        piece('C', { created_at: '2026-10-01T09:20:00+00:00' }),
      ]),
    ).toBe(1);
    // A server time and a device time are one scale: C, made here at 9:25, sits between.
    expect(
      mostRecent([
        piece('A', { created_at: '2026-10-01T09:30:00+00:00' }),
        piece('B', { created_at: '2026-10-01T09:10:00+00:00' }),
        piece('C', { created: at(25) }),
      ]),
    ).toBe(1);
    // Written with another offset, it is the same moment: 02:40 at -07:00 is 09:40 UTC.
    expect(
      mostRecent([
        piece('A', { created_at: '2026-10-01T09:30:00+00:00' }),
        piece('B', { created_at: '2026-10-01T02:40:00-07:00' }),
        piece('C', { created_at: '2026-10-01T09:20:00Z' }),
      ]),
    ).toBe(4);
  });

  it('times are read to the millisecond: the server’s microseconds beyond that do not order two pieces', () => {
    expect(_pieceMadeAt({ created_at: '2026-10-01T09:00:00.123456+00:00' })).toBe(Date.UTC(2026, 9, 1, 9, 0, 0, 123));
    expect(_pieceMadeAt({ created: '2026-10-01T09:00:00.123Z' })).toBe(Date.UTC(2026, 9, 1, 9, 0, 0, 123));
    expect(_pieceMadeAt({ created_at: '', created: '' })).toBeNull();
    expect(_pieceMadeAt({ created: 'not a time' })).toBeNull();
    expect(_pieceMadeAt({})).toBeNull();
    // Same millisecond, different microseconds: by id (C is last).
    expect(
      mostRecent([
        piece('C', { created_at: '2026-10-01T09:00:00.123100+00:00' }),
        piece('B', { created_at: '2026-10-01T09:00:00.123900+00:00' }),
        piece('A', { created_at: '2026-10-01T09:00:00.123500+00:00' }),
      ]),
    ).toBe(2);
    // One millisecond later is later.
    expect(
      mostRecent([
        piece('C', { created_at: '2026-10-01T09:00:00.123100+00:00' }),
        piece('B', { created_at: '2026-10-01T09:00:00.123900+00:00' }),
        piece('A', { created_at: '2026-10-01T09:00:00.124000+00:00' }),
      ]),
    ).toBe(1);
  });

  it('the date still comes first: a later date beats being made earlier', () => {
    seed([piece('A'), piece('B'), piece('C')], 'mostRecent');
    orders([score('A', 1, { date: '2026-10-09' }), score('B', 4), score('C', 2)]).forEach(order => {
      graded(order);
      expect(level()).toBe(1); // A is dated later than B and C
      expect(
        getTagScores(CID, 'sam', 'T1')
          .map(e => e.assessmentId)
          .sort(),
      ).toEqual(['A', 'B', 'C']);
      // The last two are C (2) then A (1): down.
      expect(getSectionTrend(CID, 'sam', 'S1')).toBe('down');
      expect(sectionCountedEvidence(CID, 'sam', 'S1').map(e => e.assessmentId)).toEqual(['B', 'C', 'A']);
    });
  });

  it('a score whose piece is no longer in the class counts after same-date pieces that are', () => {
    seed([piece('A'), piece('B')], 'mostRecent');
    orders([score('A', 1), score('B', 4), score('gone', 3)]).forEach(order => {
      graded(order);
      expect(level()).toBe(3);
      expect(sectionCountedEvidence(CID, 'sam', 'S1').map(e => e.assessmentId)).toEqual(['A', 'B', 'gone']);
    });
  });

  it('samePieceDateOrder gives a screen the same order', () => {
    seed([piece('C', { created: at(1) }), piece('A', { created: at(2) })], 'mostRecent');
    expect(samePieceDateOrder(CID, 'C', 'A')).toBeLessThan(0);
    expect(samePieceDateOrder(CID, 'A', 'C')).toBeGreaterThan(0);
    expect(samePieceDateOrder(CID, 'A', 'A')).toBe(0);
    expect(samePieceDateOrder(CID, 'gone', 'A')).toBeGreaterThan(0);
    expect(samePieceDateOrder(CID, 'A', 'gone')).toBeLessThan(0);
    expect(samePieceDateOrder(CID, 'gone-a', 'gone-b')).toBeLessThan(0);
    expect(window.Calc.samePieceDateOrder).toBe(samePieceDateOrder);
  });
});

/* A piece made on this device keeps this device's time until the class is
   next loaded, and in that time its id changes: it is made under a local id
   ('s' and the time) and takes the server's id when its save lands. Nothing
   a grade shows may move at that moment. */
describe('a piece made on this device and not loaded since', () => {
  afterEach(drop);
  const LOCAL_1 = 's1790000000000aaaaaaaa';
  const LOCAL_2 = 's1790000000000bbbbbbbb';
  // The server's ids: every one sorts before a local id.
  const UUID_LOW = '1a000000-0000-4000-8000-000000000001';
  const UUID_MID = '5f000000-0000-4000-8000-000000000002';
  const UUID_HIGH = 'e9000000-0000-4000-8000-000000000003';
  const counted = () => sectionCountedEvidence(CID, 'sam', 'S1').map(e => e.assessmentId);

  describe('a duplicate of a loaded piece', () => {
    /* The Assignments page's Duplicate copies the whole piece, the server's
       created_at with it, and gives the copy this device's time. The
       original is scored 4 and the copy 2. */
    const original = () => piece(UUID_MID, { title: 'Lab', created_at: '2026-10-01T09:00:00.000000+00:00' });
    const duplicate = id =>
      Object.assign(structuredClone(original()), { id, title: 'Lab (Copy)', created: '2026-10-08T17:00:00.000Z' });
    const both = id => {
      seed([original(), duplicate(id)], 'mostRecent');
      const got = orders([score(UUID_MID, 4), score(id, 2)]).map(order => {
        graded(order);
        expect(counted()).toEqual([UUID_MID, id]);
        return level();
      });
      expect(new Set(got).size).toBe(1);
      return got[0];
    };

    it('counts after its original from the moment it is made', () => {
      expect(both(LOCAL_1)).toBe(2);
    });

    it('and still does when its save lands, whichever way the server’s id sorts', () => {
      expect(both(UUID_LOW)).toBe(2); // before the original's id
      expect(both(UUID_HIGH)).toBe(2); // after it
    });

    it('and after the next load, when it has its own time from the server', () => {
      seed(
        [original(), piece(UUID_LOW, { title: 'Lab (Copy)', created_at: '2026-10-08T17:00:01.250000+00:00' })],
        'mostRecent',
      );
      orders([score(UUID_MID, 4), score(UUID_LOW, 2)]).forEach(order => {
        graded(order);
        expect(level()).toBe(2);
      });
    });

    it('this device’s time is read first: a piece has both only when it was copied here', () => {
      const copy = duplicate(LOCAL_1);
      expect(copy.created_at).toBe('2026-10-01T09:00:00.000000+00:00');
      expect(_pieceMadeAt(copy)).toBe(Date.UTC(2026, 9, 8, 17, 0, 0));
      // A time this device wrote that cannot be read leaves the server's.
      expect(_pieceMadeAt({ created: 'not a time', created_at: '2026-10-01T09:00:00+00:00' })).toBe(
        Date.UTC(2026, 9, 1, 9, 0, 0),
      );
    });
  });

  describe('two pieces made here in the same instant', () => {
    /* First is scored 4, Second 1. They are stored in the order made: a new
       piece goes on the end of the class's list, and a drag or a save does
       not move it. */
    const pair = (firstId, secondId) => [
      piece(firstId, { title: 'First', created: at(5) }),
      piece(secondId, { title: 'Second', created: at(5) }),
    ];
    const reading = (firstId, secondId) => {
      seed(pair(firstId, secondId), 'mostRecent');
      const got = orders([score(firstId, 4), score(secondId, 1)]).map(order => {
        graded(order);
        return [level(), counted().join(' > '), getSectionTrend(CID, 'sam', 'S1')].join(' | ');
      });
      expect(new Set(got).size).toBe(1);
      return got[0];
    };

    it('count in the order they are stored, whatever their ids: a save landing moves no value', () => {
      // Second (1) is the most recent, after First (4): down.
      const same = (firstId, secondId) =>
        expect(reading(firstId, secondId)).toBe('1 | ' + firstId + ' > ' + secondId + ' | down');
      same(LOCAL_1, LOCAL_2);
      // The local ids the other way round.
      same(LOCAL_2, LOCAL_1);
      // The first piece's save lands: its id now sorts before the second's (it did already).
      same(UUID_MID, LOCAL_2);
      // The second's lands first: its id now sorts before the first's.
      same(LOCAL_1, UUID_MID);
      // Both have landed, the server's ids either way round.
      same(UUID_LOW, UUID_HIGH);
      same(UUID_HIGH, UUID_LOW);
    });

    it('stored the other way round, the other one is later', () => {
      seed(pair(LOCAL_1, LOCAL_2).reverse(), 'mostRecent');
      graded([score(LOCAL_1, 4), score(LOCAL_2, 1)]);
      expect(level()).toBe(4);
      expect(counted()).toEqual([LOCAL_2, LOCAL_1]);
    });

    it('a drag does not move them', () => {
      const dragged = pair(UUID_HIGH, UUID_LOW);
      dragged[0].display_order = 2;
      dragged[1].display_order = 1;
      seed(dragged, 'mostRecent');
      graded([score(UUID_LOW, 1), score(UUID_HIGH, 4)]);
      expect(level()).toBe(1);
    });
  });

  describe('a loaded piece and a piece made here in the same millisecond', () => {
    // The loaded piece is scored 4, the one made here 1.
    const loaded = id => piece(id, { title: 'Loaded', created_at: at(5) });
    const here = id => piece(id, { title: 'Made Here', created: at(5) });

    it('the loaded one counts first, whatever the ids and wherever each is stored', () => {
      [
        [UUID_MID, LOCAL_1],
        [UUID_MID, UUID_LOW],
        [UUID_MID, UUID_HIGH],
      ].forEach(([loadedId, hereId]) => {
        [
          [loaded(loadedId), here(hereId)],
          [here(hereId), loaded(loadedId)],
        ].forEach(list => {
          seed(list, 'mostRecent');
          orders([score(loadedId, 4), score(hereId, 1)]).forEach(order => {
            graded(order);
            expect(level()).toBe(1);
            expect(counted()).toEqual([loadedId, hereId]);
          });
        });
      });
    });

    it('with two loaded pieces in that millisecond too, there is still one order', () => {
      // By id among the loaded, then the one made here: in every stored order.
      orders([loaded(UUID_HIGH), loaded(UUID_MID), here(UUID_LOW)]).forEach(list => {
        seed(list, 'mostRecent');
        graded([score(UUID_LOW, 1), score(UUID_MID, 3), score(UUID_HIGH, 4)]);
        expect(counted()).toEqual([UUID_MID, UUID_HIGH, UUID_LOW]);
        expect(level()).toBe(1);
      });
    });
  });
});

describe('ties the list cannot settle are still fixed', () => {
  afterEach(drop);

  it('two same-date scores whose pieces are both gone from the class: by the pieces’ ids', () => {
    seed([piece('A')], 'mostRecent');
    orders([score('gone-b', 4), score('gone-a', 1), score('A', 2)]).forEach(order => {
      graded(order);
      expect(sectionCountedEvidence(CID, 'sam', 'S1').map(e => e.assessmentId)).toEqual(['A', 'gone-a', 'gone-b']);
      expect(level()).toBe(4);
    });
  });

  it('two scores of one piece under keys the piece does not list: by the keys', () => {
    // A rubric piece with two entries left under criteria of another rubric,
    // both feeding T1. Neither is evidence; their order is fixed all the same.
    seed([piece('A')], 'mostRecent');
    const x = { assessmentId: 'A', tagId: 'zz-old', score: 1, date: DAY };
    const y = { assessmentId: 'A', tagId: 'aa-old', score: 4, date: DAY };
    orders([x, y, score('A', 3)]).forEach(order => {
      graded(order);
      expect(
        _orderedEntries(CID, 'sam')
          .map(e => e.tagId)
          .join(),
      ).toBe('T1,aa-old,zz-old');
      expect(level()).toBe(3);
    });
  });
});

describe('the one place the order of same-date pieces is decided', () => {
  // calc.js as a script here: its tests stand their own _sameDatePieceOrder in for calc.js's, which a module's own calls would not reach.
  calcAsScript();

  afterEach(drop);

  it('_pieceOrderFacts names what is known about each piece: its id, when it was made, whether here, and its place', () => {
    seed(
      [
        piece('A', { display_order: 2, moduleId: 'm2', noTime: true }),
        piece('B', { created: '2026-10-05T17:00:00.000Z' }),
        piece('C', { created_at: '2026-10-05T16:00:00.250000+00:00', created: '2026-10-05T17:30:00.000Z' }),
      ],
      'mostRecent',
    );
    expect(_pieceOrderFacts(CID)).toEqual([
      { id: 'A', made: null, here: false, stored: 0 },
      { id: 'B', made: Date.UTC(2026, 9, 5, 17, 0, 0), here: true, stored: 1 },
      // This device's time, not the server's 16:00.
      { id: 'C', made: Date.UTC(2026, 9, 5, 17, 30, 0), here: true, stored: 2 },
    ]);
  });

  it('changing _sameDatePieceOrder alone changes every reading of same-date work', () => {
    seed([piece('A'), piece('B'), piece('C')], 'mostRecent');
    graded([score('A', 1), score('B', 4), score('C', 2)]);
    expect(level()).toBe(2);
    expect(getSectionTrend(CID, 'sam', 'S1')).toBe('down');
    const asBuilt = _sameDatePieceOrder;
    try {
      // Read the other way round.
      _sameDatePieceOrder = (x, y) => asBuilt(y, x);
      clearProfCache();
      expect(level()).toBe(1);
      expect(getSectionTrend(CID, 'sam', 'S1')).toBe('down'); // B 4 then A 1
      expect(sectionCountedEvidence(CID, 'sam', 'S1').map(e => e.assessmentId)).toEqual(['C', 'B', 'A']);
    } finally {
      _sameDatePieceOrder = asBuilt;
      clearProfCache();
    }
  });
});

describe('the scores of one piece count in the order the piece lists them', () => {
  afterEach(drop);

  it('a rubric: two criteria feeding one competency count in the rubric’s order', () => {
    seed([piece('lab', { rubricId: 'R', tagIds: ['T1'] })], 'mostRecent');
    _cache.rubrics[CID] = [
      {
        id: 'R',
        name: 'Lab',
        criteria: [
          { id: 'c-method', name: 'Method', tagIds: ['T1'] },
          { id: 'c-data', name: 'Data', tagIds: ['T1'] },
        ],
      },
    ];
    const method = { assessmentId: 'lab', tagId: 'c-method', score: 2, date: DAY };
    const data = { assessmentId: 'lab', tagId: 'c-data', score: 4, date: DAY };
    orders([method, data]).forEach(order => {
      graded(order);
      expect(level()).toBe(4); // Data is the second criterion
      expect(getTagScores(CID, 'sam', 'T1').map(e => e.criterionId)).toEqual(['c-method', 'c-data']);
      // The section's evidence and its trend read the criteria in the same order: Method's 2, then Data's 4.
      expect(sectionCountedEvidence(CID, 'sam', 'S1').map(e => e.criterionId)).toEqual(['c-method', 'c-data']);
      expect(getSectionTrend(CID, 'sam', 'S1')).toBe('up');
      setMethod('decayingAvg');
      expect(level()).toBeCloseTo(2 * 0.35 + 4 * 0.65, 12);
      setMethod('mostRecent');
    });
    // Reorder the rubric's criteria: Method is now second.
    _cache.rubrics[CID][0].criteria.reverse();
    orders([method, data]).forEach(order => {
      graded(order);
      expect(level()).toBe(2);
    });
  });

  it('a piece on two competencies: its overall level adds them in the piece’s order', () => {
    seed([piece('essay', { tagIds: ['T1', 'T2'] })], 'average');
    const ask = { assessmentId: 'essay', tagId: 'T1', score: 3, mod: 1, date: DAY };
    const plan = { assessmentId: 'essay', tagId: 'T2', score: 2, mod: -1, date: DAY };
    const got = orders([ask, plan]).map(order => {
      graded(order);
      return getAssessmentOverallScore(CID, 'sam', 'essay');
    });
    expect(new Set(got).size).toBe(1);
    expect(got[0]).toBeCloseTo((3 + 1 / 3 + 2 - 1 / 3) / 2, 12);
  });

  it('a piece on three competencies: the very same number in all six score-list orders', () => {
    // 3+, 1− and 2+ add up differently, in the last decimal place, in different orders.
    seed([piece('essay', { tagIds: ['T1', 'T2', 'T3'] })], 'average');
    _cache.learningMaps[CID].sections.push({
      id: 'S3',
      subject: 'SUB',
      name: 'Report',
      tags: [{ id: 'T3', label: 'Report' }],
    });
    const entries = [
      { assessmentId: 'essay', tagId: 'T1', score: 3, mod: 1, date: DAY },
      { assessmentId: 'essay', tagId: 'T2', score: 1, mod: -1, date: DAY },
      { assessmentId: 'essay', tagId: 'T3', score: 2, mod: 1, date: DAY },
    ];
    const sums = orders(entries).map(order => order.reduce((t, e) => t + scoreModValue(e), 0));
    // The plain sums really do differ by order; the piece's level must not.
    expect(new Set(sums).size).toBeGreaterThan(1);
    const got = orders(entries).map(order => {
      graded(order);
      return getAssessmentOverallScore(CID, 'sam', 'essay');
    });
    expect(new Set(got).size).toBe(1);
    expect(got[0]).toBe((scoreModValue(entries[0]) + scoreModValue(entries[1]) + scoreModValue(entries[2])) / 3);
  });
});

describe('a section with two competencies', () => {
  afterEach(drop);

  it('the trend follows the order the pieces were made across its competencies, not their order in the section', () => {
    // One section holding T1 then T2. Made first: a piece on T2 scored 4.
    // Made second: a piece on T1 scored 1. Same date.
    seed([piece('first', { tagIds: ['T2'] }), piece('second', { tagIds: ['T1'] })], 'mostRecent');
    _cache.learningMaps[CID].sections = [
      {
        id: 'S1',
        subject: 'SUB',
        name: 'Inquiry',
        tags: [
          { id: 'T1', label: 'Ask' },
          { id: 'T2', label: 'Plan' },
        ],
      },
    ];
    const first = { assessmentId: 'first', tagId: 'T2', score: 4, date: DAY };
    const second = { assessmentId: 'second', tagId: 'T1', score: 1, date: DAY };
    orders([first, second]).forEach(order => {
      graded(order);
      expect(sectionCountedEvidence(CID, 'sam', 'S1').map(e => e.assessmentId)).toEqual(['first', 'second']);
      // The most recent is the second piece's 1, after the first piece's 4.
      expect(getSectionTrend(CID, 'sam', 'S1')).toBe('down');
      expect(evidenceChange(sectionCountedEvidence(CID, 'sam', 'S1'))).toMatchObject({ first: 4, last: 1, dir: -1 });
    });
  });
});

describe('the same in returned-only grades', () => {
  afterEach(drop);

  it('the returned set’s order does not matter either', () => {
    seed([piece('A'), piece('B'), piece('C')], 'mostRecent');
    graded([score('A', 1), score('B', 4), score('C', 2)]);
    orders([score('A', 1), score('B', 4), score('C', 2)]).forEach(order => {
      globalThis.getReturnedScores = () => ({ sam: order });
      clearProfCache();
      METHODS.forEach(method => {
        setMethod(method);
        expect(withReturnedOnly(level), method).toBe(level());
      });
      setMethod('mostRecent');
      expect(withReturnedOnly(level)).toBe(2);
    });
  });
});

/* ── The property: shuffle every score list, get the golden file ── */

// A seeded shuffle (mulberry32, Fisher–Yates), so a failure can be run again.
function shuffler(seed) {
  let a = seed >>> 0;
  const random = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return list => {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
}
function shuffled(scores, seed) {
  const shuffle = shuffler(seed);
  const out = {};
  Object.keys(scores).forEach(sid => (out[sid] = shuffle(scores[sid])));
  return out;
}

describe('no grade depends on the order of a student’s score list', () => {
  const SEEDS = [1, 7, 20261109, 4242];
  const CLASSES = [
    ['demo-science-8', loadDemoClass],
    ['eval-history-12', loadEvalClass],
  ];
  const golden = JSON.parse(readFileSync(GOLDEN, 'utf-8'));
  const asText = record => JSON.stringify(canonical(record, ''), null, 2);
  const results = {};
  let wasDemo;

  beforeAll(() => {
    wasDemo = window.isDemoMode;
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(FROZEN_AT));
    CLASSES.forEach(([name, load]) => {
      const cid = load();
      const original = getScores(cid);
      const moved = [];
      const run = { allWork: [], returnedOnly: [], moved };
      SEEDS.forEach(seed => {
        // All work, read from a shuffled working copy.
        const mixed = shuffled(original, seed);
        moved.push(Object.keys(original).filter(sid => original[sid].some((e, i) => mixed[sid][i] !== e)).length);
        _cache.scores[cid] = mixed;
        clearProfCache();
        run.allWork.push(asText(recordClass(cid).record));
        // Returned only: the working copy as it was, the returned set shuffled another way.
        _cache.scores[cid] = original;
        const returnedSet = shuffled(original, seed + 1000);
        globalThis.getReturnedScores = () => returnedSet;
        clearProfCache();
        run.returnedOnly.push(asText(withReturnedOnly(() => recordClass(cid).record)));
        delete globalThis.getReturnedScores;
      });
      _cache.scores[cid] = original;
      clearProfCache();
      results[name] = run;
    });
  }, 120000);

  afterAll(() => {
    delete globalThis.getReturnedScores;
    vi.useRealTimers();
    window.isDemoMode = wasDemo;
    CURRICULUM_INDEX = null;
    localStorage.clear();
    clearProfCache();
  });

  it.each(CLASSES)('%s: the shuffles really moved the scores', name => {
    // Nearly every student's list came out in a new order, every time.
    results[name].moved.forEach(n =>
      expect(n).toBeGreaterThanOrEqual(Object.keys(golden.classes[name].views.year.levels).length - 1),
    );
  });

  it.each(CLASSES)('%s: all work, shuffled, is the golden file', name => {
    const want = asText(golden.classes[name]);
    results[name].allWork.forEach((got, i) => expect(got === want, 'seed ' + SEEDS[i]).toBe(true));
  });

  it.each(CLASSES)('%s: returned only, shuffled, is the golden file', name => {
    const want = asText(golden.classes[name]);
    results[name].returnedOnly.forEach((got, i) => expect(got === want, 'seed ' + SEEDS[i]).toBe(true));
  });
});
