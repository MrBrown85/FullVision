/**
 * A class changed in another tab is read again here, and then the page is drawn again if the class's version moved. Demo
 * Mode's class has no version, so the page kept the old class on screen. Nothing else is drawn more than it was: a draw
 * closes an open menu and goes back to the top.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { _crossTabChannel } from '../shared/data-other-tabs.ts';
import { _revalidateActiveClass } from '../shared/data-server-changes.ts';
import { settle } from './helpers/fake-supabase.js';
import { clearClass, seedClass } from './helpers/pin-save-paths.js';
import { CID, openClass, signIn } from './helpers/signed-in-class.js';

const DEMO = 'sci8';
const NOOR = { id: 'noor', firstName: 'Noor', lastName: 'Adams' };
const AVA = { id: 'ava', firstName: 'Ava', lastName: 'Adams' };

let teacher;
let was;
beforeEach(() => {
  was = { isDemoMode: window.isDemoMode, getCurrentPage: Router.getCurrentPage, quiet: _REFRESH_QUIET_MS };
  _REFRESH_QUIET_MS = 0;
  teacher = signIn();
  _initCrossTab();
});
afterEach(() => {
  teacher.signOut();
  clearClass(DEMO);
  _supabaseDegraded = false;
  window.isDemoMode = was.isDemoMode;
  Router.getCurrentPage = was.getCurrentPage;
  _REFRESH_QUIET_MS = was.quiet;
});

/** What the page shows each time it is drawn while `act` is done. */
async function drawnBy(cid, act) {
  const drawn = [];
  Router.getCurrentPage = () => ({ render: () => drawn.push(getStudents(cid).map(({ firstName }) => firstName)) });
  act();
  await _refreshState[cid]?.running;
  await settle();
  return drawn;
}

const heardFromTab = cid => () =>
  _crossTabChannel.onmessage({ data: { type: 'data-changed', cid, field: 'students' } });
const readAgain = cid => () => _handleExternalCourseUpdate(cid, 'gradebook');

describe('Demo Mode', () => {
  beforeEach(() => {
    _useSupabase = false;
    window.isDemoMode = () => true;
    saveCourses({ [DEMO]: { id: DEMO, name: 'Science 8' } });
    saveConfig({ activeCourse: DEMO });
    seedClass(DEMO, { students: [AVA, NOOR] });
    localStorage.setItem('gb-students-' + DEMO, JSON.stringify([AVA]));
  });

  it('a student who goes in another tab goes from the page here', async () => {
    expect(await drawnBy(DEMO, heardFromTab(DEMO))).toEqual([['Ava']]);
  });

  it('nothing else draws the page: not reading the class again, nor this tab’s own save or return to it', async () => {
    await drawnBy(DEMO, heardFromTab(DEMO)); // its mark is used up
    expect(await drawnBy(DEMO, readAgain(DEMO))).toEqual([]);
    expect(await drawnBy(DEMO, () => saveStudents(DEMO, [AVA, NOOR]))).toEqual([]);
    expect(await drawnBy(DEMO, _revalidateActiveClass)).toEqual([]);
  });
});

it('signed in: the page is drawn when the class changed, and left alone when a check finds nothing new', async () => {
  await openClass(teacher.fake);
  expect(await drawnBy(CID, readAgain(CID))).toEqual([]);
  expect(await drawnBy(CID, heardFromTab(CID))).toEqual([]);
  teacher.server.version = 2;
  expect(await drawnBy(CID, heardFromTab(CID))).toHaveLength(1);
  expect(await drawnBy(CID, readAgain(CID))).toEqual([]);
});

it('signed in, the server lost: the page is left alone', async () => {
  await openClass(teacher.fake);
  _useSupabase = false;
  _supabaseDegraded = true;
  expect(await drawnBy(CID, heardFromTab(CID))).toEqual([]);
});
