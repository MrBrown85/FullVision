import { expect, it } from 'vitest';
import { holds, setsWords, starterFrom, starterIn, startersLike } from '../model/starters.ts';
import { collaboration, madeStarter, madeStudent, student, TAGS } from './made.ts';

const strong = madeStarter('Strong collaboration', { context: 'small-group', tags: [collaboration] });
const asked = madeStarter('Asked about astronomy');

it('puts a starter with a word that begins so before one that only holds it', () => {
  expect(startersLike('str', [asked, strong])).toEqual([strong, asked]);
  expect(startersLike('', [asked, strong])).toEqual([asked, strong]);
  expect(startersLike('zebra', [asked, strong])).toEqual([]);
});

it('says what a starter sets', () => {
  expect(setsWords(strong)).toBe('Small group · Collaboration');
  expect(setsWords(asked)).toBe('');
});

it('counts a note as written from a starter only while its sentence is there', () => {
  expect(starterIn('Strong collaboration, again!', strong.text, [strong])).toBe(strong);
  expect(starterIn('Something else', strong.text, [strong])).toBeNull();
  expect(starterIn('Strong collaboration', null, [strong])).toBeNull();
  expect(holds('STRONG  collaboration', strong.text)).toBe(true);
});

it('makes a starter anyone can use: no name, and no shorthand', () => {
  const from = (text: string) => starterFrom(text, [student], TAGS);
  expect(from('Zoë’s work showed care #respect !strength')).toMatchObject({
    text: 'Work showed care',
    type: 'strength',
    tags: [{ name: 'Respect' }],
  });
  expect(from('today Zoë St. Pierre helped @Zoë, twice').text).toBe('Today helped, twice');
  expect(from('Zoëlle helped').text).toBe('Zoëlle helped');
  const ana = madeStudent('Ana', 'Lee');
  expect(starterFrom('Zoë and @ana led', [student], TAGS, [student, ana]).text).toBe('And led');
});
