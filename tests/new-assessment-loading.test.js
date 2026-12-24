/**
 * The class New Assessment is opened on (app/useClassFor.ts, features/new-assessment/web/useNewAssessment.tsx): the one
 * the link names or none, and nothing is made in one that has not loaded.
 */
import './setup.js';
import { parseHTML } from 'linkedom';
import { createElement, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { NOT_OPEN } from '../app/notOpen.ts';
import { useClassFor } from '../app/useClassFor.ts';
import { openClass } from '../data-api/open.ts';
import { NO_LINK } from '../features/new-assessment/model/draft.ts';
import { useNewAssessment } from '../features/new-assessment/web/useNewAssessment.tsx';
import { _classUnavailable } from '../shared/class-state.ts';
import { _onCourseCreated } from '../shared/data-created.ts';
import { _clearLoadError } from '../shared/data-class-loading.ts';

vi.mock('../ui/useQuestion.tsx', () => ({ useQuestion: () => ({ box: null, ask: () => Promise.resolve(true) }) }));

const [OPEN, NAMED] = [1, 2].map(n => `c0000000-0000-4000-8000-00000000000${n}`);
const before = { getSupabase, _useSupabase, noteClassOpenedSoon };
let root;
let shown;
/** What a hook answers now, on a page that asks it. */
const mount = hook => {
  const Page = () => {
    shown = hook();
    return null;
  };
  root = createRoot(document.createElement('div'));
  root.render(createElement(Page));
};
const have = (named, courses = { [OPEN]: { id: OPEN, name: 'Science 8' } }) => {
  saveCourses({ ...courses, [named.id]: { name: 'History 12', ...named } });
  setActiveCourse(OPEN);
};

beforeEach(() => {
  noteClassOpenedSoon = () => {};
  shown = undefined;
  vi.stubGlobal('document', parseHTML('<!DOCTYPE html><html><body></body></html>').document);
});
afterEach(() => {
  root.unmount();
  vi.unstubAllGlobals();
  Object.assign(window, before);
  __FV_CLASS_BUNDLE = false;
  for (const id of [OPEN, NAMED]) {
    _clearLoadError(id);
    for (const kept of [_cache.students, _cache.assessments, _classFresh, _classLoads, _classUnavailable])
      delete kept[id];
  }
  saveCourses({});
  localStorage.clear();
});

it('opens the class the link names', async () => {
  have({ id: NAMED });
  mount(() => useClassFor(NAMED));
  await vi.waitFor(() => expect(shown).toEqual({ classId: NAMED }));
});

it('says a class the link names is archived, and never opens another in its place', async () => {
  have({ id: NAMED, archived: true });
  mount(() => useClassFor(NAMED));
  await vi.waitFor(() => expect(shown).toBeDefined());
  await vi.waitFor(() => expect(shown).not.toBe('opening'));
  expect(shown).toBe('archived');
  expect(getActiveCourse()).toBe(OPEN);
});

it('says so when every class is archived, whichever the link names', async () => {
  saveCourses({ [OPEN]: { id: OPEN, name: 'Science 8', archived: true } });
  mount(() => useClassFor(undefined));
  await vi.waitFor(() => expect(shown).toBe('archived'));
  root.unmount();
  shown = undefined;
  mount(() => useClassFor(OPEN));
  await vi.waitFor(() => expect(shown).toBe('archived'));
});

it('says a class can’t be opened only when trying again wouldn’t open it', () => {
  const cant = Object.keys(NOT_OPEN).filter(why => NOT_OPEN[why].title === 'This Class Can’t Be Opened');
  expect(cant).toEqual(['not theirs', 'archived']);
});

it('opens the class the address comes to name, and the one it goes back to', async () => {
  have({ id: NAMED });
  let go;
  mount(() => {
    const [address, setAddress] = useState(OPEN);
    go = setAddress;
    return useClassFor(address);
  });
  await vi.waitFor(() => expect(shown).toEqual({ classId: OPEN }));
  for (const next of [NAMED, OPEN]) {
    go(next);
    await vi.waitFor(() => expect(shown).toEqual({ classId: next }));
    expect(getActiveCourse()).toBe(next);
  }
});

it('opens a class made here a moment ago, though the server names it on the way', async () => {
  have({ id: 'cabc123', __pendingLocalId: 'cabc123' });
  mount(() => {
    const answer = useClassFor('cabc123');
    useEffect(() => {
      expect(answer).toBe('opening');
      have({ id: NAMED, __pendingLocalId: 'cabc123' });
      setActiveCourse(NAMED);
    }, []);
    return answer;
  });
  await vi.waitFor(() => expect(shown).toEqual({ classId: NAMED }));
});

it('opens a class made here from a link with its first id, long after the server named it', async () => {
  have({ id: NAMED, __pendingLocalId: 'cabc123' });
  mount(() => useClassFor('cabc123'));
  await vi.waitFor(() => expect(shown).toEqual({ classId: NAMED }));
});

it('makes the work in a class the server names while its form is filled in', async () => {
  have({ id: 'cabc123', __pendingLocalId: 'cabc123' });
  mount(() => useNewAssessment({ classId: 'cabc123', link: NO_LINK, edit: null }));
  await vi.waitFor(() => expect(shown).toBeDefined());
  shown.change({ title: 'Quiz', scoring: 'points', points: '10' });
  await vi.waitFor(() => expect(shown.draft.title).toBe('Quiz'));
  _onCourseCreated({ kind: 'course', localId: 'cabc123', cid: 'cabc123', entryId: 'e1' }, NAMED);
  await vi.waitFor(() => expect(shown.classId).toBe(NAMED));
  expect(shown.draft.title).toBe('Quiz');
  expect(await shown.save('create')).toMatchObject({ saved: { stop: null } });
  expect(getAssessments(NAMED)).toEqual([expect.objectContaining({ title: 'Quiz' })]);
});

it('takes a second press right after the stop for a deleted rubric as the same one', async () => {
  const [A, B] = [1, 2].map(n => `d0000000-0000-4000-8000-00000000000${n}`);
  have({ id: NAMED });
  saveRubrics(NAMED, [{ id: A, name: 'Lab', criteria: [] }]);
  mount(() => useNewAssessment({ classId: NAMED, link: NO_LINK, edit: null }));
  await vi.waitFor(() => expect(shown).toBeDefined());
  shown.change({ title: 'Quiz', scoring: 'rubric', rubricId: A });
  await vi.waitFor(() => expect(shown.draft.rubricId).toBe(A));
  saveRubrics(NAMED, [{ id: B, name: 'Other', criteria: [] }]);
  await vi.waitFor(() => expect(shown.draft.rubricId).toBeNull());
  expect(await shown.save('create')).toBeNull();
  await vi.waitFor(() => expect(shown.problemAt('rubric')).toMatch(/taken off here: Lab\.$/));
  expect(await shown.save('create')).toBeNull();
  await new Promise(done => setTimeout(done, 510));
  expect(await shown.save('create')).toMatchObject({ saved: { stop: null } });
  expect(getAssessments(NAMED)).toHaveLength(1);
});

it('opens no form in a class that is no longer theirs', async () => {
  have({ id: NAMED });
  mount(() => useNewAssessment({ classId: NAMED, link: NO_LINK, edit: null }));
  await vi.waitFor(() => expect(shown).toBeDefined());
  saveCourses({});
  await vi.waitFor(() => expect(shown.readiness).toBe('not allowed'));
});

it('makes nothing in a class that has not loaded, whatever is typed', async () => {
  _useSupabase = true;
  __FV_CLASS_BUNDLE = true;
  globalThis.getSupabase = () => ({ rpc: async () => ({ data: null, error: { message: 'no answer' } }) });
  have({ id: NAMED });
  expect(await openClass(NAMED)).toBe(true);
  expect(courseLoadFailed(NAMED)).toBe(true);
  mount(() => useNewAssessment({ classId: NAMED, link: NO_LINK, edit: null }));
  await vi.waitFor(() => expect(shown?.readiness).toBe('failed'));
  shown.change({ title: 'Quiz' });
  await vi.waitFor(() => expect(shown.draft.title).toBe('Quiz'));
  expect(await shown.save('create')).toBeNull();
  expect(getAssessments(NAMED)).toEqual([]);
  expect(shown.draft.title).toBe('Quiz');
  await vi.waitFor(() => expect(shown.problemAt('form')).toMatch(/^This assessment wasn’t created/));
});
