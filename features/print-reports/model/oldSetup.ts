// A setup saved before reports were one list of parts, opened as the parts it printed. It is read each time and never
// rewritten: the class has its own once the teacher changes something.
import type { Fields } from '../../../data-api/check.ts';
import { fieldsOf, listOf, numberOf, textOf } from '../../../data-api/check.ts';
import type { ClassSetup, OptionValue, SavedSetup } from '../../../data-api/reportSetup.ts';

type Options = Readonly<Record<string, Readonly<Record<string, OptionValue>>>>;

const bare = (more: Partial<SavedSetup>): SavedSetup => ({
  setup: '',
  parts: ['header'],
  feedback: { rubrics: false, comments: false, observations: false },
  options: {},
  lines: {},
  titles: {},
  wording: {},
  perStudent: {},
  removed: {},
  removedIds: {},
  ...more,
});

const optionsIn = (value: unknown): Readonly<Record<string, OptionValue>> =>
  Object.fromEntries(
    Object.entries(fieldsOf(value)).flatMap(([key, each]) =>
      typeof each === 'string' || typeof each === 'number' || typeof each === 'boolean' ? [[key, each]] : [],
    ),
  );

/** The Quick Report: a list, its categories, the grade, and its feedback pages. A class with nothing saved opens as this. */
function fromQuick(quick: Fields): SavedSetup {
  const isOn = (key: string, first: boolean) => (typeof quick[key] === 'boolean' ? quick[key] : first);
  const hasFeedback = isOn('feedback', false);
  return bare({
    setup: 'grades',
    parts: [
      'header',
      'assessments',
      ...(isOn('summary', true) ? ['category-summary'] : []),
      'course-grade',
      ...(hasFeedback && isOn('termComment', false) ? ['teacher-narrative'] : []),
    ],
    feedback: {
      rubrics: hasFeedback && isOn('rubrics', true),
      comments: hasFeedback && isOn('comments', true),
      observations: hasFeedback && isOn('observations', false),
    },
    options: {
      header: { name: quick['name'] === 'first' ? 'first' : 'preferred' },
      assessments: {
        ungraded: isOn('ungraded', true),
        numbers: isOn('numbers', false),
        order: quick['order'] === 'newest' ? 'newest' : 'oldest',
      },
    },
  });
}

/** The blocks of a form, in the order they print. It had five shapes over the years, each a list of lists. */
function blocksIn(form: Fields): readonly Fields[] {
  const inRow = (row: unknown): readonly unknown[] => {
    const { cells, pair } = fieldsOf(row);
    return Array.isArray(cells) ? cells : Array.isArray(pair) ? pair : [row];
  };
  const inPage = (page: unknown): readonly unknown[] => {
    const { rows, blocks } = fieldsOf(page);
    const place = (block: unknown, key: string) => numberOf(fieldsOf(block)[key]) ?? 0;
    if (Array.isArray(blocks))
      return [...listOf(blocks)].sort(
        (a: unknown, b: unknown) => place(a, 'row') - place(b, 'row') || place(a, 'col') - place(b, 'col'),
      );
    return listOf(rows).flatMap(inRow);
  };
  const pages = Array.isArray(form['sides']) ? form['sides'] : listOf(form['pages']);
  const all = pages.length ? pages.flatMap(inPage) : [...listOf(form['front']), ...listOf(form['back'])].flatMap(inRow);
  return all.map(fieldsOf).filter(({ block }) => textOf(block));
}

function fromForm(form: Fields): SavedSetup {
  const blocks = blocksIn(form);
  const docked = textOf(form['pinned']);
  const parts = blocks.map(({ block }) => textOf(block)).filter(key => key !== 'header' && key !== docked);
  const isDocked = blocks.some(({ block }) => block === docked);
  const options: Options = Object.fromEntries(
    blocks.map(({ block, options: own, noEvidence }) => [
      textOf(block),
      { ...optionsIn(own), ...(textOf(noEvidence) && { noEvidence: textOf(noEvidence) }) },
    ]),
  );
  const lines = blocks.flatMap(({ block, lines: count }) => {
    const number = numberOf(count);
    return number === null ? [] : [[textOf(block), number] as const];
  });
  const perStudent = Object.entries(fieldsOf(form['perStudent'])).map(([id, own]) => {
    const off = listOf(fieldsOf(own)['hide']).map(textOf);
    return [id, { on: [], off, removed: {}, removedIds: {} }] as const;
  });
  return bare({
    setup: textOf(form['id']) || 'report-card',
    parts: [...new Set(['header', ...parts, ...(isDocked ? [docked] : [])])],
    options,
    lines: Object.fromEntries(lines),
    perStudent: Object.fromEntries(perStudent.filter(([, { off }]) => off.length)),
  });
}

const FOLDED = ['grade-table', 'missing-work'];

/** Assignment Grades and Missing Work are the Assessments part now (docs/DECISIONS.md, "Reporting polish" 2), with the
 * choices they had. */
function folded(setup: SavedSetup): SavedSetup {
  const lists = [setup.parts, ...Object.values(setup.perStudent).flatMap(({ on, off }) => [on, off])];
  if (!lists.some(list => list.some(key => FOLDED.includes(key)))) return setup;
  const { 'grade-table': grades = {}, 'missing-work': _missing, ...options } = setup.options;
  const from = setup.parts.includes('grade-table') ? 'grades' : 'missing';
  const { organize, categoryGrade, ...own } = grades;
  const asGrades = {
    order: 'newest',
    ...own,
    organize: organize === undefined || organize === 'date' ? 'month' : organize,
    ...(categoryGrade === false && { catGrade: false }),
  };
  const inPlace = (keys: readonly string[]) => [
    ...new Set(keys.map(key => (FOLDED.includes(key) ? 'assessments' : key))),
  ];
  // With the list already on, its own choices stand: the missing pieces are in it.
  const isListed = setup.parts.includes('assessments') || !setup.parts.some(key => FOLDED.includes(key));
  const made = from === 'grades' ? asGrades : { missingOnly: true };
  const later = setup.parts.filter(key => key !== (from === 'grades' ? 'missing-work' : ''));
  return {
    ...setup,
    parts: isListed ? setup.parts.filter(key => !FOLDED.includes(key)) : inPlace(later),
    options: isListed ? options : { ...options, assessments: { ...made, ...options['assessments'] } },
    perStudent: Object.fromEntries(
      Object.entries(setup.perStudent).map(([id, changes]) => [
        id,
        // One student's Missing Work left off must not take the whole list off.
        {
          ...changes,
          on: inPlace(changes.on),
          off: inPlace(changes.off.filter(key => key !== 'missing-work' || (!isListed && from === 'missing'))),
        },
      ]),
    ),
  };
}

/** The setup a class's reports open with. */
export function openSetup({ saved, old }: ClassSetup): SavedSetup {
  const setup = folded(saved ?? (old.form ? fromForm(old.form) : fromQuick(old.quick ?? {})));
  return { ...setup, parts: ['header', ...setup.parts.filter(key => key !== 'header')] };
}
