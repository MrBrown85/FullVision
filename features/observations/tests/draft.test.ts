import { expect, it, vi } from 'vitest';
import { toAssessmentId, toClassId, toStarterId } from '../../../data-api/ids.ts';
import type { DraftDoor, Subject } from '../model/draft.ts';
import {
  draftAdded,
  draftTook,
  draftTyped,
  isBegun,
  keyOf,
  openDraft,
  pickedInto,
  starterKept,
  starterOf,
} from '../model/draft.ts';
import { madeStarter, madeStudent, respect, TAGS } from './made.ts';

const [ana, ben, cy] = [madeStudent('Ana', 'Lee'), madeStudent('Ben', 'Cruz'), madeStudent('Cy', 'Wong')];
const work = toAssessmentId('lab');
const one: Subject = { classId: toClassId('sci8'), studentIds: [ana.id], workId: work, canChange: false };
const list: Subject = { ...one, studentIds: [ana.id, ben.id], canChange: true };

const made = () => {
  const addObservation = vi.fn<DraftDoor['addObservation']>(() => 'added');
  const door: DraftDoor = {
    readStudents: () => [ana, { ...ben, flagged: true }, cy],
    readTags: () => [{ name: 'Tags', tags: TAGS }],
    readStarters: () => [],
    addTag: () => null,
    addStarter: () => toStarterId('own'),
    addObservation,
  };
  return { door, addObservation };
};

/** As the words are typed, a space at their end. */
const typed = (about: Subject, text: string) =>
  draftTyped({ ...openDraft(about, null), text }, text.length, made().door).draft;

it('keeps all of a half-written note: its words, its type, its tags and the students added', () => {
  expect(isBegun(openDraft(one, null))).toBe(false);
  const concern = typed(one, 'Shoved a classmate !concern ');
  expect(concern).toMatchObject({ text: 'Shoved a classmate ', note: { type: 'concern' } });
  expect(openDraft(one, concern)).toEqual(concern);
  for (const begun of [typed(one, '#respect '), typed(list, '@cy ')]) {
    expect(begun.text).toBe('');
    expect(isBegun(begun)).toBe(true);
    expect(openDraft(begun.about, begun)).toEqual(begun);
  }
});

it('waits by the student or, begun from a list, by the work, whoever is in the list by then', () => {
  expect(keyOf(one)).not.toBe(keyOf({ ...one, studentIds: [ben.id] }));
  expect(keyOf(one)).not.toBe(keyOf({ ...one, workId: null }));
  const later = { ...list, studentIds: [ana.id] };
  expect(keyOf(list)).toBe(keyOf(later));
  const begun = { ...typed(list, 'Late @cy '), studentIds: [ben.id, cy.id] };
  expect(openDraft(later, begun).studentIds).toEqual([cy.id]);
  expect(openDraft({ ...list, studentIds: [ben.id] }, begun).studentIds).toEqual([ben.id, cy.id]);
});

it('puts a starter’s sentence and what it sets in place of its shorthand', () => {
  const starter = madeStarter('Good', { type: 'strength', tags: [respect] });
  const took = draftTook(typed(one, 'So /go'), { does: 'starter', starter }, { start: 3, end: 6 }, made().door);
  expect(took).toMatchObject({
    draft: { text: 'So Good', note: { type: 'strength', tagIds: [respect.id] } },
    caret: 7,
  });
});

it('adds one for each, and offers to flag those who aren’t after a concern', () => {
  const { door, addObservation } = made();
  const sent = draftAdded({ ...typed(list, 'Late'), text: 'Late @cy !concern' }, [], door);
  expect(addObservation.mock.calls.map(([, { studentId }]) => studentId)).toEqual([ana.id, ben.id, cy.id]);
  expect(addObservation.mock.calls[0]?.[1]).toMatchObject({ text: 'Late', type: 'concern', assessmentId: work });
  expect(sent).toMatchObject({ added: 'added', toFlag: [ana, cy], draft: { text: '', note: { type: null } } });
  expect(isBegun(sent.draft)).toBe(false);
  // Return again, with nothing written: the offer stays, and nothing is wrong.
  expect(draftAdded(sent.draft, sent.toFlag, door)).toEqual({ ...sent, added: null });
  expect(addObservation).toHaveBeenCalledTimes(3);
});

it('keeps the note for those it was refused for, and asks for a student when there is none', () => {
  const { door, addObservation } = made();
  addObservation.mockImplementation((_, { studentId }) => (studentId === ben.id ? 'not found' : 'added'));
  const sent = draftAdded(typed(list, 'Late'), [], door);
  expect(sent).toMatchObject({ added: 'not found', draft: { text: 'Late', studentIds: [ben.id] } });
  expect(draftAdded({ ...typed(list, 'Late'), studentIds: [] }, [], door)).toMatchObject({ added: null });
});

it('makes a starter for anyone, and the note then counts as written from it', () => {
  const { door } = made();
  const draft = typed(one, 'Ana helped a classmate #respect ');
  const starter = starterOf(draft, door);
  expect(starter).toMatchObject({ tagIds: [respect.id] });
  expect(starter.text).not.toContain('Ana');
  expect(starterKept(draft, { ...starter, text: 'helped a classmate' }, door)?.note.sentence).toBe(
    'helped a classmate',
  );
  expect(starterKept(draft, starter, { ...door, addStarter: () => null })).toBeNull();
});

it('takes the students pressed in the class list, and keeps one added in the box when Shift adds another (B9 B10)', () => {
  const blank = openDraft({ ...list, studentIds: [] }, null);
  const onAna = pickedInto(blank, [ana.id], [], false);
  expect(onAna.studentIds).toEqual([ana.id]);
  expect(isBegun(onAna)).toBe(false);
  const withCy = { ...onAna, studentIds: [ana.id, cy.id] };
  expect(pickedInto(withCy, [ana.id, ben.id], [ana.id], true).studentIds).toEqual([ana.id, ben.id, cy.id]);
  expect(pickedInto(withCy, [], [ana.id], true).studentIds).toEqual([cy.id]);
  expect(pickedInto(withCy, [ben.id], [ana.id], false).studentIds).toEqual([ben.id]);
});
