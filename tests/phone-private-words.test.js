/**
 * Who can see what: the words of a Concern, a Note and anything saved from a reflection wait for Show on the phone, as on the
 * computer, because others may see the screen (Colin, Dec 23 2026: "on the phone too"). They wait in the feed, on the
 * student's page, among their open concerns, in the sheet that edits one and in its follow-ups. The rule:
 * docs/decisions/topics/observations-and-bulletins.md, "Who Can See an Observation".
 */
import './setup-mobile.js';
import { parseHTML } from 'linkedom';
import { openOnDoor, studentNamed } from './helpers/class-on-door.js';
import { hideWords } from '../teacher-mobile/observe-notes.ts';
import { toggle } from '../teacher-mobile/private-words.ts';

const CID = 'fern-class';
const note = (id, words, more, day) => [
  'observation',
  id,
  { student: 'cece', words, day: `2026-10-${day}`, tags: [], ...more },
];
const THINGS = [
  ...studentNamed('cece', 'Cece', 'Adams'),
  note('c1', 'Secret concern', { type: 'concern' }, 10),
  ['followup', 'f1', { observation: 'c1', kind: 'called_home', words: 'Secret call' }],
  note('n1', 'Secret note', { type: 'note' }, 11),
  note('r1', 'Secret reflection', { type: 'strength', context: 'reflection' }, 12),
  note('s1', 'Led the lab', { type: 'strength' }, 13),
];
let saved;
let page;
beforeEach(async () => {
  await openOnDoor({ id: CID, fields: { name: 'Science 8', grade: '8' }, things: THINGS });
  hideWords();
  saved = globalThis.document;
  page = parseHTML('<!doctype html><html><body></body></html>').document;
  globalThis.document = page;
});
afterEach(() => {
  globalThis.document = saved;
});

const draw = html => (page.body.innerHTML = html);
const said = () => page.body.innerHTML;
const card = id => page.querySelector(`.m-obs-card[data-obid="${id}"]`);

it('in the feed, only what can leave the teacher shows its words', () => {
  draw(MObserve.renderFeed(CID));
  expect(said()).not.toContain('Secret');
  expect(card('s1').textContent).toContain('Led the lab');
  for (const id of ['c1', 'n1', 'r1']) {
    expect(card(id).querySelector('.m-obs-text').textContent).toContain('Hidden on screen.');
    expect(card(id).querySelector('[data-pw-toggle]').getAttribute('aria-label')).toBe('Show Note About Cece Adams');
  }
  expect(card('s1').querySelector('[data-pw-toggle]')).toBeNull();
});

it('Show says that note’s words and no other’s, Hide takes them back, and the feed opened again hides them', () => {
  draw(MObserve.renderFeed(CID));
  toggle(card('c1').querySelector('[data-pw-toggle]'));
  expect(card('c1').textContent).toContain('Secret concern');
  expect(card('c1').querySelector('[data-pw-toggle]').textContent).toBe('Hide');
  expect(said()).not.toMatch(/Secret (note|reflection)/);

  toggle(card('c1').querySelector('[data-pw-toggle]'));
  expect(said()).not.toContain('Secret');

  toggle(card('n1').querySelector('[data-pw-toggle]'));
  draw(MObserve.renderFeed(CID));
  expect(said()).not.toContain('Secret');
});

it('a student’s page and their open concerns hide them too', () => {
  draw(
    MObserve.studentCards(CID, 'cece')
      .map(({ html }) => html)
      .join(''),
  );
  expect(said()).not.toContain('Secret');
  draw(MStudentDetail.concernsSheetHtml(CID, 'cece'));
  expect(page.querySelector('.m-sp-concern-text').textContent).toContain('Hidden on screen.');
  expect(said()).not.toContain('Secret');
});

it('the sheet that edits one keeps its box and its follow-ups hidden until Show', () => {
  let sheet = '';
  const present = MComponents.presentSheet;
  MComponents.presentSheet = html => (sheet = html);
  MObserve.presentEditObsSheet(CID, 'cece', 'c1');
  MComponents.presentSheet = present;
  draw(sheet);
  const box = page.getElementById('m-obs-text');
  const list = page.querySelector('[data-fu-block="panel"]');
  expect(box.hasAttribute('hidden')).toBe(true);
  expect(list.textContent).toContain('Hidden on screen.');
  expect(list.textContent).not.toContain('Secret');

  toggle(page.querySelector('[data-pw-toggle]'));
  expect(box.hasAttribute('hidden')).toBe(false);
  expect(box.textContent).toBe('Secret concern');
  expect(list.textContent).toContain('Secret call');
  expect(page.querySelector('[data-pw-toggle]')).toBeNull();
});
