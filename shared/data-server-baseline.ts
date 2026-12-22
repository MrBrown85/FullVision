// @ts-check
/* data-server-baseline.ts — What the server last sent for each field, so a save sends only what changed.
   Moved from shared/data.ts with scripts/split/cut-module.mjs, as text, unchanged (docs/plans/data-split-map.md). */

/* ── Server-state baseline (docs/write-path-plan.md, Phase 2) ──────────────
   What the server is believed to hold for a course field, in client shape.
   Saves diff the current cache against this, not against the localStorage
   copy taken when save() was called. That copy goes stale as soon as an
   earlier save re-keys a local id, and the next save then re-creates the row.

   Set when a field is loaded from the server, and advanced to the cache's
   value each time a save's diff is dispatched — the outbox keeps retrying
   until the server has it. If the server rejects the write instead, or the
   outbox has no room for it, the row goes back (see _baselineUndo below).
   Re-keys patch it alongside the cache. Before the first load (or while
   degraded, loading from localStorage) there is no baseline and saves fall
   back to the call-time localStorage copy. */
export var _SERVER_STATE_FIELDS: Record<string, boolean> = {
  students: true,
  assessments: true,
  categories: true,
  modules: true,
  learningMaps: true,
  notes: true,
  customTags: true,
  observationTemplates: true,
  scores: true,
  statuses: true,
  rubrics: true,
  // The class's settings: saveCourseConfig sends only what differs from it.
  courseConfigs: true,
};
// What the server last held of each class's data, by field then class (the cache's own shapes). A field has an
// entry once its first class is remembered: _hasServerState asks.
export type ServerBaselineField = Exclude<keyof DataCache, 'courses' | 'config' | 'v2Gradebook'>;
export type ServerState = { [F in ServerBaselineField]: DataCache[F] };
// The same, reached by a field name held in a variable.
export type ServerStateByName = Record<string, Record<string, unknown>>;
export var _serverState = {} as Partial<ServerState>; // field → cid → value

export function _cloneValue<T>(value: T): T {
  if (value === undefined) return undefined as T;
  try {
    return structuredClone(value);
  } catch (e) {
    return JSON.parse(JSON.stringify(value));
  }
}

export function _rememberServerState(field: string, cid: string, value: unknown) {
  if (!cid) return;
  if (!(_serverState as ServerStateByName)[field]) (_serverState as ServerStateByName)[field] = {};
  (_serverState as ServerStateByName)[field][cid] = _cloneValue(value);
}

export function _hasServerState(field: string, cid: string) {
  return !!(
    (_serverState as ServerStateByName)[field] && (_serverState as ServerStateByName)[field][cid] !== undefined
  );
}

export function _serverStateOr<F extends ServerBaselineField, T>(
  field: F,
  cid: string,
  fallback: T,
): DataCache[F][string] | T;
export function _serverStateOr<T>(field: string, cid: string, fallback: T): unknown;
export function _serverStateOr(field: string, cid: string, fallback: unknown): unknown {
  return _hasServerState(field, cid) ? (_serverState as ServerStateByName)[field][cid] : fallback;
}

/* Drop every baseline for a course whose local data is being wiped, so the
   next save starts from the fallback (empty) copy. */
export function _forgetServerState(cid: string) {
  Object.keys(_serverState).forEach(function (field) {
    delete (_serverState as ServerStateByName)[field][cid];
  });
  delete _keptText['gb-scores-' + cid];
  delete _keptText['gb-statuses-' + cid];
}

/* This tab's own copy of a class's scores and of its statuses: the text of
   this tab's memory of each when it last read it from storage or wrote it
   there (docs/plans/one-mark-save-design.md, step 4). With no baseline, a
   whole-list save works out what this tab changed against it, not against
   the saved copy as another tab may have left it; the group check starts
   from it too. The save guard still reads the saved copy. Forgotten with
   the baseline. In memory only. */
export var _keptText: Record<string, string> = {}; // 'gb-scores-<cid>' or 'gb-statuses-<cid>' → text
/* 'gb-scores-<cid>' → true while this tab's memory of a class's scores may
   hold a change its kept text does not: a whole-list save has started, a
   group copy has changed memory before its save, a write to storage
   failed, or old rubric keys were moved. It goes when a text is next kept.
   While it is set the Draft and Returned rule compares the whole class with
   the saved copy (_gradeBefore). In memory only. */
export var _scoresApart: Record<string, boolean> = {};

export function _keepText(key: string, text: string | null) {
  if (key.indexOf('gb-scores-') !== 0 && key.indexOf('gb-statuses-') !== 0) return;
  if (typeof text === 'string') {
    _keptText[key] = text;
    delete _scoresApart[key];
  } else delete _keptText[key];
}

// The kept text read back, or `fallback` when nothing was kept or it can't
// be read: then a save starts from the saved copy, as before.
export function _keptValue<T>(text: string, fallback: T): T {
  if (typeof text !== 'string') return fallback;
  try {
    var value = JSON.parse(text);
    return value && typeof value === 'object' ? (value as T) : fallback;
  } catch (e) {
    return fallback;
  }
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _SERVER_STATE_FIELDS,
  _cloneValue,
  _rememberServerState,
  _hasServerState,
  _serverStateOr,
  _forgetServerState,
  _keepText,
  _keptValue,
});

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  _serverState: { get: () => _serverState, set: value => (_serverState = value), configurable: true },
  _keptText: { get: () => _keptText, set: value => (_keptText = value), configurable: true },
  _scoresApart: { get: () => _scoresApart, set: value => (_scoresApart = value), configurable: true },
});
