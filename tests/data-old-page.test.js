/** Tests of the old computer app (teacher/), from tests/data.test.js. They go with it. */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('data-rubric-checks', () => {
  const CID = 'c0000000-0000-4000-8000-000000000001';
  const R1 = 'c0000000-0000-4000-8000-000000000071';
  const C1 = 'c0000000-0000-4000-8000-000000000072';
  const K1 = 'c0000000-0000-4000-8000-000000000081';
  const K2 = 'c0000000-0000-4000-8000-000000000082';

  describe('Duplicate in the Rubric Bank carries the checks', () => {
    afterEach(() => {
      delete _cache.rubrics[CID];
    });

    it('copies style and checkboxes with new ids', () => {
      localStorage.clear();
      _cache.rubrics[CID] = [
        {
          id: R1,
          name: 'Lab Skills',
          style: 'advanced',
          criteria: [
            { id: C1, name: 'Safety', tagIds: [], levels: {}, checks: [{ id: K1, level: 3, label: 'Goggles on' }] },
          ],
        },
      ];
      var copy = RubricBank.duplicate(CID, R1);
      expect(copy.style).toBe('advanced');
      expect(copy.criteria[0].checks.map(k => k.label)).toEqual(['Goggles on']);
      expect(copy.criteria[0].checks[0].id).not.toBe(K1);
      // The source keeps its own ids.
      expect(getRubricById(CID, R1).criteria[0].checks[0].id).toBe(K1);
    });
  });

  describe('copies carry the checks', () => {
    it('gives a copied rubric new check ids and keeps the labels, levels and style', () => {
      var src = {
        id: R1,
        name: 'Lab Skills',
        style: 'advanced',
        criteria: [
          {
            id: C1,
            name: 'Safety',
            tagIds: [],
            levels: {},
            checks: [
              { id: K1, level: 3, label: 'Goggles on', displayOrder: 0 },
              { id: K2, level: 3, label: 'Cleans the station', displayOrder: 1 },
            ],
          },
        ],
      };
      var clone = RubricLibrary.cloneRubric(CID, 'c-other', src);
      expect(clone.style).toBe('advanced');
      var checks = clone.criteria[0].checks;
      expect(checks.map(k => k.label)).toEqual(['Goggles on', 'Cleans the station']);
      expect(checks.map(k => k.level)).toEqual([3, 3]);
      expect(checks.map(k => k.id)).not.toContain(K1);
      expect(checks.map(k => k.id)).not.toContain(K2);
      expect(new Set(checks.map(k => k.id)).size).toBe(2);
    });

    it('carries a checkbox edit onto a linked copy that still matched, with new ids', () => {
      var before = {
        id: R1,
        name: 'Lab Skills',
        style: 'advanced',
        criteria: [
          { id: C1, name: 'Safety', tagIds: [], levels: {}, checks: [{ id: K1, level: 3, label: 'Goggles on' }] },
        ],
      };
      var after = structuredClone(before);
      after.criteria[0].checks.push({ id: 'ck-new', level: 3, label: 'Cleans the station' });
      var copy = {
        id: 'r-copy',
        name: 'Lab Skills',
        style: 'advanced',
        criteria: [
          {
            id: 'c-copy',
            name: 'Safety',
            tagIds: [],
            levels: {},
            checks: [{ id: 'k-copy', level: 3, label: 'Goggles on' }],
          },
        ],
      };
      var plan = RubricLibrary.planLinkedEdit(CID, before, after, 'c-other', copy);
      expect(plan.changed).toBe(true);
      expect(plan.lines).toContain('Checkboxes of “Safety” updated');
      var next = plan.next.criteria[0].checks;
      expect(next.map(k => k.label)).toEqual(['Goggles on', 'Cleans the station']);
      expect(next.map(k => k.id)).not.toContain(K1);
      expect(next.map(k => k.id)).not.toContain('ck-new');
    });

    it('leaves a copy’s own checkbox wording alone and follows a style change', () => {
      var before = {
        id: R1,
        name: 'Lab Skills',
        style: 'standard',
        criteria: [
          { id: C1, name: 'Safety', tagIds: [], levels: {}, checks: [{ id: K1, level: 3, label: 'Goggles on' }] },
        ],
      };
      var after = structuredClone(before);
      after.style = 'advanced';
      after.criteria[0].checks[0].label = 'Goggles on all lab';
      var copy = {
        id: 'r-copy',
        name: 'Lab Skills',
        criteria: [
          {
            id: 'c-copy',
            name: 'Safety',
            tagIds: [],
            levels: {},
            checks: [{ id: 'k-copy', level: 3, label: 'Own wording' }],
          },
        ],
      };
      var plan = RubricLibrary.planLinkedEdit(CID, before, after, 'c-other', copy);
      expect(plan.next.style).toBe('advanced');
      expect(plan.lines).toContain('Style → Advanced');
      expect(plan.skipped).toContain('the checkboxes of “Safety”');
      expect(plan.next.criteria[0].checks[0].label).toBe('Own wording');
    });
  });
});

describe('data-session-expired-guard', () => {
  describe('session-expired long-form guard', () => {
    var originalGetSupabase;
    var originalRefreshSupabaseSession;
    var originalShowSessionExpiredToast;
    var originalQueueSessionExpiredRetry;

    beforeEach(() => {
      originalGetSupabase = globalThis.getSupabase;
      originalRefreshSupabaseSession = globalThis.refreshSupabaseSession;
      originalShowSessionExpiredToast = globalThis.showSessionExpiredToast;
      originalQueueSessionExpiredRetry = window.UI.queueSessionExpiredRetry;
      globalThis.showSessionExpiredToast = vi.fn();
    });

    afterEach(() => {
      globalThis.getSupabase = originalGetSupabase;
      globalThis.refreshSupabaseSession = originalRefreshSupabaseSession;
      globalThis.showSessionExpiredToast = originalShowSessionExpiredToast;
      window.UI.queueSessionExpiredRetry = originalQueueSessionExpiredRetry;
      if (typeof clearLongFormAuthContext === 'function') clearLongFormAuthContext();
      vi.restoreAllMocks();
    });

    it('silently refreshes and retries long-form saves before prompting again', async () => {
      var calls = 0;
      globalThis.getSupabase = function () {
        return {
          rpc() {
            calls++;
            if (calls === 1) return Promise.resolve({ data: null, error: { status: 401, message: 'JWT expired' } });
            return Promise.resolve({ data: { ok: true }, error: null });
          },
        };
      };
      globalThis.refreshSupabaseSession = vi.fn(async function () {
        return { session: { access_token: 'fresh-token' } };
      });
      window.UI.queueSessionExpiredRetry = vi.fn();
      setLongFormAuthContext({
        kind: 'term-rating',
        getDraftText() {
          return 'Draft';
        },
      });

      var res = await window.v2.saveTermRating('11111111-1111-1111-1111-111111111111', 1, {
        narrativeHtml: '<p>Draft</p>',
      });

      expect(globalThis.refreshSupabaseSession).toHaveBeenCalledTimes(1);
      expect(window.UI.queueSessionExpiredRetry).not.toHaveBeenCalled();
      expect(calls).toBe(2);
      expect(res.error).toBeNull();
    });

    it('queues the retry behind the long-form modal when refresh fails', async () => {
      globalThis.getSupabase = function () {
        return {
          rpc() {
            return Promise.resolve({ data: null, error: { status: 401, message: 'refresh token expired' } });
          },
        };
      };
      globalThis.refreshSupabaseSession = vi.fn(async function () {
        throw new Error('refresh failed');
      });
      window.UI.queueSessionExpiredRetry = vi.fn();
      setLongFormAuthContext({
        kind: 'term-rating',
        getDraftText() {
          return 'Half written narrative';
        },
      });

      var res = await window.v2.saveTermRating('11111111-1111-1111-1111-111111111111', 1, {
        narrativeHtml: '<p>Draft</p>',
      });

      expect(window.UI.queueSessionExpiredRetry).toHaveBeenCalledTimes(1);
      expect(window.UI.queueSessionExpiredRetry.mock.calls[0][0].key).toContain('save_term_rating');
      expect(res.error && res.error.handledSessionExpired).toBe(true);
    });

    it('uses the same long-form retry path when the draft session was already marked expired', async () => {
      var calls = 0;
      globalThis.getSupabase = function () {
        return {
          rpc() {
            calls++;
            return Promise.resolve({ data: { ok: true }, error: null });
          },
        };
      };
      globalThis.refreshSupabaseSession = vi.fn();
      window.UI.queueSessionExpiredRetry = vi.fn();
      setLongFormAuthContext({
        kind: 'observation-capture',
        getDraftText() {
          return 'Observation draft';
        },
      });
      markLongFormSessionExpired();

      var res = await window.createObservationRich({
        courseId: '11111111-1111-1111-1111-111111111111',
        body: 'Observation draft',
        enrollmentIds: ['22222222-2222-2222-2222-222222222222'],
      });

      expect(calls).toBe(0);
      expect(window.UI.queueSessionExpiredRetry).toHaveBeenCalledTimes(1);
      expect(res.error && res.error.handledSessionExpired).toBe(true);
    });
  });
});
