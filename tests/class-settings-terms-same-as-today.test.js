/**
 * The new Reporting Terms tab (features/class-settings/model/termsDraft.ts, termsTab.ts, datesFrom.ts) against today's
 * (teacher/cm-terms.ts): the same presses and typing go to both, in made-up orders, and after each one everything today's
 * page draws is compared. It goes when the old page does.
 */
import './setup.js';
import * as fc from 'fast-check';
import { parseHTML } from 'linkedom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as draftRules from '../features/class-settings/model/termsDraft.ts';
import { alsoSaved, readTermsFrom, readTermsTab } from '../features/class-settings/model/termsTab.ts';

const RUNS = Number(process.env.FC_RUNS) || 150;
const OTHERS = ['c2', 'c3', 'c4', 'c5'];
const typedTerms = [
  { ordinal: 1, label: 'Autumn', starts_on: '2026-09-08', ends_on: '2026-12-18' },
  { ordinal: 2, label: 'Winter & Spring', starts_on: '2027-01-04', ends_on: '2027-06-24' },
];
const school = id => reportingTermPreset(id, '2026-10-01');
const layout = name => CmTermsStart.layoutRows(null, name);
const SAVED = {
  none: () => [],
  school: () => school('grandviewheights'),
  'semester 2': () => termsInSpan(school('grandviewheights'), 's2', semesterTwoStart(school('grandviewheights'))),
  layout: () => layout('trimesters'),
  typed: () => typedTerms,
  'one long': () => [{ ordinal: 3, label: 'All Year', starts_on: '2026-08-20', ends_on: '2027-07-15' }],
};
const SCHOOLS = reportingTermSchools().map(({ id }) => id);

const STARTS = ['current', 'quarters', 'trimesters', 'semesters', 'blank'];
const day = fc.constantFrom(
  '',
  '2026-08-15',
  '2026-09-08',
  '2026-11-20',
  '2027-01-27',
  '2027-02-01',
  '2027-06-24',
  '2027-07-20',
);
const press = fc.oneof(
  fc.record({ is: fc.constant('part'), value: fc.constantFrom('full', 's1', 's2') }),
  fc.record({ is: fc.constant('start'), value: fc.constantFrom(...STARTS) }),
  fc.record({ is: fc.constant('pick'), value: fc.constantFrom(...SCHOOLS, 'own', 'class:c2', 'class:c4') }),
  fc.record({ is: fc.constantFrom('use', 'add', 'edit', 'new', 'cancel') }),
  fc.record({ is: fc.constant('remove'), at: fc.nat(5) }),
  fc.record({ is: fc.constant('type'), at: fc.nat(5), field: fc.constantFrom('starts', 'ends'), value: day }),
  fc.record({
    is: fc.constant('type'),
    at: fc.nat(5),
    field: fc.constant('name'),
    value: fc.constantFrom('', ' ', 'Term <1>', 'B'),
  }),
  fc.record({ is: fc.constant('also'), value: fc.constantFrom('c2', 'c3') }),
);

const REACHED = new Set();
const kept = globalThis.document;
let classNumber = 0;

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-10-20T18:00:00Z'), toFake: ['Date'] });
  localStorage.clear();
  CmTerms.reset();
  CmTerms.useDraft(null);
});
afterEach(() => {
  vi.useRealTimers();
  globalThis.document = kept;
});

/** A second difference: today's page looks for saved reports under 4, and the app keeps them under 'term-4', so it never says
    what becomes of them (X14, X15). Here it is given them where it looks, and the two say the same. */
function whereTodayLooks(cid, read) {
  const kept = _cache.termRatings[cid];
  const byNumber = of =>
    Object.fromEntries(Object.entries(of).map(([term, each]) => [term.replace('term-', ''), each]));
  _cache.termRatings[cid] = Object.fromEntries(Object.entries(kept).map(([id, of]) => [id, byNumber(of)]));
  try {
    return read();
  } finally {
    _cache.termRatings[cid] = kept;
  }
}

/** Today's section, as Class Settings draws it. */
function todays(cid) {
  const { document } = parseHTML(
    `<!DOCTYPE html><html><body>${whereTodayLooks(cid, () => CmTerms._cmRenderReportingTermsField(cid))}</body></html>`,
  );
  return document;
}
const said = el => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const each = (root, css, read) => [...root.querySelectorAll(css)].map(read);
const percent = text => Number.parseFloat(text);
const placed = el => {
  const [, left, , width] = /left:([^%]+)%(;width:([^%]+)%)?/.exec(el.getAttribute('style'));
  return width === undefined ? [percent(left)] : [percent(left), percent(width)];
};

/** Everything today's page shows of the terms, in the new tab's own shape. */
function shownToday(cid) {
  const page = todays(cid);
  const select = page.querySelector('.cm-term-school-select');
  const isOpen = page.querySelector('.cm-term-view') === null;
  const options = root => each(root, 'option', el => [el.getAttribute('value'), said(el)]);
  return {
    tiles: each(page, '.cm-term-tile', el => [
      said(el.querySelector('.cm-term-tile-name')),
      said(el.querySelector('.cm-term-tile-dates')),
      said(el.querySelector('.cm-term-tile-report')),
    ]),
    isOwn: page.querySelector('.cm-term-own-head') !== null,
    from: select && {
      chosen: select.querySelector('option[selected]')?.getAttribute('value') ?? '',
      loose: [...select.children].filter(el => el.tagName === 'OPTION').map(el => [el.getAttribute('value'), said(el)]),
      groups: each(select, 'optgroup', el => [el.getAttribute('label'), options(el)]),
      use: said(page.querySelector('.cm-term-school-btn')),
      preview: said(page.querySelector('.cm-term-school-preview')),
      hint: each(page, '.cm-hint', said).filter(text => /School dates are loaded|has not published/.test(text)),
    },
    parts: each(page, '.cm-term-span .seg-btn', el => [said(el), el.classList.contains('active')]),
    partHint: each(page, '.cm-hint', said).filter(text => /^A Semester/.test(text)),
    startWith: each(page, '.cm-term-start .cm-term-chip', el => [said(el), el.classList.contains('active')]),
    rows: each(page, '.cm-term-row-wrap', el => [
      ...each(el, 'input', input => input.getAttribute('value') ?? ''),
      said(el.querySelector('.cm-term-row-msg')),
      each(
        el,
        '.cm-term-input-bad',
        input => ({ label: 'name', starts_on: 'starts', ends_on: 'ends' })[input.dataset.field],
      ),
    ]),
    strip: {
      terms: each(page, '.cm-term-strip-term', el => [said(el), el.getAttribute('title'), ...placed(el)]),
      overlaps: each(page, '.cm-term-strip-overlap', placed),
      months: each(page, '.cm-term-strip-months span', el => [said(el), ...placed(el)]),
    },
    kept: each(page, '.cm-term-kept > div', said),
    also: each(page, '.cm-term-also .cm-term-chip', el => [
      el.dataset.cid,
      said(el).replace('✓ ', ''),
      el.classList.contains('active'),
    ]),
    foot: said(isOpen ? page.querySelector(`#cm-term-foot-${cid}`) : page.querySelector('.cm-term-view-foot .cm-hint')),
    canAdd: page.querySelector('[data-action="cmTermAdd"]') !== null,
    canSave: isOpen && !page.querySelector('.cm-cat-save').hasAttribute('disabled'),
    canCancel: page.querySelector('.cm-term-cancel') !== null,
  };
}

const squeezed = text => text.replace(/\s+/g, ' ').trim();

function shownNow(cid, draft) {
  const tab = readTermsTab(cid, draft);
  const isOpen = !tab.tiles.length;
  const { from, problem } = tab;
  const loose = from?.groups
    .filter(({ name }) => !name)
    .flatMap(({ choices }) => choices.map(({ id, name }) => [id, name]));
  if (from && !from.chosen) loose.unshift(['', from.placeholder]);
  return {
    tiles: tab.tiles.map(({ name, dates, report }) => [name, dates, report].map(squeezed)),
    isOwn: tab.isOwn,
    from: from && {
      chosen: from.chosen,
      loose,
      groups: from.groups
        .filter(({ name }) => name)
        .map(({ name, choices }) => [name, choices.map(c => [c.id, squeezed(c.name)])]),
      use: from.use,
      preview: squeezed(from.preview),
      hint: from.hint ? [from.hint] : [],
    },
    parts: tab.parts.map(({ id, name }) => [name, id === draft.part]),
    partHint: tab.partHint ? [tab.partHint] : [],
    startWith: tab.startWith.map(({ id, name }) => [name, id === draft.start]),
    rows: isOpen
      ? draft.terms.map(({ name, starts, ends }, at) => [
          name,
          starts,
          ends,
          problem?.at === at ? squeezed(problem.says) : '',
          problem?.at === at ? [problem.field] : [],
        ])
      : [],
    strip: {
      terms: (tab.strip?.terms ?? []).map(({ name, title, left, width }) => [squeezed(name), title, left, width]),
      overlaps: (tab.strip?.overlaps ?? []).map(({ left, width }) => [left, width]),
      months: (tab.strip?.months ?? []).map(({ name, left }) => [name, left]),
    },
    kept: tab.kept.map(squeezed),
    also: tab.also.map(({ classId, name, isOn }) => [classId, name, isOn]),
    foot: squeezed(tab.foot),
    canAdd: isOpen && tab.canAdd,
    canSave: isOpen && tab.canSave,
    canCancel: isOpen && tab.canCancel,
  };
}

/** Whether today's page has that button, so only what a teacher can press is pressed. */
function canPress(cid, { is, at, field, value }) {
  const page = todays(cid);
  const css = {
    part: '[data-action="cmTermSpan"]',
    start: '[data-action="cmTermPreset"]',
    pick: `.cm-term-school-select option[value="${value}"]`, // class:c4 has a school's dates, so it is never listed
    use: '[data-action="cmTermSchoolPreset"]',
    add: '[data-action="cmTermAdd"]',
    edit: '[data-action="cmTermEdit"]',
    new: '[data-action="cmTermNew"]',
    cancel: '[data-action="cmTermCancel"]',
    remove: `[data-action="cmTermDelete"][data-idx="${at}"]`,
    type: `[data-idx="${at}"][data-field="${{ name: 'label', starts: 'starts_on', ends: 'ends_on' }[field]}"]`,
    also: '[data-action="cmTermAlso"]',
  }[is];
  return page.querySelector(css) !== null;
}

function pressToday({ is, value, at, field }) {
  const act = (action, dataset = {}) => CmTerms.handleAction(action, { dataset });
  if (is === 'part') act('cmTermSpan', { value });
  else if (is === 'start') act('cmTermPreset', { value });
  else if (is === 'pick') CmTerms.cmTermSchool(value);
  else if (is === 'use') act('cmTermSchoolPreset');
  else if (is === 'add') act('cmTermAdd');
  else if (is === 'edit') act('cmTermEdit');
  else if (is === 'new') act('cmTermNew');
  else if (is === 'cancel') act('cmTermCancel');
  else if (is === 'remove') act('cmTermDelete', { idx: String(at) });
  else if (is === 'also') act('cmTermAlso', { cid: value });
  else CmTerms.cmTermLive(at, { name: 'label', starts: 'starts_on', ends: 'ends_on' }[field], value);
}

function pressNow(draft, from, { is, value, at, field }) {
  if (is === 'part') return draftRules.chooseYearPart(draft, value, from.today);
  if (is === 'start') return draftRules.startTermsWith(draft, value, from);
  if (is === 'pick') return draftRules.pickDatesFrom(draft, value);
  if (is === 'use') return draftRules.useDates(draft, from.today);
  if (is === 'add') return draftRules.addTerm(draft);
  if (is === 'edit') return draftRules.editTerms(draft);
  if (is === 'new') return draftRules.newTerms(draft, from);
  if (is === 'cancel') return draftRules.startTerms(from);
  if (is === 'remove') return draftRules.removeTerm(draft, at);
  if (is === 'also') return draftRules.pressAlso(draft, value);
  return draftRules.typeTerm(draft, at, field, value);
}

const note = shown => {
  if (shown.tiles.length) REACHED.add('tiles');
  if (shown.isOwn) REACHED.add('own dates');
  if (shown.strip.overlaps.length) REACHED.add('overlap');
  if (shown.kept.some(line => /come back/.test(line))) REACHED.add('a report hidden');
  if (shown.kept.some(line => /written for/.test(line))) REACHED.add('a report moved');
  if (shown.from?.preview) REACHED.add('preview');
  if (shown.from?.hint.length) REACHED.add('school hint');
  if (shown.canSave) REACHED.add('can save');
  if (shown.rows.length === 6) REACHED.add('six terms');
  if (/Report \d, \d/.test(shown.foot)) REACHED.add('numbers with a gap');
  if (!shown.rows.length && !shown.tiles.length) REACHED.add('no terms');
  for (const [, , , says] of shown.rows)
    if (says)
      REACHED.add(says.endsWith('needs a name.') ? 'no name' : says.replace(/^.* (needs|ends before|overlap).*/, '$1'));
};

/** The other differences: the foot has the page's name as its tab does, Reporting, and Save Terms is not greyed when only Also Use In changed (class-settings-parity.md, "Bugs today, not to
    copy"). Everything today can save, the new one can. */
function expectedOf(today, draft) {
  const isAlsoOnly = !draft.isChanged && today.also.some(([, , isOn]) => isOn);
  const foot = today.foot.replace('the Reports page', 'the Reporting page');
  return { ...today, foot, canSave: isAlsoOnly ? today.foot !== '' && !today.rows.some(row => row[3]) : today.canSave };
}

function seed(cid, saved, ratings) {
  const row = (id, name) => ({ id, name, block: '', gradeLevel: '9' });
  saveCourses({
    [cid]: row(cid, 'This Class'),
    c2: { ...row('c2', 'English <9>'), block: 'B' },
    c3: row('c3', 'French 9'),
    c4: row('c4', 'Art 9'),
    c5: { ...row('c5', 'Old'), archived: true },
  });
  for (const id of OTHERS) saveReportingTerms(id, id === 'c4' ? school('grandviewheights') : typedTerms);
  if (saved.length) saveReportingTerms(cid, saved);
  _cache.termRatings[cid] = ratings;
  CmTerms.configure({ selectedCourse: () => cid, renderClassManager() {} });
}

const RATINGS = [
  {},
  { s1: { 'term-1': { narrative: 'A' }, 'term-4': { narrative: 'B' } }, s2: { 'term-1': { narrative: 'C' } } },
  { s1: { 'term-3': { narrative: 'D' } } },
];

it(
  'shows what today’s tab shows after every press and every letter typed (X1-X17, X19, X22)',
  { timeout: 60000 + RUNS * 200 },
  async () => {
    const same = fc.property(
      fc.constantFrom(...Object.keys(SAVED)),
      fc.constantFrom(...RATINGS),
      fc.constantFrom('2026-10-20', '2027-09-10'),
      fc.constantFrom(null, { is: 'edit' }, { is: 'new' }), // most of the time the rows are open
      fc.array(press, { minLength: 4, maxLength: 16 }),
      (saved, ratings, today, first, presses) => {
        vi.setSystemTime(new Date(`${today}T18:00:00Z`));
        const cid = `terms${(classNumber += 1)}`;
        CmTerms.reset();
        seed(cid, SAVED[saved](), ratings);
        const from = readTermsFrom(cid);
        let draft = draftRules.startTerms(from);
        for (const one of [null, ...(first ? [first] : []), ...presses]) {
          if (one) {
            if (!canPress(cid, one)) continue;
            pressToday(one);
            draft = pressNow(draft, from, one);
            REACHED.add(one.is);
          }
          const was = shownToday(cid);
          note(was);
          expect(shownNow(cid, draft)).toEqual(expectedOf(was, draft));
        }
      },
    );
    // Chance rarely adds six, so one run always does.
    const toSix = ['typed', RATINGS[0], '2026-10-20', { is: 'edit' }, Array(6).fill({ is: 'add' })];
    await fc.assert(same, { numRuns: RUNS, examples: [toSix] });
    const all = ['part', 'start', 'pick', 'use', 'add', 'edit', 'new', 'cancel', 'remove', 'type', 'also', 'tiles'];
    const more = ['own dates', 'overlap', 'a report hidden', 'a report moved', 'preview', 'school hint', 'can save'];
    const last = ['six terms', 'numbers with a gap', 'no terms', 'no name', 'needs', 'ends before'];
    const unreached = () => [...all, ...more, ...last].filter(name => !REACHED.has(name));
    for (let again = 0; again < 10 && unreached().length; again++) await fc.assert(same, { numRuns: 100 });
    expect(unreached()).toEqual([]);
  },
);

it('gives another class these terms, but never an empty set of them (X16)', () => {
  seed('alsoTo', typedTerms, {});
  const draft = draftRules.pressAlso(draftRules.startTerms(readTermsFrom('alsoTo')), 'c2');
  expect(alsoSaved('alsoTo', draft)).toEqual(['c2']);
  const none = draftRules.removeTerm(draftRules.removeTerm(draft, 0), 0);
  expect(alsoSaved('alsoTo', none)).toEqual([]);
});

it('says what becomes of saved reports, which today’s page never does (X14, X15)', () => {
  seed('kept', typedTerms, RATINGS[1]);
  const says = readTermsTab('kept', draftRules.editTerms(draftRules.startTerms(readTermsFrom('kept')))).kept;
  expect(says).toEqual([
    'Report 4 has 1 saved report. They stay saved and come back if this class has a Term 4 again.',
  ]);
  CmTerms.cmTermEdit?.();
  expect(CmTerms._cmRenderReportingTermsField('kept')).not.toContain('saved report.');
});
