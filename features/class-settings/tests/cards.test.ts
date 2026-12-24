import { expect, it } from 'vitest';
import type { StudentCard } from '../../../data-api/cards.ts';
import { toStudentId } from '../../../data-api/ids.ts';
import type { PageStudent } from '../../../data-api/pageStudents.ts';
import { askFor, askReplace, cardsToHandOut, outcomeSaid, statusSaid, toMake } from '../model/cards.ts';

const student = (name: string): PageStudent => ({
  id: toStudentId(name),
  firstName: name,
  lastName: '',
  name,
  grade: 'class',
  seesGrade: false,
  isPaused: false,
  sent: 0,
  late: 0,
  questions: [],
  reflections: null,
});
const card = (name: string, also: Partial<StudentCard> = {}): StudentCard => ({
  id: `card-${name}`,
  studentId: toStudentId(name),
  number: 1,
  made: '2026-09-08',
  printed: '',
  opened: '',
  locked: '',
  wrongTries: 0,
  until: '',
  needsNew: false,
  ...also,
});
const [ana, ben, cy] = [student('Ana'), student('Ben'), student('Cy')];
const everyone = [ana, ben, cy];
const cards = [card('Ana', { printed: '2026-09-09' }), card('Ben')];

it('leaves a card a student may hold alone, and names the one each replaces (I2, I7, I8)', () => {
  expect(askFor(cards, toMake(cards, everyone))).toEqual([
    { studentId: 'Ben', replaces: 'card-Ben' },
    { studentId: 'Cy', replaces: null },
  ]);
  expect(askReplace(cards, ana, false)?.title).toBe('Replace Ana’s Card?');
  expect(askReplace(cards, ben, false)).toBeNull();
});

it('prints only a card whose code came back (I15, I16)', () => {
  const made = { id: 'new', number: 2, password: '' };
  const both = [
    { ...made, studentId: ben.id, code: 'K7M4-QX2P' },
    { ...made, studentId: ana.id, code: '' },
  ];
  expect(cardsToHandOut(everyone, both).map(each => each.student.name)).toEqual(['Ben']);
});

it('names who still has the old card, and whose stopped with none printed (I17)', () => {
  const now = [card('Ana', { printed: '2026-09-09' }), card('Ben', { id: 'new', number: 2 })];
  const [old = '', stopped = ''] = outcomeSaid(now, everyone, cards);
  expect(old).toContain('1 student still has their old card: Ana.');
  expect(stopped).toContain('Ben. Press Make and Print 2 Cards');
});

it('says a card past its last day before that it is locked (J2)', () => {
  const locked = card('Ana', { locked: '2026-10-01', wrongTries: 5 });
  expect(statusSaid(locked, '2026-10-02').words).toBe('Locked: 5 wrong tries');
  expect(statusSaid({ ...locked, until: '2026-10-01' }, '2026-10-02').words).toBe('Past Its Last Day');
});
