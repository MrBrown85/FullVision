/* Each part of the page, and how to find it: one way when both pages answer to it, or [today's, the rebuilt one's].
   The rebuilt page's parts are found by role, name and the data attributes it already has. */

/** The cell, name and title the pointer, the keys and the menus are tried on. */
export const TRIED = { row: 3, column: 1 };

const oldCell = ({ row, column }) => `#gb-data tbody tr:nth-child(${row + 1}) td:nth-child(${column + 1})`;
const newCell = ({ row, column }) => `[role=gridcell][data-row="${row}"][data-column="${column}"]`;
export const cell = at => [page => page.locator(oldCell(at)), page => page.locator(newCell(at))];
export const name = row => [
  page => page.locator('#gb-rowheads .gb-grid-rowhead-name').nth(row),
  page => page.locator(`[role=rowheader] [data-name="${row}"]`),
];
const nameCell = row => [
  page => page.locator('#gb-rowheads .gb-grid-rowhead').nth(row),
  page => page.locator('[role=rowheader]').filter({ has: page.locator(`[data-name="${row}"]`) }),
];
const inside = ([before, after], css) => [page => before(page).locator(css), page => after(page).locator(css)];
/** A column's title in Scores, or a competency's code in Competencies. */
export const title = (view, column) =>
  view === 'Scores'
    ? [page => page.locator('.gb-grid-colhead-label').nth(column), page => page.locator(`[data-title="${column}"]`)]
    : [
        page => page.locator('.gb-grid-tag-header').nth(column),
        page => page.locator(`[role=columnheader] [data-column="${column}"]`),
      ];
const average = column => [
  page => page.locator('#gb-data .gb-stats-row td, #gb-data .gb-scores-stats td').nth(column),
  page => page.locator(`[role=gridcell][data-column="${column}"]`).filter({ has: page.locator('[data-average]') }),
];

export const grid = [page => page.locator('.gb-grid'), page => page.getByRole('grid').locator('..')];
export const scroller = [page => page.locator('#gb-data'), page => page.getByRole('grid')];

const search = page => page.getByLabel('Search students');
const show = words => page => page.getByRole('group', { name: 'Show' }).getByRole('button', { name: words });
const count = words => page => show(words)(page).getByText(/^\d+$/);
const newest = page => page.getByRole('button', { name: 'Newest First' });
const averages = [
  page => page.locator('.gb-grid-rowhead-stats'),
  page => page.getByRole('rowheader', { name: /^Class Average/ }),
];

/** The parts that hold other parts. */
export const BOXES = [
  'Grid',
  'View Switch',
  'Search Box',
  'Show',
  'Corner',
  'Key',
  'Menu',
  'Filter Panel',
  'Work Heading',
];

const STEADY = {
  Grid: grid,
  'Class Picker': page => page.getByLabel('Select course'),
  'View Switch': page => page.getByRole('tablist'),
  'Scores Tab': page => page.getByRole('tab', { name: 'Scores' }),
  'Competencies Tab': page => page.getByRole('tab', { name: 'Competencies' }),
  'Search Box': page => search(page).locator('..'),
  'Search Words': search,
  'Filter Button': page => page.getByRole('button', { name: 'Filter', exact: true }),
  Show: page => page.getByRole('group', { name: 'Show' }),
  'Show All': show('All'),
  'Show To Grade': show(/^To Grade/),
  'To Grade Count': count(/^To Grade/),
  'Show To Return': show(/^To Return/),
  'To Return Count': count(/^To Return/),
  'Show Questions': show(/^Questions/),
  'Questions Count': count(/^Questions/),
  'More Button': page => page.getByRole('button', { name: 'More', exact: true }),
  'New Assessment': page => page.getByText('+ New Assessment', { exact: true }),
  Corner: page => newest(page).locator('../..'),
  'Newest First': newest,
  'Rubric Columns Picker': page => page.getByLabel('Rubric columns'),
  'Sort by Student': page => page.getByRole('button', { name: /^Student/ }),
  'Sort Order': page => page.getByText(/^Last Name .–.$/),
  'Sort by Overall': page => page.getByRole('button', { name: /^Overall/ }),
  'Class Average Name': averages,
  'Class Average Overall': [
    page => averages[0](page).locator('.gb-class-overall'),
    page => averages[1](page).locator('[data-level]'),
  ],
  'Names Edge': page => page.getByRole('separator', { name: 'Names Column Width' }),
  'Titles Edge': [
    page => page.locator('.gb-header-resize-handle'),
    page => page.getByRole('separator', { name: 'Titles Row Height' }),
  ],
  Key: page => page.getByLabel('Key', { exact: true }),
};

/** The kinds of score cell. A page holds one of each on screen, if any is there. Runs in the rebuilt page. */
export function pick() {
  const said = words => cell => cell.ariaLabel?.includes(words);
  const level = number => cell =>
    (cell.querySelector('[data-badge]') ?? cell).matches(`[data-level="${number}"], [data-badge="${number}"]`);
  const kinds = {
    'Level 1': level(1),
    'Level 2': level(2),
    'Level 3': level(3),
    'Level 4': level(4),
    Points: said(' out of '),
    Empty: cell => /: no score$/i.test(cell.ariaLabel),
    Missing: said(': Missing'),
    Excused: said(': Excused'),
    Late: said(', Late'),
    Draft: said('Draft'),
    'To Grade': said('not graded'),
    Photos: said('has photos'),
    'Being Revised': said('returned for revision'),
    Question: said('question waiting'),
    Complete: said(': Complete'),
    Incomplete: said(': Incomplete'),
  };
  const box = document.querySelector('[role=grid]').parentElement.getBoundingClientRect();
  const corner = document.querySelector('[role=grid]').previousElementSibling.getBoundingClientRect();
  const onScreen = [...document.querySelectorAll('[role=gridcell]')].filter(cell => {
    const { left, right, top, bottom } = cell.getBoundingClientRect();
    return left >= corner.right - 1 && right <= box.right && top >= corner.bottom - 1 && bottom <= box.bottom;
  });
  const cells = onScreen.filter(cell => cell.dataset.row);
  const at = cell => cell && { row: Number(cell.dataset.row), column: Number(cell.dataset.column) };
  return {
    cells: Object.fromEntries(Object.entries(kinds).map(([kind, is]) => [kind, at(cells.find(is))])),
    average: at(onScreen.find(cell => cell.querySelector('[data-average]')))?.column,
  };
}

/** The slanted titles in Scores, or the headings over the codes in Competencies, that sit over the picked cells. */
function titles(view, columns) {
  const found = {};
  for (const [kind, column] of Object.entries(columns)) {
    found[`${kind} Title`] = title(view, column);
    if (view === 'Scores') {
      const whole = [
        page => page.locator('.gb-grid-colhead').nth(column),
        page => title(view, column)[1](page).locator('..'),
      ];
      const [before, after] = whole;
      found[`${kind} Title’s Colour`] = [
        page => before(page).locator('.gb-grid-colhead-fill'),
        page => after(page).locator('> :first-child'),
      ];
      found[`${kind} Title’s Stripe`] = [
        page => before(page).locator('.gb-grid-colhead-stripe'),
        page => after(page).locator('> :last-child'),
      ];
      found[`${kind} Title’s Date`] = inside(title(view, column), '> span:last-child');
    }
  }
  if (view === 'Scores') return found;
  const first = [page => page.locator('.gb-grid-assess-group').first(), page => page.getByRole('columnheader').first()];
  const work = inside(first, 'a');
  return {
    ...found,
    'Work Heading': [first[0], page => work[1](page).locator('..')],
    'Work Name': work,
    'Work Category': inside(first, '[title]'),
    'Work Date': [page => first[0](page).locator('.gb-assess-date'), page => first[1](page).getByText(/^\w{3} \d+$/)],
    'Work Stripe': [
      page => first[0](page).locator('.gb-assess-stripe'),
      page => work[1](page).locator('.. >> > :last-child'),
    ],
  };
}

/** Every part to measure, with the picked cells on screen. */
export function parts(view, picked) {
  const { row, column } = TRIED;
  const found = {
    ...STEADY,
    'First Cell': cell({ row: 0, column: 0 }),
    'Tried Cell': cell(TRIED),
    'Cell Above It': cell({ row: row - 1, column }),
    'Cell Beside It': cell({ row, column: column + 1 }),
    'First Name Cell': nameCell(0),
    'Tried Name Cell': nameCell(row),
    'Tried Name': name(row),
    'Overall Grade': [
      page => nameCell(row)[0](page).locator('.gb-grid-rowhead-grade, .gb-grid-rowhead-overall'),
      page => name(row)[1](page).locator('+ span'),
    ],
    'Overall Word': [
      page => nameCell(row)[0](page).locator('small'),
      page => name(row)[1](page).locator('+ span > :last-child'),
    ],
    'Name Card or Tip': [page => page.locator('#gb-tooltip'), page => page.getByRole('tooltip')],
    Menu: [page => page.locator('.gb-ctx-menu'), page => page.getByRole('menu').locator('..')],
    'Filter Panel': page => page.getByRole('group', { name: 'Filter', exact: true }),
  };
  for (const [kind, at] of Object.entries(picked.cells)) if (at) found[`${kind} Cell`] = cell(at);
  if (picked.average !== undefined) found['Class Average Cell'] = average(picked.average);
  const over = { Level: picked.cells['Level 3'], Points: picked.cells.Points, Tried: TRIED };
  const columns = Object.entries(over).flatMap(([kind, at]) => (at ? [[kind, at.column]] : []));
  return { ...found, ...titles(view, Object.fromEntries(columns)) };
}

/** Things that come in a list, paired by their words: [what one is called, where they are]. */
export const LISTS = [
  ['Key', page => page.getByLabel('Key', { exact: true }).locator('> span')],
  ['Menu Line', page => page.getByRole('menuitem')],
  ['Filter Panel', page => page.getByRole('group', { name: 'Filter', exact: true }).getByRole('button')],
  ['Filter Box', page => page.getByRole('group', { name: 'Filter', exact: true }).getByRole('checkbox')],
];
