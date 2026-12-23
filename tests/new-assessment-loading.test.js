/**
 * The class New Assessment is opened on (app/useClassFor.ts, features/new-assessment/web/useNewAssessment.tsx): the one
 * the link names or none, and nothing is made in one that has not loaded.
 */
import './setup.js';
import { parseHTML } from 'linkedom';
import { createElement, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useClassFor } from '../app/useClassFor.ts';
import { openClass } from '../data-api/open.ts';
import { useNewAssessment } from '../features/new-assessment/web/useNewAssessment.tsx';
import { _classUnavailable } from '../shared/class-state.ts';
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

it('opens no form in a class that is no longer theirs', async () => {
  have({ id: NAMED });
  mount(() => useNewAssessment(NAMED, []));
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
  mount(() => useNewAssessment(NAMED, []));
  await vi.waitFor(() => expect(shown?.readiness).toBe('failed'));
  shown.change({ title: 'Quiz' });
  await vi.waitFor(() => expect(shown.draft.title).toBe('Quiz'));
  expect(shown.create()).toBe(false);
  expect(getAssessments(NAMED)).toEqual([]);
  await vi.waitFor(() => expect(shown.problemAt('form')).toMatch(/^This class didn’t load/));
});
