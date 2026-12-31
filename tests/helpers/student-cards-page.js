/**
 * Class Settings, the app's own screen, on a linkedom page and signed in to cardServer (student-cards-server.js), for the
 * tests of students' cards. It is drawn whole: its tabs, its Confirm Box and what goes on the paper are the real ones.
 * The class itself is today's; its cards go through data-api/cards.ts or data-api/cards.ts (useDoor). Nothing here loads
 * teacher/.
 */
import { readFileSync } from 'node:fs';
import { runInThisContext } from 'node:vm';
import { parseHTML } from 'linkedom';
import { CLASS, settle, uuid } from './student-cards-server.js';

export const OTHER_CLASS = uuid(2);
const NodeEvent = globalThis.Event;

/* The two doors. A test file puts `switched` in place of data-api/cards.ts (vi.mock), as a build for the live site puts
   data-api/cards.ts there (scripts/new-door.mjs). */
let inUse = null;
let todays = null;
export function switched(real) {
  todays = inUse = real;
  const through = Object.keys(real).map(name => [name, (...given) => inUse[name](...given)]);
  // data-api/cards.ts takes this one from data-api/cards.ts.
  return { ...Object.fromEntries(through), cardAddress: real.cardAddress };
}
export async function useDoor(name) {
  if (name === 'data-api/cards.ts') {
    inUse = todays;
    return;
  }
  const { layer, openFor } = await import('../../data-api/parts.ts');
  openFor({ ...layer(), classes: { read: () => [{ id: CLASS, role: 'owner' }], refresh: async () => [] } });
  inUse = await import('../../data-api/cards.ts');
}

const realOnes = new Map();
function put(name, value) {
  if (!realOnes.has(name)) realOnes.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
}

/** What the screen asks of a browser and linkedom has none of. None of it says anything about a card. */
function fillIn(document) {
  const nothing = () => undefined;
  const watcher = class {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords = () => [];
  };
  for (const name of ['MutationObserver', 'ResizeObserver', 'IntersectionObserver']) put(name, watcher);
  put('matchMedia', () => ({ matches: true, addEventListener: nothing, removeEventListener: nothing }));
  put('getComputedStyle', () => ({ getPropertyValue: () => '' }));
  put('NodeFilter', { SHOW_ELEMENT: 1, FILTER_ACCEPT: 1, FILTER_REJECT: 2, FILTER_SKIP: 3 });
  put('CSS', { escape: words => words });
  put('screen', { orientation: { addEventListener: nothing } });
  let element = document.createElement('p');
  while (!Object.hasOwn(element, 'getBoundingClientRect')) element = Object.getPrototypeOf(element);
  Object.assign(element, { scrollTo: nothing, scrollIntoView: nothing, getAnimations: () => [] });
  Object.getPrototypeOf(document.body.style).getPropertyPriority = () => '';
  Object.defineProperty(document, 'visibilityState', { value: 'visible' });
}

function browserPage() {
  const { document, window } = parseHTML('<!doctype html><html><head></head><body><div id="root"></div></body></html>');
  const heard = new EventTarget();
  put('document', document);
  for (const name of ['HTMLElement', 'Element', 'Node', 'Event', 'CustomEvent', 'HTMLIFrameElement', 'SVGElement'])
    put(name, window[name]);
  put('addEventListener', heard.addEventListener.bind(heard));
  put('removeEventListener', heard.removeEventListener.bind(heard));
  const [origin, href] = ['https://fullvision.ca', 'https://fullvision.ca/'];
  put('location', { origin, href, hash: '', pathname: '/', search: '' });
  fillIn(document);
  /** Each print: the name and code on every card on the paper as the browser's print is asked for. */
  const prints = [];
  /** The QR code on each card of the last print, as it was drawn: { name, svg }. */
  const squares = [];
  put('print', () => {
    const drawn = [...document.querySelectorAll('svg[aria-label^="QR code for "]')];
    const nameOf = svg => svg.getAttribute('aria-label').replace('QR code for ', '');
    squares.splice(0, squares.length, ...drawn.map(svg => ({ name: nameOf(svg), svg: svg.outerHTML })));
    prints.push(drawn.map(svg => ({ name: nameOf(svg), code: svg.parentNode.querySelector('strong').textContent })));
    heard.dispatchEvent(new NodeEvent('afterprint'));
  });
  const errors = [];
  put('reportError', error => errors.push(error));
  /** The browser puts the page away: another site is opened, or the app is left on a phone. */
  const putAway = () => heard.dispatchEvent(new NodeEvent('pagehide'));
  return { document, prints, squares, errors, putAway };
}

function classHere(id, name, students) {
  COURSES[id] = { id, name, gradingSystem: 'proficiency', gradeLevel: '8' };
  const courseConfigs = { student_page_enabled: true, return_grades: 'on_return' };
  const none = { assessments: [], scores: {}, statuses: {}, rubrics: [], rubricChecks: {} };
  for (const [field, value] of Object.entries({ ...none, students, courseConfigs })) {
    _cache[field][id] = structuredClone(value);
    if (_DATA_KEYS[field]) localStorage.setItem(`gb-${_DATA_KEYS[field]}-${id}`, JSON.stringify(value));
  }
  _classLoads[id] = true;
  _workRead[id] = { at: Date.now() };
  _setServerStudentPage(id, true);
}

/** Presses as a mouse or a keyboard does. */
function click(document, button) {
  const press = new document.defaultView.Event('click', { bubbles: true, cancelable: true });
  button.dispatchEvent(Object.assign(press, { button: 0, detail: 0 }));
}

/** What a teacher does and reads on the page. */
function handsOn(document) {
  const box = () => document.querySelector('[role=alertdialog]');
  const button = (words, within) =>
    [...within.querySelectorAll('button')].find(({ textContent }) => textContent.startsWith(words)) ?? null;
  const press = (words, within = document.getElementById('root')) => {
    const found = button(words, within);
    if (!found || found.disabled) throw new Error(`"${words}" ${found ? 'is off' : 'is not there'}`);
    click(document, found);
  };
  const row = ({ firstName, lastName }) => {
    const name = `${firstName} ${lastName}`;
    return [...document.querySelectorAll('tbody tr')].find(each => each.querySelector('th')?.textContent === name);
  };
  return {
    press,
    has: words => button(words, document.getElementById('root')) !== null,
    isOff: words => button(words, document.getElementById('root'))?.disabled === true,
    asks: () => box()?.textContent ?? null,
    yes: words => press(words, box()),
    /** What the lines under Students' buttons say. */
    says: () => document.querySelector('#page-students')?.closest('section').querySelector('[role=status]').textContent,
    /** ["Card 1 · Made Dec 29", "Not Printed"] */
    card: each => [...(row(each)?.querySelectorAll('td') ?? [])].slice(1, 3).map(({ textContent }) => textContent),
    async unlock(each) {
      click(document, row(each).querySelector('button[aria-label^="Unlock"]'));
      await settle();
    },
    /** Opens the student's panel, and presses the button there. The question is then up, if there is one. */
    async replace(each) {
      press(`${each.firstName} ${each.lastName}`);
      await settle();
      press('Replace and Print');
      await settle();
    },
  };
}

/** Everything this device keeps. */
export const kept = () => JSON.stringify([localStorage._store, sessionStorage._store]);

/** Two classes, signed in, and the ways to go about the page. */
export async function openPage({ server, students }) {
  localStorage.clear();
  sessionStorage.clear();
  const { document, prints, squares, errors, putAway } = browserPage();
  put('__ENV', { SUPABASE_URL: 'https://sb.test', SUPABASE_KEY: 'anon-key-for-tests' });
  put('fetch', server.fetch);
  // Today's door sends what was printed, and an unlock, by the outbox, which waits for the internet.
  Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
  _useSupabase = true;
  classHere(CLASS, 'Science 8', students);
  classHere(OTHER_CLASS, 'Science 9', []);
  if (!globalThis.qrcode) runInThisContext(readFileSync('vendor/qrcode.js', 'utf8'), { filename: 'vendor/qrcode.js' });
  const { createElement } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { ClassSettings } = await import('../../features/class-settings/web/ClassSettings.tsx');
  const { readClassDetails } = await import('../../data-api/classDetails.ts');
  // After the page's files, which bring the real client with them.
  put('getSupabase', () => server.client);
  const none = () => undefined;
  const ways = { onOpenGradebook: none, onOpenStudent: none, onGuard: none, onStep: none, onNew: none, onGone: none };
  let root = null;
  const show = async (id = CLASS, tab = 'student-page') => {
    root ??= createRoot(document.getElementById('root'));
    const site = 'https://fullvision.ca';
    root.render(createElement(ClassSettings, { of: readClassDetails(id), tab, onGo: none, site, ...ways }));
    await settle();
  };
  const close = async () => {
    root?.unmount();
    root = null;
    await settle();
  };
  return {
    ...handsOn(document),
    prints,
    squares,
    errors,
    putAway,
    show,
    close,
    words: () => document.body.textContent,
  };
}

/** Everything as it was before openPage. */
export function closePage() {
  for (const [name, was] of realOnes) {
    if (was) Object.defineProperty(globalThis, name, was);
    else delete globalThis[name];
  }
  realOnes.clear();
  for (const id of [CLASS, OTHER_CLASS]) {
    for (const held of [COURSES, _classLoads, _workRead, _serverStudentPage]) delete held[id];
    for (const field of Object.values(_cache)) if (field && typeof field === 'object') delete field[id];
  }
  window.v2Queue.clear();
  delete navigator.onLine;
  _forgetCardsPrintedHere();
  _useSupabase = false;
  localStorage.clear();
  sessionStorage.clear();
}
