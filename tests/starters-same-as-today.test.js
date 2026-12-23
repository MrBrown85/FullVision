/**
 * My Sentence Starters in the new app (data-api/starters.ts, features/observations/model/myStarters.ts) against today's
 * page (teacher/page-starters.ts): the same presses leave the same list stored, and each row says the same. Then what
 * only the new page's door does: a row's name that stays when the server names it, and an answer when the device is full.
 * It goes when the old page does, but for those two.
 */
import { runInThisContext } from 'node:vm';
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseHTML } from 'linkedom';
import { appSource } from './helpers/app-source.js';
import { makeFakeSupabase, settle } from './helpers/fake-supabase.js';
import { noteChoice } from '../data-api/changes.ts';
import { addStarter } from '../data-api/observations.ts';
import {
  addSuggestedStarters,
  changeStarter,
  moveStarter,
  readMyStarters,
  readSuggestedStarters,
  removeStarter,
} from '../data-api/starters.ts';
import { contextName, typeName } from '../features/observations/model/kinds.ts';
import { deleteWords } from '../features/observations/model/myStarters.ts';

runInThisContext(appSource('teacher/page-starters.ts'), { filename: 'teacher/page-starters.ts' });

const KEY = 'gb-obs-templates-teacher';
const MADE_UP = [
  {
    id: 's1',
    text: 'Shared the last beaker',
    sentiment: 'strength',
    context: 'small-group',
    dims: ['respect'],
    uses: 2,
  },
  { id: 's2', text: 'Sums & <b>tags</b> “é”', sentiment: null, context: null, dims: [], uses: 0 },
  { id: 's3', text: 'Rushed the write-up', sentiment: 'growth', context: null, dims: ['cc:COM', 'curiosity'], uses: 9 },
  { id: 's4', text: 'Left early', sentiment: 'concern', context: 'independent', dims: [], uses: 1 },
];
const real = { document: globalThis.document, showConfirm: globalThis.showConfirm, setItem: localStorage.setItem };
let asked;

function start(rows) {
  _cache.observationTemplates = {};
  localStorage.setItem(KEY, JSON.stringify(rows));
}
const stored = () => JSON.parse(localStorage.getItem(KEY));

/** Today's page, open on these starters. `press` presses a button, by what it does and which starter it is on. */
function openToday(rows) {
  start(rows);
  const { document, Event } = parseHTML(
    '<html><body><div id="page-layout"></div><div id="sidebar-mount"></div><div id="page-toolbar-mount"></div><main id="main"></main></body></html>',
  );
  globalThis.document = document;
  PageStarters.init();
  const fire = (el, type) => el.dispatchEvent(new Event(type, { bubbles: true }));
  const press = (does, id = '', more = '') => {
    const on = document.querySelector(`[data-action="${does}"]${id && `[data-tplid="${id}"]`}${more}`);
    if (!on.hasAttribute('disabled')) fire(on, 'click');
  };
  const type = words => {
    const box = document.getElementById('ms-text');
    box.value = words;
    fire(box, 'input');
  };
  const choose = (which, value) => {
    const box = document.querySelector(`[data-action-change="${which}"]`);
    Object.defineProperty(box, 'value', { value });
    fire(box, 'change');
  };
  return { document, press, type, choose };
}

beforeEach(() => {
  localStorage.clear();
  asked = [];
  globalThis.showConfirm = window.showConfirm = (title, message, yes, _look, onYes) => {
    asked.push(message);
    onYes();
  };
});
afterEach(() => {
  PageStarters.destroy();
  globalThis.document = real.document;
  globalThis.showConfirm = window.showConfirm = real.showConfirm;
  localStorage.setItem = real.setItem;
  start([]);
});

describe('the same as today’s page', () => {
  it('shows the same rows in the same order, each with its type, context, tags and Times Used (K6)', () => {
    const { document } = openToday(MADE_UP);
    const words = (row, look) => [...row.querySelectorAll(look)].map(each => each.textContent);
    const today = [...document.querySelectorAll('.ms-row[data-tplid]')].map(row => ({
      text: row.querySelector('.ms-row-text').textContent,
      pills: words(row, '.obs-pill-type, .obs-pill-context, .obs-card-dim').map(each => each.trim()),
      uses: row.querySelector('.ms-row-uses').textContent,
    }));
    expect(today).toHaveLength(MADE_UP.length);
    start(MADE_UP);
    const ours = readMyStarters().map(({ text, type, context, tags, uses }) => ({
      text,
      pills: [type && typeName(type), context && contextName(context), ...tags.map(({ name }) => name)].filter(Boolean),
      uses: String(uses),
    }));
    expect(ours).toEqual(today);
  });

  it('a move, up or down, from every row stores the same list, and an end one moves nowhere (K7)', () => {
    for (const { id } of MADE_UP)
      for (const by of [-1, 1]) {
        openToday(MADE_UP).press('msMove', id, `[data-dir="${by}"]`);
        const today = stored();
        PageStarters.destroy();
        start(MADE_UP);
        moveStarter(id, by);
        expect(stored(), `${id} by ${by}`).toEqual(today);
      }
  });

  it('several moves, one after another, end in the same order (K7)', () => {
    const moves = [['s4', -1], ['s4', -1], ['s1', 1], ['s3', -1], ['s4', -1]]; // prettier-ignore
    const { press } = openToday(MADE_UP);
    for (const [id, by] of moves) press('msMove', id, `[data-dir="${by}"]`);
    const today = stored();
    start(MADE_UP);
    for (const [id, by] of moves) moveStarter(id, by);
    expect(stored()).toEqual(today);
    expect(today.map(({ id }) => id)).not.toEqual(MADE_UP.map(({ id }) => id));
  });

  it('✕ asks in the same words and leaves the same list (K11)', () => {
    for (const { id, text } of MADE_UP) {
      openToday(MADE_UP).press('msDelete', id);
      const today = stored();
      expect(today).toHaveLength(MADE_UP.length - 1);
      PageStarters.destroy();
      start(MADE_UP);
      expect(deleteWords(text)).toBe(asked.at(-1));
      removeStarter(id);
      expect(stored()).toEqual(today);
    }
  });

  it('Edit stores the same words, type, context and tags, and keeps Times Used (K9)', () => {
    const { press, type, choose } = openToday(MADE_UP);
    press('msEdit', 's1');
    type('  Shared <i>the</i> beaker ');
    choose('msType', 'note');
    choose('msContext', '');
    press('msTag', '', '[data-value="curiosity"]');
    press('msSave');
    const today = stored();
    start(MADE_UP);
    const words = {
      text: '  Shared <i>the</i> beaker ',
      type: 'note',
      context: null,
      tagIds: ['respect', 'curiosity'],
    };
    changeStarter('s1', words);
    expect(stored()).toEqual(today);
    expect(today[0]).toMatchObject({ text: 'Shared <i>the</i> beaker', uses: 2, dims: ['respect', 'curiosity'] });
  });

  it('offers the same six, with the same types and tags, and adds the same six (K13, K14)', () => {
    const { document, press } = openToday([]);
    const offered = [...document.querySelectorAll('.is-suggestion .cm-starter-text')].map(each => each.textContent);
    press('msAddSuggested');
    const plain = () => stored().map(({ id: _made, ...row }) => row);
    const today = plain();
    start([]);
    expect(readSuggestedStarters().map(({ text }) => text)).toEqual(offered);
    expect(addSuggestedStarters()).toBe(true);
    expect(plain()).toEqual(today);
    expect(today.map(({ sentiment }) => sentiment)).toEqual(
      ['strength', 'strength', 'strength', 'growth', 'strength', 'strength'], // prettier-ignore
    );
    expect(today.every(({ dims }) => dims.length === 1)).toBe(true);
  });
});

it('says no to every save when the device is full (K15)', () => {
  start(MADE_UP);
  readMyStarters();
  localStorage.setItem = () => {
    throw Object.assign(new Error('full'), { name: 'QuotaExceededError' });
  };
  const words = { text: 'Kept trying', type: null, context: null, tagIds: [] };
  expect(addStarter(words)).toBe(null);
  expect(changeStarter('s1', words)).toBe(false);
  expect(moveStarter('s2', 1)).toBe(false);
  expect(removeStarter('s3')).toBe(false);
  expect(addSuggestedStarters()).toBe(false);
  localStorage.setItem = real.setItem;
  expect(moveStarter('s2', 1)).toBe(true);
});

describe('a new starter, once the server names it', () => {
  const was = {};
  beforeEach(() => {
    Object.assign(was, { getSupabase: globalThis.getSupabase, use: _useSupabase, teacher: _teacherId });
    const fake = makeFakeSupabase();
    globalThis.getSupabase = () => fake;
    _useSupabase = true;
    _teacherId = 'teacher-uuid';
    window.v2Queue?.clear();
  });
  afterEach(() => {
    globalThis.getSupabase = was.getSupabase;
    _useSupabase = was.use;
    _teacherId = was.teacher;
    window.v2Queue?.clear();
  });

  it('is changed, moved and deleted by the id the page first knew', async () => {
    start([]);
    const words = { text: 'Kept trying', type: 'strength', context: null, tagIds: [] };
    const first = addStarter(words);
    addStarter({ ...words, text: 'Second' });
    await settle();
    noteChoice(); // the rename is told as an event, which the tests' stand-in page drops
    expect(readMyStarters()[0].id).not.toBe(first);
    expect(moveStarter(first, 1)).toBe(true);
    expect(changeStarter(first, { ...words, text: 'Kept trying longer' })).toBe(true);
    expect(readMyStarters().map(({ text }) => text)).toEqual(['Second', 'Kept trying longer']);
    expect(removeStarter(first)).toBe(true);
    expect(readMyStarters().map(({ text }) => text)).toEqual(['Second']);
  });
});
