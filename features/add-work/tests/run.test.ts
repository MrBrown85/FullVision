// A student's files leave the page only once the server has them.
import { beforeEach, expect, it, vi } from 'vitest';
import type { Sent } from '../../../data-api/sendWork.ts';
import { readUpload } from '../../../data-api/sendWork.ts';
import { fileReadFor, NO_FILES } from '../model/pile.ts';
import type { Adding } from '../model/run.ts';
import { answered, goingIds, lookedAgain, NOT_RUN, refusedIn, runNamed } from '../model/run.ts';
import { spotsOf } from '../model/spots.ts';
import { noticed } from '../model/where.ts';
import { writesOf } from '../model/writes.ts';
import { inNow } from './adding.ts';
import { file, maple, PLACES, STUDENTS, work } from './made.ts';

vi.mock('../../../data-api/addWork.ts', async () => (await import('./adding.ts')).door());
vi.mock('../../../data-api/sendWork.ts', () => ({ readUpload: vi.fn() }));
beforeEach(() => inNow.clear());

const sent = (more: Partial<Sent>): Sent => ({ state: 'in', why: null, room: 0, upload: '', ...more });
const START: Adding = { pile: noticed(PLACES, fileReadFor(NO_FILES, file('a'), maple)), run: NOT_RUN };
function after(answer: Sent, start = START): Adding {
  const [write] = writesOf(PLACES, start, 'all').students;
  if (!write) throw new Error('Nothing is ready.');
  return answered(start, write, ['hash'], answer);
}
const spot = (adding: Adding) => {
  const student = STUDENTS.find(({ studentId }) => studentId === maple);
  if (!student) throw new Error('No such student.');
  return spotsOf(adding, { ...student, work: inNow.get(maple) ?? null })[0];
};

it('lets files go once they are in, and never sends them twice (R7 R9)', () => {
  const { pile, run } = after(sent({}));
  expect([pile.files, run.added.map(({ studentId }) => studentId), run.tries]).toEqual([[], [maple], []]);
  expect(writesOf(PLACES, { pile, run }, 'all').students).toEqual([]);
});

it('holds files while the server hasn’t answered, then keeps them with the reason when it refuses', () => {
  const going = after(sent({ state: 'going', upload: 'u1' }));
  expect([...goingIds(going.run)]).toEqual(['a']);
  expect(writesOf(PLACES, going, 'all').students).toEqual([]);
  expect(spot(going)).toMatchObject({ isGoing: true, files: [] });

  inNow.set(maple, work());
  vi.mocked(readUpload).mockReturnValue(sent({ state: 'refused', why: 'already_sent' }));
  const back = lookedAgain(going);
  expect(refusedIn(back)).toEqual([{ why: 'already_sent', room: 0 }]);
  // The teacher chooses again: the student's work is not touched by itself.
  expect(spot(back)).toMatchObject({ chosen: null, isReady: false, mustChoose: true, isGoing: false });

  vi.mocked(readUpload).mockReturnValue(sent({}));
  expect(lookedAgain(going).pile.files).toEqual([]);
});

it('gives the files of a student who has left the class back to wait for another', () => {
  const { pile } = after(sent({ state: 'refused', why: 'not_found' }));
  expect(pile.files).toMatchObject([{ studentId: null, note: 'Not added. Maple is no longer in this class.' }]);
});

it('follows a new student to the id the server gives', () => {
  const { run } = after(sent({ state: 'going', upload: 'u1' }));
  expect(runNamed(run, 'maple', 'server').tries[0]?.cell.studentId).toBe('server');
});
