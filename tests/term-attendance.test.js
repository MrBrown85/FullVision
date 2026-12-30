/**
 * Attendance on the Term Questionnaire (Colin, 2026-10-24): at each report
 * the teacher copies the totals to date from MyEd. FullVision works out the
 * change since the last report that has totals, so nobody subtracts; the
 * report card prints both, and the comment can say it in a sentence.
 */
import './setup.js';
import { beforeEach, describe, expect, it } from 'vitest';

const CID = 'term-attendance';
const MAX = { id: 'stu-max', firstName: 'Max', lastName: 'Lind', pronouns: 'he/him' };

describe('term attendance', () => {
  beforeEach(() => {
    localStorage.clear();
    delete _cache.termRatings[CID];
  });

  it('works out this term against the last report with totals', () => {
    saveTermAttendance(CID, MAX.id, 'term-1', 4, 3);
    saveTermAttendance(CID, MAX.id, 'term-3', '10', '5');
    const att = getTermAttendance(CID, MAX.id, 'term-3');
    expect(att).toMatchObject({ absences: 10, lates: 5, prevAbsences: 4, prevLates: 3 });
    expect(att.absencesThisTerm).toBe(6);
    expect(att.latesThisTerm).toBe(2);
    expect(att.absencesPrevTerm).toBe('term-1');
  });

  it('counts the first report of the year as this term too', () => {
    saveTermAttendance(CID, MAX.id, 'term-1', 4, 0);
    const att = getTermAttendance(CID, MAX.id, 'term-1');
    expect(att.absencesThisTerm).toBe(4);
    expect(att.latesThisTerm).toBe(0);
    expect(att.prevAbsences).toBeNull();
  });

  it('clears a blank box and refuses negatives', () => {
    saveTermAttendance(CID, MAX.id, 'term-2', '', -3);
    const att = getTermAttendance(CID, MAX.id, 'term-2');
    expect(att.absences).toBeNull();
    expect(att.lates).toBeNull();
  });

  it('keeps the questionnaire’s other answers', () => {
    upsertTermRating(CID, MAX.id, 'term-2', { workHabits: 3, narrative: '<p>Hi.</p>' });
    saveTermAttendance(CID, MAX.id, 'term-2', 2, 1);
    const r = getStudentTermRating(CID, MAX.id, 'term-2');
    expect(r).toMatchObject({ workHabits: 3, narrative: '<p>Hi.</p>', absences: 2, lates: 1 });
  });

  it('says the year’s attendance in one sentence', () => {
    const say = (absences, lates) => ReportBlocks.attendanceSentence(MAX, { absences, lates });
    expect(say(10, 5)).toBe('Max has missed 10 classes this year and has been late 5 times.');
    expect(say(1, 1)).toBe('Max has missed 1 class this year and has been late 1 time.');
    expect(say(3, 0)).toBe('Max has missed 3 classes this year and has not been late.');
    expect(say(0, 0)).toBe('Max has not missed any classes this year and has always been on time.');
    expect(say(2, null)).toBe('Max has missed 2 classes this year.');
    expect(say(null, null)).toBe('');
  });

  it('keeps only whole numbers from 0 to 200: no rounding, no huge numbers', () => {
    saveTermAttendance(CID, MAX.id, 'term-2', 2.7, '1.2');
    expect(getTermAttendance(CID, MAX.id, 'term-2')).toMatchObject({ absences: null, lates: null });
    saveTermAttendance(CID, MAX.id, 'term-2', 99999999, '1e+21');
    expect(getTermAttendance(CID, MAX.id, 'term-2')).toMatchObject({ absences: null, lates: null });
    saveTermAttendance(CID, MAX.id, 'term-2', '200', 0);
    expect(getTermAttendance(CID, MAX.id, 'term-2')).toMatchObject({ absences: 200, lates: 0 });
    saveTermAttendance(CID, MAX.id, 'term-2', 201, '7');
    expect(getTermAttendance(CID, MAX.id, 'term-2')).toMatchObject({ absences: null, lates: 7 });
  });
});

describe('Report 2 with Report 1’s attendance blank (Colin, 2026-11-03: “Year total, no ‘this term’”)', () => {
  // The teacher left Report 1's attendance blank and entered Max's year
  // total of 14 at Report 2: nobody knows how many of the 14 were this term.
  beforeEach(() => {
    localStorage.clear();
    delete _cache.termRatings[CID];
    _cache.students[CID] = [MAX];
    COURSES[CID] = { id: CID, name: 'Science 8', gradingSystem: 'proficiency' };
    saveTermAttendance(CID, MAX.id, 'term-2', 14, '');
  });

  it('knows this term’s share is unknown, not the whole total', () => {
    const att = getTermAttendance(CID, MAX.id, 'term-2');
    expect(att).toMatchObject({ absences: 14, absencesThisTerm: null, termUnknown: true });
    // Report 1 has its totals: the share is known again.
    saveTermAttendance(CID, MAX.id, 'term-1', 5, '');
    expect(getTermAttendance(CID, MAX.id, 'term-2')).toMatchObject({ absencesThisTerm: 9, termUnknown: false });
    // Report 1 itself has no earlier report.
    expect(getTermAttendance(CID, MAX.id, 'term-1')).toMatchObject({ absencesThisTerm: 5, termUnknown: false });
  });

  it('Generate states the year total with no “this term” sentence', () => {
    const ctx = CommentBank.context(CommentBank.facts(CID, MAX, 'term-2'), {});
    const habits = CommentBank.parts(ctx, '', { more: { habits: true } })[0];
    const att = habits.rows.filter(r => r.group === 'Attendance').map(r => r.text);
    // Every absences-only frame says the year ("so far this year" or "so far"),
    // so all six are offered; none says "this term".
    expect(att).toHaveLength(6);
    att.forEach(t => {
      expect(t).toMatch(/14 classes/);
      expect(t).not.toMatch(/this term/i);
      expect(t).toMatch(/so far/i);
    });
    for (let seed = 1; seed <= 20; seed++) {
      const d = CommentBank.draft(ctx, { seed });
      const said = d.sentences.filter(x => x.step === 'attendance').map(x => x.text);
      expect(said).toHaveLength(1);
      expect(said[0]).toMatch(/14 classes/);
      expect(said[0]).not.toMatch(/this term/i);
    }
  });

  it('offers no teacher-written attendance sentence that says “this term”', () => {
    const ctx = CommentBank.context(CommentBank.facts(CID, MAX, 'term-2'), {});
    const mine = text => ({
      id: 'mine:t',
      part: 'habits',
      group: 'Attendance',
      text,
      needs: ['absentCount'],
      claims: ['attendance'],
      mine: true,
      src: 'yours',
    });
    expect(CommentBank.fits(mine('This term, {he} has missed {absentCount} classes.'), ctx)).toBe(false);
    expect(CommentBank.fits(mine('{He} has missed {absentCount} classes so far this year.'), ctx)).toBe(true);
  });
});

describe('the comment says the year’s total (Colin, 2026-11-25: “The year’s total”, “so far this year”)', () => {
  // Report 1 had 5 absences and 2 lates; Report 2 has 14 and 6. This term's
  // share is 9 and 4; the comment says 14 and 6.
  beforeEach(() => {
    localStorage.clear();
    delete _cache.termRatings[CID];
    _cache.students[CID] = [MAX];
    COURSES[CID] = { id: CID, name: 'Science 8', gradingSystem: 'proficiency' };
    saveTermAttendance(CID, MAX.id, 'term-1', 5, 2);
    saveTermAttendance(CID, MAX.id, 'term-2', 14, 6);
  });

  it('reads the year’s totals as the facts, and keeps this term’s share for the retired sentences', () => {
    const f = CommentBank.facts(CID, MAX, 'term-2');
    expect([f.absent, f.late]).toEqual([14, 6]);
    expect([f.absentTerm, f.lateTerm]).toEqual([9, 4]);
    expect(CommentBank.attendanceText(f.absent, f.late)).toBe('missed 14 classes and been late six times');
  });

  it('Generate states the year’s totals with “so far this year”, never this term’s share', () => {
    const ctx = CommentBank.context(CommentBank.facts(CID, MAX, 'term-2'), {});
    const habits = CommentBank.parts(ctx, '', { more: { habits: true } })[0];
    const att = habits.rows.filter(r => r.group === 'Attendance').map(r => r.text);
    expect(att.length).toBeGreaterThan(3);
    expect(att.filter(t => /so far this year/i.test(t)).length).toBeGreaterThan(3);
    att.forEach(t => {
      expect(t).toMatch(/14 classes/);
      expect(t).toMatch(/six times/);
      expect(t).not.toMatch(/this term|\b9\b|\bfour times\b/i);
    });
  });
});
