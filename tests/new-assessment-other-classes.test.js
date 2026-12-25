/** New work with another class ticked (features/new-assessment/model/afterSave.ts), saved to a server: it must be made in both. */
import './setup.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { clearClass, seedClass, settle, signIn, U } from './helpers/pin-save-paths.js';
import { afterSave, savedWork } from '../features/new-assessment/model/afterSave.ts';
import { openForm, withDraft } from '../features/new-assessment/model/form.ts';
import { formSaved } from '../features/new-assessment/model/saving.ts';

// The other class comes from the server, after the first piece's own save has had time to land.
vi.mock('../shared/data-class-loading.ts', async actual => ({ ...(await actual()), loadClass: () => settle() }));

const [HERE, THERE] = [U(1), U(2)];
const LABS = U(61);

let session, wasDemo;
beforeEach(() => {
  wasDemo = window.isDemoMode;
  window.isDemoMode = () => false;
  localStorage.clear();
  session = signIn();
  _teacherId = 'teacher';
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
  seedClass(HERE, { categories: [{ id: LABS, name: 'Labs', weight: 100 }] });
  seedClass(THERE, { categories: [{ id: U(62), name: 'Tests', weight: 100 }] });
  COURSES[THERE].name = 'History 12';
});
afterEach(() => {
  clearClass(HERE);
  clearClass(THERE);
  v2Queue.clear();
  session.signOut();
  localStorage.clear();
  window.isDemoMode = wasDemo;
});

const titlesIn = classId => getAssessments(classId).map(({ title }) => title);

it.each(['at once', 'late', 'at once, and the work is deleted'])(
  'makes it in both classes, or says it did not, when the server answers %s',
  async answers => {
    if (answers === 'late') session.fake.hold();
    const form = openForm(HERE);
    const draft = {
      ...form.draft,
      title: 'Cell Lab',
      categoryId: LABS,
      scoring: 'complete',
      classes: { ticked: [THERE], isPerClass: false, dates: {} },
    };
    const saved = await formSaved(withDraft(form, draft), 'create');
    expect(saved.stop).toBeNull();
    if (answers.endsWith('deleted')) saveAssessments(HERE, []);
    const check = vi.fn(async plans => plans.map(plan => ({ ...plan, categoryId: U(62) })));
    const say = vi.fn();
    await afterSave(savedWork(HERE, draft, saved), { update: async () => [], check, say, fail: vi.fn() });
    if (answers === 'late') await session.fake.release();
    await settle();
    const words = say.mock.calls.map(([said]) => said.words);
    if (answers.endsWith('deleted')) {
      expect(words).toEqual(['Not added to History 12. Check your internet connection, then try again.']);
      return;
    }
    expect([titlesIn(HERE), titlesIn(THERE)]).toEqual([['Cell Lab'], ['Cell Lab']]);
    expect(check).toHaveBeenCalledOnce(); // no Labs there
    expect(words).toEqual(['Added to History 12.']);
    const made = session.fake.committed.filter(({ name }) => name === 'create_assessment');
    expect(made.map(({ params }) => params.p_course_id)).toEqual([HERE, THERE]);
    const [first, copy] = [getAssessments(HERE)[0], getAssessments(THERE)[0]];
    expect([_isUuid(first.id), _isUuid(copy.id), copy.copyGroup]).toEqual([true, true, first.copyGroup]);
  },
);
