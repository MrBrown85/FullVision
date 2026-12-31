/**
 * level: the tests that were tests/level-*.test.js, one describe
 * block per former file, named after it. Each block keeps its own setup
 * and hooks. Merged 2026-11-11 to cut the file count (CI time).
 */
import './setup.js';
import './helpers/page-names.js';
import { describe, expect, it } from 'vitest';

describe('level-order', () => {
  /**
   * Rubric Levels (migrations/20261022_course_level_order.sql): a class decides
   * whether the four levels run Extending → Emerging (the default) or Emerging
   * → Extending everywhere it draws them. levelOrder / levelOrderFor in
   * shared/constants.ts are the one source of that order; the setting lives in
   * the class's course config, travels through update_course, and comes back
   * on the bundle's course row.
   */

  const CID = 'e0000000-0000-4000-8000-00000000d00c';

  describe('levelOrder', () => {
    it('is Extending first unless the class chose Emerging first', () => {
      expect(levelOrder(null)).toEqual([4, 3, 2, 1]);
      expect(levelOrder({})).toEqual([4, 3, 2, 1]);
      expect(levelOrder({ levelOrder: 'desc' })).toEqual([4, 3, 2, 1]);
      expect(levelOrder({ levelOrder: 'asc' })).toEqual([1, 2, 3, 4]);
      expect(levelOrder({ level_order: 'asc' })).toEqual([1, 2, 3, 4]);
      expect(levelOrder({ levelOrder: 'sideways' })).toEqual([4, 3, 2, 1]);
    });
  });

  /* One class on a fake server: update_course merges its patch into the
   course row and bumps the version, as the course trigger does. */
  function fakeServer() {
    var server = { version: 1, course: { level_order: 'desc' }, patches: [] };
    server.client = function () {
      return {
        rpc(name, payload) {
          payload = payload || {};
          if (name === 'update_course') {
            server.patches.push(payload.p_patch);
            Object.keys(payload.p_patch).forEach(function (k) {
              server.course[k] = payload.p_patch[k];
            });
            server.version += 1;
            return Promise.resolve({ data: null, error: null });
          }
          if (name !== 'get_class_bundle') return Promise.resolve({ data: null, error: null });
          if (payload.p_if_version === server.version) {
            return Promise.resolve({ data: { not_modified: true, version: server.version }, error: null });
          }
          return Promise.resolve({ data: bundle(server), error: null });
        },
      };
    };
    return server;
  }

  function bundle(server) {
    return {
      bundle_schema: 3,
      version: server.version,
      gradebook: {
        course: Object.assign({ id: CID }, server.course),
        students: [],
        assessments: [],
        categories: [],
        modules: [],
        tag_index: [],
        criterion_index: [],
        score_rows: [],
        tag_rows: [],
        criterion_rows: [],
      },
      learning_map: { competency_groups: [], subjects: [] },
      rubrics: { rubrics: [], criteria: [], criterion_tags: [] },
      observations: { observations: [], total: 0 },
      profiles: [],
      term_ratings: [],
      report_config: null,
      custom_tags: [],
      course_config: { grading_scale: null, category_weights: null },
    };
  }

  /* A different device: nothing in memory or localStorage from this one. */
  function switchDevice() {
    localStorage.clear();
    Object.keys(_DATA_KEYS).forEach(function (field) {
      delete _cache[field][CID];
    });
    delete _classVersion[CID];
    delete _classFresh[CID];
    _serverState = {};
    _localWrites = {};
    _refreshState = {};
    _dirtyMarked = {};
    saveCourses({ [CID]: { id: CID, name: 'Science 8', gradingSystem: 'proficiency', calcMethod: 'mostRecent' } });
  }

  async function settle() {
    for (var i = 0; i < 5; i++) await Promise.resolve();
  }
});
