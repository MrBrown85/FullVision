import { expect, it } from 'vitest';
import type { MadeQuestion } from '../../../data-api/quizMade.ts';
import { newQuestion } from '../../../data-api/quizMade.ts';
import { copyOf, withBlank, withKind, withMultiple, withRight, withSentence } from '../model/kinds.ts';

const choice = (): MadeQuestion => {
  const question = newQuestion('choice', null);
  const [a, b] = question.choices;
  return {
    ...question,
    choices:
      a && b
        ? [
            { ...a, text: 'Roots' },
            { ...b, text: 'Leaves' },
          ]
        : [],
  };
};

it('keeps what fits when the kind changes, and a copy’s right answer in its place (C6 C9 D4)', () => {
  const made = choice();
  const [first, second] = made.choices.map(({ id }) => id);
  const both = withRight(withRight(withMultiple(made, true), second ?? ''), first ?? '');
  expect(withMultiple(both, false).right).toEqual([second]);
  expect(withKind(withKind(made, 'order'), 'choice').choices).toEqual(made.choices);
  const copy = copyOf(withRight(made, second ?? ''));
  expect(copy.right).toEqual([copy.choices[1]?.id]);
  expect(copy.right).not.toEqual([second]);
});

it('keeps each blank’s other answers when the words around it change (E6 E8)', () => {
  const start = withSentence({ ...newQuestion('blanks', null).blanks, blanks: [] }, 'A [leaf] and a [root].');
  const made = { ...start, blanks: start.blanks.map((blank, at) => ({ ...blank, also: `also ${at}` })) };
  expect(withSentence(made, '[root] then [leaf]').blanks.map(({ also }) => also)).toEqual(['also 1', 'also 0']);
  expect(withSentence(made, 'A [leaves] and a [root].').blanks.map(({ id }) => id)).toEqual(
    made.blanks.map(({ id }) => id),
  );
  expect(withBlank('A leaf grows', 4, 4)).toEqual({ sentence: 'A [leaf] grows', cursor: 8 });
  expect(withBlank('A [leaf]', 2, 8)).toBeNull();
});
