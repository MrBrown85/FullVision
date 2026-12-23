// The one call behind the Observations page, on the web and on the Mac.
import { expect, it } from 'vitest';
import { toClassId } from '../../../data-api/ids.ts';
import { NO_FILTERS } from '../model/filters.ts';
import { readObservations } from '../model/page.ts';
import { ana, ben, madeNote, resilience } from './made.ts';

const TERM = { number: 1, name: 'Term 1', starts: '2026-09-08', ends: '2026-11-13' };
type Door = NonNullable<Parameters<typeof readObservations>[2]>;
const secret = madeNote({ type: 'concern', text: 'Upset about home', isOpenConcern: true });
const door: Door = {
  readClassState: () => 'here',
  readMayHaveOlder: () => false,
  readOlderComing: () => false,
  readClassObservations: () => [secret, madeNote({ studentId: ben.id, text: 'Led the lab' })],
  readStudents: () => [ana, ben],
  readTerms: () => [TERM],
  readMap: () => [],
  readTags: () => [{ name: 'Tags', tags: [resilience] }],
  readToday: () => '2026-10-16',
};
const read = (more: Partial<Door> = {}, filters = NO_FILTERS, uncovered: readonly string[] = []) =>
  readObservations(toClassId('sci'), { limit: 50, uncovered, filters }, { ...door, ...more });

it('gives the whole page as plain values, which reach the Mac unchanged', () => {
  const page = read({}, { ...NO_FILTERS, students: [ben.id] });
  expect(page.feed.days[0]).toMatchObject({ name: 'Today', count: '1 Observation' });
  expect(page.chips.map(({ text }) => text)).toEqual(['Ben Lee']);
  expect(page).toMatchObject({ isFiltered: true, hasTerms: true, tags: [{ name: 'Tags' }] });
  expect(JSON.parse(JSON.stringify(page))).toEqual(page);
});

it('lets go of a picked student who has since been withdrawn', () => {
  const picking = { ...NO_FILTERS, students: [ben.id] };
  const gone = read({ readStudents: () => [ana], readClassObservations: () => [madeNote({})] }, picking);
  expect(gone).toMatchObject({ chips: [], isFiltered: false });
  expect(gone.feed.days[0]?.cards).toHaveLength(1);
});

it('hands over no private words until their card is asked for (F5)', () => {
  expect(JSON.stringify(read())).not.toContain(secret.text);
  expect(JSON.stringify(read({}, NO_FILTERS, [`${ana.id}|${secret.id}`]))).toContain(secret.text);
});

it('says there are none only of a class that loaded, with nothing on its way (E6)', () => {
  const title = (more: Partial<Door>) => read({ readClassObservations: () => [], ...more }).feed.empty?.title;
  expect(title({})).toBe('No Observations Yet');
  expect(title({ readClassState: () => 'failed' })).toBe('Observations Didn’t Load');
  expect(title({ readMayHaveOlder: () => true, readOlderComing: () => true })).toBe('Checking for updates…');
});
