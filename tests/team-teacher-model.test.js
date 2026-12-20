/**
 * The words and arithmetic of the teacher's group screens (teacher/team-teacher-model.ts; artboards 58, 71, 72; the
 * hooks and the flag off: teacher/team-hooks.ts, teacher-mobile/team-phone.ts).
 */
import './setup.js';
import { describe, expect, it } from 'vitest';

const M = () => window.TeamTeacherModel;
const at = (h, m) => {
  const d = new Date(2026, 10, 24, h, m); // a Tuesday, in the device's own zone
  return d.toISOString();
};

describe('what a group asking says', () => {
  it('writes the asked time with the day on the desktop and without it on the phone', () => {
    expect(M().askedText(at(9, 42), true)).toBe('Asked Tue 9:42');
    expect(M().askedText(at(13, 5), false)).toBe('Asked 1:05');
    expect(M().askedText(at(0, 7), false)).toBe('Asked 12:07');
  });

  it('says what has been added so far, or how many are in the group', () => {
    expect(M().addedText({ photos: 2, writing: false, parts: 0 }, 3, false)).toBe('2 photos added so far');
    expect(M().addedText({ photos: 1, writing: true, parts: 0 }, 3, true)).toBe('1 photo, writing so far');
    expect(M().addedText({ photos: 0, writing: false, parts: 3 }, 2, false)).toBe('3 recorded parts added so far');
    expect(M().addedText({ photos: 0, writing: false, parts: 0 }, 2, false)).toBe('Nothing added yet');
    expect(M().addedText({ photos: 0, writing: false, parts: 0 }, 2, true)).toBe('No work added yet');
    expect(M().addedText({ photos: 0, writing: false, parts: 0 }, 5, false)).toBe('5 in the group');
  });

  it('lists first names, three at most', () => {
    const m = names => names.map(name => ({ name }));
    expect(M().shortNames(m(['Priya Kaur', 'Jordan Kim', 'Liam Chen']))).toBe('Priya, Jordan and Liam');
    expect(M().shortNames(m(['Noor A', 'Sam B']))).toBe('Noor and Sam');
    expect(M().shortNames(m(['Tessa I', 'Anisa J', 'Marcus L', 'Jas G', 'Ethan D']))).toBe(
      'Tessa, Anisa, Marcus and 2 more',
    );
  });
});

describe('the draft of Change Groups', () => {
  const cols = () => [
    ['a', 'b', 'c'],
    ['d', 'e'],
  ];

  it('moves one student to a column, a new group or out, keeping everyone else where they were', () => {
    expect(M().move(cols(), 'b', 1)).toEqual([
      ['a', 'c'],
      ['d', 'e', 'b'],
    ]);
    expect(M().move(cols(), 'b', 'new')).toEqual([['a', 'c'], ['d', 'e'], ['b']]);
    expect(M().move(cols(), 'b', 'none')).toEqual([
      ['a', 'c'],
      ['d', 'e'],
    ]);
  });

  it('Individual takes groups apart and Pair cuts them into twos, but a group with a graded student stays', () => {
    expect(M().regroup(cols(), {}, 'individual')).toEqual([]);
    expect(M().regroup([['a', 'b', 'c', 'd', 'e']], {}, 'pair')).toEqual([
      ['a', 'b'],
      ['c', 'd', 'e'],
    ]);
    expect(M().regroup(cols(), { a: true }, 'individual')).toEqual([['a', 'b', 'c']]);
    expect(M().regroup([['a', 'b', 'c', 'd']], {}, 'pair')).toEqual([
      ['a', 'b'],
      ['c', 'd'],
    ]);
  });
});

describe('the notes a save would show', () => {
  const ctx = over =>
    Object.assign(
      {
        before: [['p', 'j'], ['x']].slice(0, 1).concat([]),
        draft: [],
        locked: {},
        esc: s => s,
        started: sid => sid === 'p' || sid === 'j',
        parts: () => 2,
        first: sid => ({ p: 'Priya', j: 'Jordan', c: 'Cece' })[sid] || sid,
        pronoun: sid => (sid === 'c' ? 'she/her' : ''),
      },
      over,
    );

  it('says two students who each started are joined, the first one first', () => {
    const notes = M().notes(ctx({ before: [['p'], ['j']].map(g => g), draft: [['p', 'j']] }));
    expect(notes.map(n => n.kind)).toEqual(['join']);
    expect(notes[0].html).toContain('Priya and Jordan');
    expect(notes[0].html).toContain("Priya's first");
  });

  it('says a graded student stays, with the pronoun on file', () => {
    const notes = M().notes(ctx({ before: [], draft: [], locked: { c: true } }));
    expect(notes[0].html).toBe('<b>Cece</b> is graded, so she stays on her own.');
  });

  it('counts many graded students and warns about a group of one', () => {
    const many = M().notes(ctx({ before: [], draft: [['p']], locked: { a: true, b: true, c: true, d: true } }));
    expect(many.map(n => n.html)).toEqual([
      '<b>4 students</b> are graded, so they stay where they are.',
      'A group of one is saved as Not in a Group.',
    ]);
  });
});

describe('with the flag off', () => {
  it('draws nothing for the card, the menu or the Inbox', () => {
    // On by default since Dec 1 2026; this is the device that turned it off (?fv-build-off=workTogether).
    localStorage.setItem('fv-build-workTogether', '0');
    try {
      expect(window.TeamHooks.cardButton('sci8', { id: 'sci8a21' })).toBe('');
      expect(window.TeamHooks.menuItem('sci8', { id: 'sci8a21' }, () => 'x')).toBe('');
      expect(window.TeamHooks.inboxCards('sci8')).toBe('');
    } finally {
      localStorage.removeItem('fv-build-workTogether');
    }
  });
  it('is on with nothing set on the device', () => {
    expect(window.BuildFlags.on('workTogether')).toBe(true);
  });
});
