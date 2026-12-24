import { expect, it } from 'vitest';
import { found } from '../../../ui/search.ts';
import { folded } from '../model/search.ts';

const line = (seek: string) => ({ seek });
const groups = [
  { name: 'Core competencies', lines: [line('Creative Thinking'), line('Social Responsibility')] },
  { name: 'Custom tags', lines: [line('Élan')] },
];

it('leaves out capitals, accents and marks', () => {
  expect(folded('Zoë St. Pierre')).toBe('zoestpierre');
});

it('finds what was typed anywhere in a line, and drops a group with nothing left', () => {
  expect(found(groups, '', folded)).toBe(groups);
  expect(found(groups, 'THINK', folded)).toEqual([{ name: 'Core competencies', lines: [line('Creative Thinking')] }]);
  expect(found(groups, 'elan', folded)).toEqual([groups[1]]);
  expect(found(groups, 'zebra', folded)).toEqual([]);
});

it('finds a name in any script, whole or begun', () => {
  const names = [{ name: null, lines: ['ਗੁਰਪ੍ਰੀਤ ਸਿੰਘ', 'ਗਰਪਰਤ', '李 小龙', '김 민준', 'Zoë'].map(line) }];
  const seek = (typed: string) => found(names, typed, folded).flatMap(({ lines }) => lines.map(each => each.seek));
  expect(seek('ਗੁਰਪ੍ਰੀਤ')).toEqual(['ਗੁਰਪ੍ਰੀਤ ਸਿੰਘ']);
  expect(seek('李')).toEqual(['李 小龙']);
  expect(seek('김')).toEqual(['김 민준']);
  expect(seek('zoe')).toEqual(['Zoë']);
  expect([seek('王'), seek('★')]).toEqual([[], []]);
  expect(seek(' ')).toHaveLength(5);
});
