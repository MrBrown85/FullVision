/**
 * Start-up lays this device's preference saves still in the outbox back over
 * bootstrap_teacher's answer (shared/data-teacher-prefs.js), merged as
 * patch_teacher_preferences merges them
 * (migrations/2026112404_teacher_preferences_patch.sql).
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { _configFromTeacher, _notePrefSaves } from '../shared/data-teacher-prefs.js';

let original;
let waiting; // what the stand-in outbox holds of patch_teacher_preferences
let loaded;
let load;

const save = (id, at, patch) => ({ id, created_at: '2026-12-13T10:00:0' + at + '.000Z', payload: { p_patch: patch } });

beforeEach(() => {
  original = window.v2Queue;
  waiting = [];
  loaded = new Promise(resolve => (load = resolve));
  window.v2Queue = {
    queued: name => (name === 'patch_teacher_preferences' ? waiting.slice() : []),
    ready: () => loaded,
  };
});
afterEach(() => {
  window.v2Queue = original;
});

const teacher = prefs => ({ id: 't1', email: 'a@example.test', display_name: 'A', preferences: prefs });

describe('_configFromTeacher', () => {
  it('is the answer as it came when nothing waits', () => {
    const cfg = _configFromTeacher(teacher({ active_course_id: 'c1', view_mode: 'wide', dashboard_prefs: { a: 1 } }));
    expect(cfg).toMatchObject({ activeCourse: 'c1', viewMode: 'wide', dashboardPrefs: { a: 1 }, displayName: 'A' });
  });

  it('lays a waiting view choice over the answer, keeping the answer’s others', () => {
    waiting = [save('s1', 1, { dashboard_prefs: { view: { gb_headerHeight: '160' } } })];
    const cfg = _configFromTeacher(
      teacher({ dashboard_prefs: { view: { roster_sort: 'last', gb_headerHeight: '100' }, helpRule: { on: true } } }),
    );
    expect(cfg.dashboardPrefs).toEqual({
      view: { roster_sort: 'last', gb_headerHeight: '160' },
      helpRule: { on: true },
    });
  });

  it('lays saves oldest first, the noted ones with those still waiting, each once', () => {
    const first = save('s1', 1, { dashboard_prefs: { view: { gb_headerHeight: '120' } }, view_mode: 'compact' });
    const second = save('s2', 2, { dashboard_prefs: { view: { gb_headerHeight: '160' } } });
    waiting = [second];
    const cfg = _configFromTeacher(teacher({}), [first, second]);
    expect(cfg.dashboardPrefs).toEqual({ view: { gb_headerHeight: '160' } });
    expect(cfg.viewMode).toBe('compact');
  });

  it('clears dashboard_prefs on a null save, and sets a key whose value is not an object whole', () => {
    waiting = [save('s1', 1, { dashboard_prefs: null })];
    expect(_configFromTeacher(teacher({ dashboard_prefs: { view: { a: '1' } } })).dashboardPrefs).toBeNull();
    waiting = [save('s1', 1, { dashboard_prefs: { view: null, closedModules: { c1: ['m1'] } } })];
    expect(
      _configFromTeacher(teacher({ dashboard_prefs: { view: { a: '1' }, closedModules: { c2: ['m2'] } } }))
        .dashboardPrefs,
    ).toEqual({ view: null, closedModules: { c2: ['m2'], c1: ['m1'] } });
  });

  it('leaves the open class as the answer has it', () => {
    waiting = [save('s1', 1, { active_course_id: 'c2', card_widget_config: { x: 1 } })];
    const cfg = _configFromTeacher(teacher({ active_course_id: 'c1' }));
    expect(cfg.activeCourse).toBe('c1');
    expect(cfg.cardWidgetConfig).toEqual({ x: 1 });
  });

  it('takes the answer as it came with no outbox', () => {
    window.v2Queue = undefined;
    expect(_configFromTeacher(teacher({ view_mode: 'wide' })).viewMode).toBe('wide');
  });
});

describe('_notePrefSaves', () => {
  it('notes the saves as the outbox loads, and keeps them after they are sent', async () => {
    const noting = _notePrefSaves();
    waiting = [save('s1', 1, { view_mode: 'compact' })];
    expect(noting.saves()).toHaveLength(1);
    load();
    await noting.loaded;
    waiting = [save('s2', 2, { view_mode: 'wide' })]; // s1 sent and answered, s2 made since
    expect(noting.saves().map(s => s.id)).toEqual(['s1', 's2']);
  });

  it('is loaded at once with no outbox', async () => {
    window.v2Queue = undefined;
    const noting = _notePrefSaves();
    await noting.loaded;
    expect(noting.saves()).toEqual([]);
  });
});
