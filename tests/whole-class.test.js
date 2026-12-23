/** Download All My Data never writes a class it has not read, and says which it could not check (shared/whole-class.ts). */
import './setup.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AllMyData } from '../shared/all-my-data.ts';
import { wholeClass } from '../shared/whole-class.ts';

const CID = 'c0000000-0000-4000-8000-0000000000a1';
const ADA = 'c0000000-0000-4000-8000-0000000000a2';
const note = (id, body) => ({ id, body, enrollment_ids: [ADA], tag_ids: [], created_at: '2026-09-10T10:00:00Z' });
const NEWEST = note('c0000000-0000-4000-8000-0000000000a3', 'newest');
const OLDER = note('c0000000-0000-4000-8000-0000000000a4', 'older');

let isDown;
let was;

function server() {
  const student = { enrollment_id: ADA, student_id: ADA, first_name: 'Ada', last_name: 'Lovelace', roster_position: 1 };
  const bundle = {
    version: 7,
    gradebook: { course: { id: CID }, students: [student], assessments: [], categories: [], modules: [] },
    learning_map: { competency_groups: [], subjects: [] },
    observations: { observations: [NEWEST], follow_ups: [], total: 2 },
  };
  const answers = { get_class_bundle: bundle, get_observations: { observations: [NEWEST, OLDER], total: 2 } };
  return {
    rpc: async name =>
      isDown ? { data: null, error: { message: 'Failed to fetch' } } : { data: answers[name] ?? null },
  };
}

/** Runs the download, and answers what it said and whether it saved a file. */
async function download() {
  const said = [];
  const save = vi.fn();
  await AllMyData.run({
    library: async () => ({ Workbook: vi.fn() }),
    teacher: async () => 'A Teacher',
    say: words => said.push(words),
    save,
  });
  return { said, save };
}

beforeEach(() => {
  was = { getSupabase, _useSupabase, courses: COURSES };
  localStorage.clear();
  Object.keys(_DATA_KEYS).forEach(field => delete _cache[field][CID]);
  saveCourses({ [CID]: { id: CID, name: 'Science 8', gradingSystem: 'proficiency' } });
  _useSupabase = true;
  globalThis.__FV_CLASS_BUNDLE = true;
  globalThis.getSupabase = server;
  isDown = false;
});

afterEach(() => {
  globalThis.getSupabase = was.getSupabase;
  _useSupabase = was._useSupabase;
  globalThis.__FV_CLASS_BUNDLE = false;
  saveCourses(was.courses);
});

it('makes no file from a class that did not load, names it, and reads it again the next time', async () => {
  isDown = true;
  const { said, save } = await download();
  expect(save).not.toHaveBeenCalled();
  expect(said.at(-1)).toMatch(/^Science 8.* could not be loaded, so no file was made\./);

  isDown = false;
  expect(await wholeClass(CID)).toBe(true);
  expect(getStudents(CID).map(({ firstName }) => firstName)).toEqual(['Ada']);
  // And the older observations, which come after the class.
  expect(getQuickObs(CID)[ADA].map(({ text }) => text)).toEqual(['newest', 'older']);

  // A copy this device has is worth a file, which says it could not be checked.
  isDown = true;
  _classFresh[CID] = false;
  expect(await wholeClass(CID)).toBe(false);
});
