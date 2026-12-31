/**
 * Who can see what: the words of a Concern, a Note and anything saved from a reflection wait for Show on the phone, as on the
 * computer, because others may see the screen (Colin, Dec 23 2026: "on the phone too"). They wait in the feed, on the
 * student's page, among their open concerns, in the sheet that edits one and in its follow-ups. The rule:
 * docs/decisions/topics/observations-and-bulletins.md, "Who Can See an Observation".
 */
import './setup-mobile.js';
import { parseHTML } from 'linkedom';
import { hideWords } from '../teacher-mobile/observe-notes.ts';
import { toggle } from '../teacher-mobile/private-words.ts';

const CID = 'test';
const at = day => `2026-10-${day}T18:00:00.000Z`;
const NOTES = [
  {
    id: 'c1',
    text: 'Secret concern',
    sentiment: 'concern',
    followUps: [{ id: 'f1', text: 'Secret call', date: '2026-10-12' }],
  },
  { id: 'n1', text: 'Secret note', sentiment: 'note' },
  { id: 'r1', text: 'Secret reflection', sentiment: 'strength', context: 'reflection' },
  { id: 's1', text: 'Led the lab', sentiment: 'strength' },
].map((note, i) => ({ studentId: 'stu1', dims: [], created: at(10 + i), ...note }));
const MOCKS = {
  getStudents: () => [{ id: 'stu1', firstName: 'Cece', lastName: 'Adams', preferred: '', designations: [] }],
  sortStudents: all => all,
  displayName: ({ firstName, lastName }) => `${firstName} ${lastName}`,
  getAllQuickObs: () => NOTES,
  getStudentQuickObs: () => NOTES,
  getActiveCourse: () => CID,
};
const saved = {};
let page;
beforeEach(() => {
  for (const [name, put] of Object.entries(MOCKS)) [saved[name], globalThis[name]] = [globalThis[name], put];
  standInsChanged();
  hideWords();
  saved.document = globalThis.document;
  page = parseHTML('<!doctype html><html><body></body></html>').document;
  globalThis.document = page;
});
afterEach(() => {
  for (const [name, was] of Object.entries(saved)) globalThis[name] = was;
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
    MObserve.studentCards(CID, 'stu1')
      .map(({ html }) => html)
      .join(''),
  );
  expect(said()).not.toContain('Secret');
  draw(MStudentDetail.concernsSheetHtml(CID, 'stu1'));
  expect(page.querySelector('.m-sp-concern-text').textContent).toContain('Hidden on screen.');
  expect(said()).not.toContain('Secret');
});

it('the sheet that edits one keeps its box and its follow-ups hidden until Show', () => {
  let sheet = '';
  const present = MComponents.presentSheet;
  MComponents.presentSheet = html => (sheet = html);
  MObserve.presentEditObsSheet(CID, 'stu1', 'c1');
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
