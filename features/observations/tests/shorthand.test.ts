import { describe, expect, it } from 'vitest';
import { finished, parsed, replaced, studentsLike, tagsLike, tokenAt, typesLike } from '../model/shorthand.ts';
import { awareness, collaborating, collaboration, madeStudent, resilience, respect, student, TAGS } from './made.ts';

describe('the shorthand at the caret', () => {
  const at = (text: string, caret = text.length) => tokenAt(text, caret);

  it('is a word that starts with its sign', () => {
    expect(at('Good #res')).toEqual({ sign: '#', sought: 'res', start: 5, end: 9 });
    expect(at('/')).toEqual({ sign: '/', sought: '', start: 0, end: 1 });
    expect(at('With @Zoë')).toMatchObject({ sign: '@', sought: 'Zoë' });
    expect(at('!con later', 4)).toMatchObject({ sign: '!', sought: 'con' });
  });

  it('is not found in other words, after a space, or in an address', () => {
    for (const text of ['', 'and/or', '#res ', 'zoe@sd36.ca', '/a/b', 'Wow!']) expect(at(text)).toBeNull();
  });
});

it('finds a tag by any of its words, and by its whole name first', () => {
  expect(tagsLike('res', TAGS)).toEqual([resilience, respect, awareness]);
  expect(tagsLike('res', [awareness, respect])).toEqual([respect, awareness]);
  expect(tagsLike('collab', TAGS)).toEqual([collaboration, collaborating]);
  expect(tagsLike('respect', TAGS)).toEqual([respect]);
  expect(tagsLike('', TAGS)).toHaveLength(TAGS.length);
  expect(typesLike('')).toHaveLength(4);
  expect(typesLike('co')).toEqual(['concern']);
});

describe('a note with shorthand', () => {
  it('picks what names one thing, and keeps the rest as typed', () => {
    expect(parsed('Worked hard #resilience, with #res !growth', TAGS)).toEqual({
      text: 'Worked hard, with #res',
      students: [],
      tags: [resilience],
      type: 'growth',
    });
    expect(parsed('Question #1 is !2 #zebra /start', TAGS)).toMatchObject({
      text: 'Question #1 is !2 #zebra /start',
      tags: [],
      type: null,
    });
  });

  it('picks as soon as a space ends the word', () => {
    expect(finished('Good #respect ', 14, TAGS)).toEqual({
      students: [],
      tags: [respect],
      type: null,
      typed: { text: 'Good ', caret: 5 },
    });
    expect(finished('!concern was late', 9, TAGS)).toEqual({
      students: [],
      tags: [],
      type: 'concern',
      typed: { text: 'was late', caret: 0 },
    });
    expect(finished('Good #respect', 13, TAGS)).toBeNull();
    expect(finished('Good #res ', 10, TAGS)).toBeNull();
    expect(finished('/collab ', 8, TAGS)).toBeNull();
  });
});

describe('a student named in a note about several', () => {
  const [ana, anya, lee] = [madeStudent('Ana', 'Lee'), madeStudent('Anya', 'Cruz'), madeStudent('Lee', 'Wong')];
  const CLASS = [ana, anya, lee, student];

  it('is found by either name, and by the whole name first', () => {
    expect(studentsLike('an', CLASS)).toEqual([ana, anya]);
    expect(studentsLike('ana', CLASS)).toEqual([ana]);
    expect(studentsLike('zoe', CLASS)).toEqual([student]);
    expect(studentsLike('', CLASS)).toHaveLength(4);
  });

  it('is found by a name in any script, and one that fits nobody finds nobody', () => {
    const [gur, li, kim] = [madeStudent('ਗੁਰਪ੍ਰੀਤ', 'ਸਿੰਘ'), madeStudent('小龙', '李'), madeStudent('민준', '김')];
    const all = [ana, gur, li, kim];
    expect([studentsLike('ਗੁਰ', all), studentsLike('李', all), studentsLike('김', all)]).toEqual([[gur], [li], [kim]]);
    expect(parsed('Helped @ਗੁਰਪ੍ਰੀਤ', TAGS, all)).toMatchObject({ text: 'Helped', students: [gur] });
    expect([studentsLike('王', all), studentsLike('★', all), tagsLike('★', TAGS), typesLike('?')]).toEqual([
      [],
      [],
      [],
      [],
    ]);
  });

  it('joins it, and leaves the words, only when the name fits one', () => {
    expect(parsed('Helped @cruz and @an', TAGS, CLASS)).toMatchObject({ text: 'Helped and @an', students: [anya] });
    expect(finished('@Zoë helped', 5, TAGS, CLASS)).toMatchObject({
      students: [student],
      typed: { text: 'helped', caret: 0 },
    });
    expect(parsed('Helped @cruz', TAGS)).toMatchObject({ text: 'Helped @cruz', students: [] });
  });
});

it('takes a word out, or puts a sentence in its place with a space where words would touch', () => {
  expect(replaced('Good #res today', { start: 5, end: 9 })).toEqual({ text: 'Good today', caret: 5 });
  expect(replaced('Then /ask', { start: 5, end: 9 }, 'Asked.')).toEqual({ text: 'Then Asked.', caret: 11 });
  expect(replaced('AB', { start: 1, end: 1 }, 'Asked.')).toEqual({ text: 'A Asked. B', caret: 9 });
});
