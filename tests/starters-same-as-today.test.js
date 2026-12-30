import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { addStarter } from '../data-api/observations.ts';
import {
  addSuggestedStarters,
  changeStarter,
  moveStarter,
  readMyStarters,
  removeStarter,
} from '../data-api/starters.ts';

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

beforeEach(() => {
  localStorage.clear();
  asked = [];
  globalThis.showConfirm = window.showConfirm = (title, message, yes, _look, onYes) => {
    asked.push(message);
    onYes();
  };
});
afterEach(() => {
  globalThis.document = real.document;
  globalThis.showConfirm = window.showConfirm = real.showConfirm;
  localStorage.setItem = real.setItem;
  start([]);
});

describe('the same as today’s page', () => {
  it('Edit takes no blank words, and leaves the starter as it was', () => {
    start(MADE_UP);
    readMyStarters();
    expect(changeStarter('s1', { text: '  ', type: null, context: null, tagIds: [] })).toBe(false);
    expect(stored()).toEqual(MADE_UP);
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
