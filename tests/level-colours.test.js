import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import postcss from 'postcss';
import { expect, it } from 'vitest';

/* Every place in the rebuilt app that writes a grade or a level in its colour, and which of the two colours it takes.
   Colin chose the darker one for scores and grades (docs/decisions/topics/classes-gradebook-and-settings.md). A new
   place fails
   here until it is stated: give it the darker one. */
const ROOT = resolve(import.meta.dirname, '..');
const DARKER = [
  'AverageCell .average',
  'BenchmarkResults .moves b[data-level], .words, .move [data-level]',
  'BenchmarkResults .part',
  "Benchmark .figures dd:not([data-level='0'])",
  'Donut .level > b',
  "Foot .grade > [data-tone='level']",
  "GroupMembers .grade > [data-tone='level']",
  'ByCompetency .level[data-suggested]',
  'LevelPill .pill',
  "Levels .levels button[data-on='suggested']",
  'LineRow .advice[data-level] b',
  'LineRow .columns[data-stacked] .legend',
  'Links .tag[data-level]',
  'PieceMarks .score b[data-level]',
  'Readings .level',
  'RubricCard .mark',
  'RubricCard .rubric td[data-level]',
  'RubricTable .score',
  'WallCard .mark',
  'WorkCard .mark',
  'YourCompetencies .bar',
  'YourCompetencies .split > span',
  'Grade .grade [data-level]',
  "LevelBadge .badge[data-level='1']",
  "LevelBadge .badge[data-level='2']",
  "LevelBadge .badge[data-level='3']",
  "LevelBadge .badge[data-level='4']",
  'LevelBar .counts b',
  'Lists .score',
  'ResultsGrid .average',
  'ResultsGrid .cell > button',
  'RowScoreCell .cell[data-draft] .level[data-level]',
  'ScoreCell .cell',
];
/* Left as they were: he has not been shown them. */
const LIGHTER = [
  'AverageCard .figure',
  'Band .stat[data-level] > b',
  'NameCard .grade',
  'NameCard .row b',
  'NameCard .total b',
  'Ring .middle[data-level] > b',
  // Complete and Incomplete.
  'RowScoreCell .mark',
  "RowScoreCell .mark[data-kind='complete']",
  "ScoreCell .cell[data-kind='complete']",
  "ScoreCell .cell[data-kind='incomplete']",
  'Work .mark[data-level] > .sign',
  // The + or − on a level's own bar, how much is Late, and how many comments are ready.
  "LevelPick .sign[aria-pressed='true']",
  "Owed .owed[data-status='Late'] b",
  'Toolbar .ready[data-all] progress',
  // The same + or − on the Student page, a pile's own count, a follow-up that is done, and which way a trend goes.
  "LevelBar .sign[aria-pressed='true']",
  'Stacks .face',
  "FollowUps .list li[data-kind='resolved'] b",
  'FollowUps .resolved',
  "StudentCards .trend[data-trend='falling']",
  "StudentCards .trend[data-trend='rising']",
  // An observation's type, which is no grade.
  "StarterPills .pill[data-type='concern']",
  "StarterPills .pill[data-type='strength']",
  "TypeChips .type[aria-pressed='true'][data-type='concern']",
  "TypeChips .type[aria-pressed='true'][data-type='strength']",
];

const found = { darker: [], lighter: [], palerLines: [] };
for (const folder of ['app', 'features', 'ui'])
  for (const name of readdirSync(resolve(ROOT, folder), { recursive: true }).filter(each => each.endsWith('.css'))) {
    const css = postcss.parse(readFileSync(resolve(ROOT, folder, name), 'utf8'));
    css.walkDecls('color', ({ parent, value }) => {
      const place = `${name.split('/').at(-1).split('.')[0]} ${parent.selector.replace(/\s+/g, ' ')}`;
      if (/var\(--(level|(mark|score)-[1-4])\)/.test(value)) found.lighter.push(place);
      // A link and a Done mark take a level's darker colour too, and are no grade.
      if (value === 'var(--level-words)' || (/var\(--mark-[1-4]-words\)/.test(value) && place.includes('data-level')))
        found.darker.push(place);
    });
    css.walkDecls(/^border/, ({ parent, value }) => {
      if (parent.selector.includes('draft') && /var\(--(level|mark-[1-4])\)/.test(value))
        found.palerLines.push(`${name} ${parent.selector}`);
    });
  }

it('the darker colour is on these', () => expect(found.darker.sort()).toEqual(DARKER.sort()));
it('the lighter colour is on these, and no more', () => expect(found.lighter.sort()).toEqual(LIGHTER.sort()));
it('a draft’s dashed line is in its words’ colour', () => expect(found.palerLines).toEqual([]));
