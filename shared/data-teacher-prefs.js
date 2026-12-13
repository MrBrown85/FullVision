// @ts-check
/* data-teacher-prefs.js — the teacher's preferences as start-up takes them from bootstrap_teacher, with this
   device's own saves laid back over the answer.

   A preference save (patch_teacher_preferences: a view choice such as the Gradebook's header height, the roster's
   Sort, the dashboard's choices) waits in the outbox until it is sent. A page opened again before it went, or
   while the sign-in re-check holds the outbox, asks bootstrap_teacher before the save reaches the server, so the
   answer is older than what the teacher chose. Taken as it came, it put the old choice back on screen and left it
   there until the next start-up (Dec 13 2026: the Scores header dragged to 160px came back at 100 after a reload).
   As a class load lays its unsent changes back over the server's row (data-class-bundle.js,
   _unsentCourseChanges), the answer gets this device's saves laid back over it, merged as the server merges them
   (migrations/2026112404_teacher_preferences_patch.sql). */
import { _plainObject } from './data-utilities.js';

const SAVE_RPC = 'patch_teacher_preferences';

/* This teacher's preference saves in the outbox, unsent or on their way, oldest first: copies of
   { id, created_at, payload }. None before the outbox has loaded. */
/** @returns {{ id: string, created_at: string, payload: Record<string, any> }[]} */
function _queuedPrefSaves() {
  const q = typeof window !== 'undefined' ? window.v2Queue : null;
  if (!q || typeof q.queued !== 'function') return [];
  try {
    return q.queued(SAVE_RPC) || [];
  } catch (e) {
    return [];
  }
}

/* Notes the saves waiting as bootstrap_teacher is asked, and returns a function that gives, once the outbox has
   loaded, those with any still waiting then: the saves the answer may not hold. A save noted here may be sent
   and answered before the answer comes, and the server may have read the preferences before it took the save,
   so it is laid over the answer all the same. Before the outbox has loaded (IndexedDB answers late, later still
   on a slow computer) it shows no saves and sends none: they are noted as it loads, before the first is sent. */
export function _notePrefSaves() {
  /** @type {Record<string, true>} */
  const seen = {};
  /** @type {{ id: string, created_at: string, payload: Record<string, any> }[]} */
  const saves = [];
  const note = () =>
    _queuedPrefSaves().forEach(function (save) {
      if (!save || !save.id || seen[save.id]) return;
      seen[save.id] = true;
      saves.push(save);
    });
  const q = typeof window !== 'undefined' ? window.v2Queue : null;
  const loaded = q && typeof q.ready === 'function' ? q.ready().then(note) : Promise.resolve(note());
  return async function () {
    await loaded;
    note();
    return saves.slice();
  };
}

/* The preferences (bootstrap_teacher's `preferences`) with `saves` laid over them in order, each merged as
   patch_teacher_preferences merges it: dashboard_prefs key by key, and one level further where both are
   objects (view, closedModules); every other key set whole. The open class is left as the answer has it:
   start-up decides that (_takeBootstrap's `kept.open`), and a class saved here may be gone from the server. */
/**
 * @param {Record<string, any>} prefs
 * @param {{ payload: Record<string, any> }[]} saves
 * @returns {Record<string, any>}
 */
function _laySaves(prefs, saves) {
  const out = Object.assign({}, prefs);
  saves.forEach(function (save) {
    const patch = save && save.payload && save.payload.p_patch;
    if (!_plainObject(patch)) return;
    Object.keys(patch).forEach(function (key) {
      if (key === 'active_course_id') return;
      const change = patch[key];
      if (key !== 'dashboard_prefs' || !_plainObject(change)) {
        out[key] = change;
        return;
      }
      const held = _plainObject(out.dashboard_prefs) ? out.dashboard_prefs : {};
      const merged = Object.assign({}, held);
      Object.keys(change).forEach(function (k) {
        merged[k] =
          _plainObject(change[k]) && _plainObject(held[k]) ? Object.assign({}, held[k], change[k]) : change[k];
      });
      out.dashboard_prefs = merged;
    });
  });
  return out;
}

/* The teacher's own settings, as bootstrap_teacher(email, display_name)
   answers them: { id, email, display_name, created_at, deleted_at,
   preferences: { active_course_id, view_mode, mobile_view_mode,
   mobile_sort_mode, card_widget_config, dashboard_prefs } }. It makes the
   teacher and teacher_preference rows on a first sign-in and only reads
   them after that. This device's preference saves still in the outbox, and
   `noted` (_notePrefSaves) when start-up noted them as it asked, are laid
   over the answer. Moved from data-landing.js on 2026-12-13. */
/**
 * @param {Record<string, any>} teacher
 * @param {{ id: string, created_at: string, payload: Record<string, any> }[]} [noted]
 */
export function _configFromTeacher(teacher, noted) {
  /** @type {Record<string, true>} */
  const ids = {};
  const saves = (noted || []).slice();
  saves.forEach(save => (ids[save.id] = true));
  _queuedPrefSaves().forEach(save => ids[save.id] || saves.push(save));
  // Oldest first, as the server takes them (a stable sort keeps the order of two made in one millisecond).
  saves.sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')));
  const prefs = _laySaves(teacher.preferences || {}, saves);
  return {
    activeCourse: prefs.active_course_id || null,
    viewMode: prefs.view_mode || null,
    mobileViewMode: prefs.mobile_view_mode || null,
    mobileSortMode: prefs.mobile_sort_mode || null,
    cardWidgetConfig: prefs.card_widget_config || null,
    dashboardPrefs: prefs.dashboard_prefs || null,
    displayName: teacher.display_name || null,
    email: teacher.email || null,
    // deleted_at non-null ⇒ pending soft-delete; Pass C §5 prompts restore.
    accountDeletedAt: teacher.deleted_at || null,
  };
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { _configFromTeacher });
