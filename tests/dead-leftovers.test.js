/**
 * Three dead leftovers are removed from a teacher's device (the move to the server, Step 4a;
 * shared/dead-leftovers.js): the old `dims` inside a term rating (A1), the gb-mig-bak- backups (I), and each
 * class's own sentence starters from before they belonged to the teacher (J). Each removes its own keys or field
 * and nothing else; nothing goes while a save waits in the outbox; Demo Mode keeps its starters.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { STORAGE_KINDS } from '../shared/storage-kinds.js';
import { deviceOnlyCounts } from '../shared/device-only-held.js';
import { CID, ENR, SEC, openClass, setOnline, signIn } from './helpers/signed-in-class.js';

const CID2 = 'e0000000-0000-4000-8000-000000000002';
const OUTBOX = /^fv-(sync-queue-v1|sync-dead-letter-v1|oq-j:|idmap-v1)/;
const RATING = { dims: { engagement: 3, curiosity: 2 }, narrative: 'Mine', absences: 4 };
const TEACHER_LIST = [{ id: 'e0000000-0000-4000-8000-0000000000a1', text: 'Shows effort', dims: [], uses: 2 }];

/** A device holding every key in shared/storage-kinds.js, for two classes where a key is a class's. */
function fillDevice() {
  STORAGE_KINDS.forEach(row => {
    if (OUTBOX.test(row.key)) return; // the outbox's own, left as signing in made them
    const names = /[-_:]$/.test(row.key) ? [row.key + CID, row.key + CID2] : [row.key];
    names.forEach(name => localStorage.getItem(name) === null && localStorage.setItem(name, '{"kept":1}'));
  });
  [CID, CID2].forEach(cid => {
    localStorage.setItem('gb-mig-bak-statuses-' + cid, '{"data":"{}","ts":1}');
    localStorage.setItem('gb-term-ratings-' + cid, JSON.stringify({ [ENR]: { 'term-1': RATING } }));
  });
  localStorage.setItem('gb-obs-templates-teacher', JSON.stringify(TEACHER_LIST));
  localStorage.setItem('gb-obs-templates-' + CID, JSON.stringify([{ id: 'old1', text: ' shows EFFORT ' }]));
  localStorage.setItem('gb-obs-templates-' + CID2, JSON.stringify([{ id: 'old2', text: 'Asks questions' }]));
  delete _cache.observationTemplates.teacher;
  _rememberServerState('observationTemplates', 'teacher', TEACHER_LIST); // as a class load leaves it
}
/** The end of a class load that downloaded `list` as the teacher's starters. */
function loadEnds(list) {
  DeadLeftovers.fromServer(list);
  DeadLeftovers.classStarters(CID);
}
const device = () =>
  Object.fromEntries(
    Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).map(k => [k, localStorage.getItem(k)]),
  );
/** What differs between two pictures of the device, the outbox's own keys aside. */
function changes(before, after) {
  const mine = k => !OUTBOX.test(k);
  return {
    gone: Object.keys(before)
      .filter(k => mine(k) && !(k in after))
      .sort(),
    changed: Object.keys(after)
      .filter(k => mine(k) && before[k] !== after[k])
      .sort(),
  };
}
const starters = key => JSON.parse(localStorage.getItem(key)).map(t => t.text);

let s;
beforeEach(async () => {
  s = signIn();
  await s.sendAll(); // signing in saved the open class: the outbox is empty before each test
  s.fake.calls.length = 0;
});
afterEach(() => s.signOut());

describe('on a device that holds every key the app keeps', () => {
  it('I: start-up removes the backups and nothing else', () => {
    fillDevice();
    const before = device();
    DeadLeftovers.backups();
    expect(changes(before, device())).toEqual({
      gone: [CID, CID2].flatMap(c => ['gb-mig-bak-' + c, 'gb-mig-bak-statuses-' + c]).sort(),
      changed: [],
    });
    expect(deviceOnlyCounts().held['I backups']).toBe(0);
  });

  it('J: a starter the teacher’s list lacks is added, and the class lists go once the server holds it', async () => {
    fillDevice();
    const before = device();
    loadEnds(TEACHER_LIST);
    // Added and on its way; the class lists stay until the server shows it.
    expect(changes(before, device())).toEqual({ gone: [], changed: ['gb-obs-templates-teacher'] });
    expect(starters('gb-obs-templates-teacher')).toEqual(['Shows effort', 'Asks questions']);
    await s.sendAll();
    expect(s.callsTo('upsert_observation_template').map(p => p.p_body)).toEqual(['Asks questions']);

    // A load whose list still lacks it (the add was refused) removes nothing and does not add it twice.
    loadEnds(TEACHER_LIST);
    expect(changes(before, device()).gone).toEqual([]);
    expect(starters('gb-obs-templates-teacher')).toEqual(['Shows effort', 'Asks questions']);
    await s.sendAll();

    // A load that failed, or that downloaded no list, removes nothing.
    _loadError[CID] = true;
    loadEnds([...TEACHER_LIST, { id: 'e0000000-0000-4000-8000-0000000000a2', text: 'Asks questions' }]);
    delete _loadError[CID];
    DeadLeftovers.fromServer(null);
    DeadLeftovers.classStarters(CID);
    expect(changes(before, device()).gone).toEqual([]);

    loadEnds([...TEACHER_LIST, { id: 'e0000000-0000-4000-8000-0000000000a2', text: 'Asks questions' }]);
    expect(changes(before, device()).gone).toEqual(['gb-obs-templates-' + CID, 'gb-obs-templates-' + CID2]);
    const counts = deviceOnlyCounts().held;
    expect([counts['J lists'], counts['J starters']]).toEqual([0, 0]);
  });

  it('A1: a class load saves each term rating without its dims, and keeps the rest of it', async () => {
    localStorage.setItem('gb-term-ratings-' + CID, JSON.stringify({ [ENR]: { 'term-1': RATING } }));
    localStorage.setItem('gb-term-ratings-' + CID2, JSON.stringify({ [ENR]: { 'term-1': RATING } }));
    expect(deviceOnlyCounts().held.A1).toBe(2);
    await openClass(s.fake);
    const kept = JSON.parse(localStorage.getItem('gb-term-ratings-' + CID))[ENR]['term-1'];
    expect(kept).toEqual({ narrative: 'Mine', absences: 4 });
    // Another class's copy waits for its own load.
    expect(JSON.parse(localStorage.getItem('gb-term-ratings-' + CID2))[ENR]['term-1']).toEqual(RATING);
  });

  it('nothing is removed while a save waits in the outbox', () => {
    fillDevice();
    setOnline(false);
    window.v2.saveGoal(ENR, SEC, 'Read more');
    expect(window.v2Queue.stats().queued).toBeGreaterThan(0);
    const before = device();
    DeadLeftovers.backups();
    loadEnds([...TEACHER_LIST, { id: 'a2', text: 'Asks questions' }]);
    const ratings = { [ENR]: { 'term-1': structuredClone(RATING) } };
    expect(DeadLeftovers.withoutOldRatings(ratings)[ENR]['term-1']).toEqual(RATING);
    expect(changes(before, device())).toEqual({ gone: [], changed: [] });
  });

  it('Demo Mode keeps each class’s own starters, and loses its backups', () => {
    fillDevice();
    localStorage.setItem('gb-demo-mode', '1');
    const before = device();
    loadEnds([...TEACHER_LIST, { id: 'a2', text: 'Asks questions' }]);
    expect(changes(before, device())).toEqual({ gone: [], changed: [] });
    DeadLeftovers.backups();
    expect(changes(before, device()).gone).toHaveLength(4);
    expect(starters('gb-obs-templates-' + CID2)).toEqual(['Asks questions']);
  });
});
