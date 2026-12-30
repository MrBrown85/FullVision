/**
 * Student cards in Demo Mode (shared/data-student-cards.ts): the same
 * contract as the server's (the card-codes design, sections 2, 4, 7 and 8),
 * on this device. A code is given back once and kept nowhere, and a new
 * card replaces the one named. Signed in: tests/student-cards-signed-in.test.js.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CID,
  CODE,
  ON,
  STUDENTS,
  cardKeys,
  cardsPage,
  everythingKept,
  passwordNotKept,
  seedDemo,
  storedCards,
  todays,
} from './helpers/student-cards-class.js';

cardsPage();

describe('Demo Mode: the same contract, on this device', () => {
  beforeEach(() => seedDemo());
  const firsts = ids => ids.map(enrollment_id => ({ enrollment_id, replaces: null }));

  it('making cards returns each code once, eight characters; the saved card keeps no code or password', async () => {
    expect((await listStudentCards(CID)).data).toEqual([]);
    const keptBefore = everythingKept();
    const out = (await makeStudentCards(CID, firsts(['s1', 's2', 's3']))).data;
    expect(out.results.map(r => [r.enrollment_id, r.result, r.seq])).toEqual([
      ['s1', 'made', 1],
      ['s2', 'made', 1],
      ['s3', 'made', 1],
    ]);
    out.results.forEach(r => {
      expect(r.code).toMatch(CODE);
      expect(r.card_id).toBeTruthy();
      expect(r.works_until).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });
    expect(new Set(out.results.map(r => r.code)).size).toBe(3);
    // A password only for the student with nothing on file.
    expect(out.results.map(r => 'password' in r)).toEqual([false, false, true]);
    expect(out.results[2].password).toMatch(/^\d{4}$/);
    // Saved: the cards, and not one code or password.
    const kept = storedCards();
    expect(kept.length).toBe(3);
    kept.forEach(c => {
      expect('code' in c).toBe(false);
      expect('password' in c).toBe(false);
    });
    out.results.forEach(r => expect(everythingKept()).not.toContain(r.code));
    passwordNotKept(keptBefore, out.results[2].password);
    const listed = (await listStudentCards(CID)).data;
    expect(listed.map(c => [c.id, c.enrollment_id, c.seq, c.has_password])).toEqual(
      out.results.map((r, i) => [r.card_id, r.enrollment_id, 1, i === 2]),
    );
    expect(JSON.stringify(listed)).not.toMatch(/"(code|password)":/);
  });

  it('a new card replaces the one named, with the next number; one whose live card is another is changed', async () => {
    const one = (await makeStudentCards(CID, firsts(['s1', 's2']))).data.results;
    const two = (
      await makeStudentCards(CID, [
        { enrollment_id: 's1', replaces: one[0].card_id },
        { enrollment_id: 's2', replaces: null }, // s2 has a card: another tab's view
        { enrollment_id: 'gone', replaces: null },
      ])
    ).data.results;
    expect(two.map(r => [r.enrollment_id, r.result, r.seq || null])).toEqual([
      ['s1', 'made', 2],
      ['s2', 'changed', null],
      ['gone', 'not_found', null],
    ]);
    expect(two[0].code).toMatch(CODE);
    expect(two[0].code).not.toBe(one[0].code);
    expect('code' in two[1]).toBe(false);
    const listed = (await listStudentCards(CID)).data;
    expect(listed.map(c => [c.id, c.seq])).toEqual([
      [two[0].card_id, 2],
      [one[1].card_id, 1],
    ]);
  });

  it('a code and password an older build saved are dropped on read, and from the device', async () => {
    const keptBefore = everythingKept();
    localStorage.setItem(
      'gb-student-cards-' + CID,
      JSON.stringify([{ ...todays(1, 's3'), id: 'old-1', code: 'K7M-4QX', check: 'password', password: '4821' }]),
    );
    const listed = (await listStudentCards(CID)).data;
    expect(listed.length).toBe(1);
    expect(listed[0]).not.toHaveProperty('code');
    expect(listed[0]).not.toHaveProperty('password');
    expect(listed[0].check).toBe('password');
    expect(everythingKept()).not.toContain('K7M-4QX');
    passwordNotKept(keptBefore, '4821');
  });

  it('when the app starts, codes an older build saved are erased for every class at once', () => {
    const old = (id, code) => ({ ...todays(1, 's1'), id, code, check: 'password', password: '4821' });
    const keptBefore = everythingKept();
    localStorage.setItem('gb-student-cards-c-one', JSON.stringify([old('a', 'K7M-4QX')]));
    localStorage.setItem('gb-student-cards-c-two', JSON.stringify([old('b', 'P3R-8WD')]));
    _dropOldCardCodes();
    expect(everythingKept()).not.toMatch(/K7M-4QX|P3R-8WD/);
    passwordNotKept(keptBefore, '4821');
    expect(storedCards('c-one').map(c => c.id)).toEqual(['a']);
    expect(storedCards('c-two').map(c => c.id)).toEqual(['b']);
    // shared/data.ts does this as it loads.
    const src = appSource(new URL('../shared/data-student-cards.ts', import.meta.url));
    expect(src).toMatch(/\n_dropOldCardCodes\(\);\n/);
  });

  it('the list is in roster order and leaves out a student no longer in the class', async () => {
    await makeStudentCards(CID, firsts(['s1', 's3']));
    saveStudents(CID, [STUDENTS[2], STUDENTS[0]]);
    expect((await listStudentCards(CID)).data.map(c => c.enrollment_id)).toEqual(['s3', 's1']);
  });

  it('a card works until the class’s last reporting date, or the next June 30 with none ahead', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-11-10T18:00:00.000Z'));
      expect((await makeStudentCards(CID, firsts(['s1']))).data.results[0].works_until).toBe('2027-06-30');
      seedDemo({
        ...ON,
        reportingTerms: [
          { ordinal: 1, label: 'Term 1', starts_on: '2026-09-08', ends_on: '2026-11-06' },
          { ordinal: 2, label: 'Term 2', starts_on: '2026-11-09', ends_on: '2027-01-29' },
        ],
      });
      localStorage.removeItem('gb-student-cards-' + CID);
      expect((await makeStudentCards(CID, firsts(['s1']))).data.results[0].works_until).toBe('2027-01-29');
      vi.setSystemTime(new Date('2027-07-02T18:00:00.000Z'));
      localStorage.removeItem('gb-student-cards-' + CID);
      expect((await makeStudentCards(CID, firsts(['s1']))).data.results[0].works_until).toBe('2028-06-30');
    } finally {
      vi.useRealTimers();
    }
  });

  it('marking cards printed keeps the time', async () => {
    const made = (await makeStudentCards(CID, firsts(['s1', 's2', 's3']))).data.results;
    const out = (await markStudentCardsPrinted(CID, [made[0].card_id, made[2].card_id])).data;
    expect(out.printed).toBe(2);
    const now = (await listStudentCards(CID)).data;
    expect(now.map(c => c.printed_at)).toEqual([out.printed_at, null, out.printed_at]);
  });

  it('nothing is fetched: Demo Mode never asks the function', async () => {
    let fetched = 0;
    globalThis.fetch = async () => {
      fetched += 1;
      throw new TypeError('no');
    };
    await makeStudentCards(CID, firsts(['s1']));
    expect(fetched).toBe(0);
  });

  it('a class whose student page is off has no cards: nothing is made, read or kept', async () => {
    seedDemo({ return_grades: 'on_return' });
    expect((await listStudentCards(CID)).data).toBe(null);
    expect((await makeStudentCards(CID, firsts(['s1']))).data).toBe(null);
    expect((await markStudentCardsPrinted(CID, ['x'])).data).toBe(null);
    expect(cardKeys()).toEqual([]);
  });

  it('deleting the class takes its cards off the device', async () => {
    await makeStudentCards(CID, firsts(['s1']));
    expect(cardKeys()).toEqual(['gb-student-cards-' + CID]);
    _clearCourseLocalState(CID);
    expect(cardKeys()).toEqual([]);
  });
});
