// @ts-check
/* data-landing.js — Landing: the first load, the saved class list, and degraded mode. Moved from shared/data.js
   on 2026-12-04 with scripts/split/cut.mjs, as text, unchanged. A plain script: it
   loads right before data.js on every page that loads that. */
import { bumpGradeData } from './calc.ts';
import { ClassCopies } from './class-copies.ts';
import { enableClassCopies } from './class-state.ts';
import { DeadLeftovers } from './dead-leftovers.ts';
import { _configFromTeacher, _notePrefSaves } from './data-teacher-prefs.ts';

/* Run one bootstrap_teacher + list_teacher_courses cycle.
   Throws on any error so the caller can decide whether to retry or degrade.
   Returns the data the cache hydration step needs. */
export async function _attemptInitialBootstrap(sb: FvSupabase) {
  /** @type {{ data: { session: { user?: { id?: string, email?: string, user_metadata?: { display_name?: string } } } | null } }} */
  const {
    data: { session },
  } = (await sb.auth.getSession()) as {
    data: { session: { user?: { id?: string; email?: string; user_metadata?: { display_name?: string } } } | null };
  };
  const email = (session && session.user && session.user.email) || '';
  const displayName =
    (session && session.user && session.user.user_metadata && session.user.user_metadata.display_name) || null;

  // Side by side: neither needs the other's answer. list_teacher_courses
  // only reads the caller's classes, so a teacher whose rows
  // bootstrap_teacher is still making gets an empty list either way.
  const [bootRes, coursesRes] = await Promise.all([
    sb.rpc('bootstrap_teacher', { p_email: email, p_display_name: displayName }),
    sb.rpc('list_teacher_courses'),
  ]);
  if (bootRes.error) throw bootRes.error;
  if (coursesRes.error) throw coursesRes.error;

  return {
    teacher: (bootRes.data || {}) as import('../types/strict/L3-25').BootstrapData['teacher'],
    courseRows: coursesRes.data || [],
  };
}

/* _attemptInitialBootstrap, tried again after 1s, 2s and 4s. Offline it isn't:
   the saved class opens at once, and coming back online asks again
   (_revalidateActiveClass). On final failure, throws the last error. */
export async function _bootstrapWithRetry(sb: FvSupabase) {
  var lastErr = null;
  for (var i = 0; i <= _BOOTSTRAP_RETRY_DELAYS_MS.length; i++) {
    try {
      if (navigator.onLine !== false) return await _attemptInitialBootstrap(sb);
      // A sign-in that has run out is asked for again for half a minute, though nothing can answer.
      const got = await _withTimeout(_attemptInitialBootstrap(sb), 1000, 'bootstrap');
      if (!got.error) return got;
      throw got.error;
    } catch (e) {
      lastErr = e;
      if (navigator.onLine === false) break;
      if (i < _BOOTSTRAP_RETRY_DELAYS_MS.length) {
        await new Promise(r => setTimeout(r, _BOOTSTRAP_RETRY_DELAYS_MS[i]));
      }
    }
  }
  throw lastErr || new Error('bootstrap failed');
}

export function _enterDegradedMode(reason: unknown) {
  _useSupabase = false;
  _supabaseDegraded = true;
  _degradedReason = reason;
  _syncStatus = 'degraded';
  // Shown only on the sync dot (CLAUDE.md rule 5); the probe keeps retrying.
  _updateSyncIndicator();
  _scheduleRecoveryProbe();
}

export function _scheduleRecoveryProbe() {
  if (!_supabaseDegraded) return;
  if (_recoveryProbeTimer) return;
  _recoveryProbeTimer = setTimeout(function () {
    _recoveryProbeTimer = null;
    _attemptRecoveryProbe();
  }, _RECOVERY_PROBE_INTERVAL_MS);
}

export async function _attemptRecoveryProbe(ask = _attemptInitialBootstrap) {
  if (!_supabaseDegraded || _recoveryProbeInFlight) return;
  _recoveryProbeInFlight = true;
  try {
    const sb = typeof getSupabase === 'function' ? getSupabase() : null;
    if (!sb) {
      _scheduleRecoveryProbe();
      return;
    }
    const data = await ask(sb);
    _exitDegradedMode(data);
    document.dispatchEvent(new Event('fv:reconnected')); // the open class came from its saved copy: check it
  } catch (e) {
    console.warn('Supabase recovery probe failed; will retry:', e);
    _scheduleRecoveryProbe();
  } finally {
    _recoveryProbeInFlight = false;
  }
}

/* Asked now, not at the next timed probe: a click on the paused sync dot, or the connection back. With
   start-up's four tries, as a laptop just opened says it is online before anything answers. */
export function retrySupabaseRecovery() {
  if (!_supabaseDegraded) return Promise.resolve();
  if (_recoveryProbeTimer) {
    clearTimeout(_recoveryProbeTimer);
    _recoveryProbeTimer = null;
  }
  return _attemptRecoveryProbe(_bootstrapWithRetry);
}

export function _exitDegradedMode(bootstrapData: import('../types/strict/L3-25').BootstrapData | null | undefined) {
  _supabaseDegraded = false;
  _degradedReason = null;
  _useSupabase = true;
  _syncStatus = 'idle';
  if (_recoveryProbeTimer) {
    clearTimeout(_recoveryProbeTimer);
    _recoveryProbeTimer = null;
  }
  // Refresh global cache from the recovery bootstrap so subsequent diffs
  // compare against canonical state, not the pre-degraded snapshot.
  if (bootstrapData) {
    var teacher = bootstrapData.teacher || {};
    _teacherId = teacher.id || _teacherId;
    var prevCourses = _coursesBeforeBoot();
    _cache.courses = _canonicalCoursesToBlob(bootstrapData.courseRows || [], prevCourses);
    _sendUpCurriculumTags(bootstrapData.courseRows, prevCourses);
    _cache.config = _configFromTeacher(teacher);
    COURSES = _cache.courses;
    _saveCopy('courses', null, JSON.stringify(_cache.courses));
    _safeLSSet('gb-config', JSON.stringify(_cache.config));
    _releaseDiscardsByClassList(bootstrapData.courseRows);
  }
  var outbox = _outbox();
  if (outbox) outbox.flush();
  _updateSyncIndicator();
}

/* ══════════════════════════════════════════════════════════════════
   Initialization — call once per page load (or on course switch)
   ══════════════════════════════════════════════════════════════════ */

/* One-time LocalStorage migration: convert assignment-status values from the
 * legacy long form ('notSubmitted' / 'excused' / 'late' — what desktop used
 * to write before 2026-04-23) to the short form ('NS' / 'EXC' / 'LATE' — the
 * server's CHECK constraint and the only form `shared/calc.js` now
 * recognizes).
 *
 * Background: the desktop client silently failed every `set_score_status`
 * RPC call because the server rejects long-form strings; statuses only
 * persisted to LocalStorage. The mobile client wrote the correct short
 * form to both LS and server, but `calc.js` only recognized the long form
 * — so mobile-set flags were visually present but mathematically a no-op.
 * Standardizing everything on the short form fixes both directions; this
 * migration rewrites teachers' historical LS data so their existing
 * statuses start counting correctly.
 *
 * Idempotent: only touches values that need rewriting, safe to run every
 * boot. It no longer keeps a backup (gb-mig-bak-statuses-<cid>): nothing
 * read one, and those an older build left, here and before other changes
 * of shape, are removed (shared/dead-leftovers.js). */
export function _migrateAssignmentStatusFormat() {
  DeadLeftovers.backups();
  var MAP: Record<string, string> = { notSubmitted: 'NS', excused: 'EXC', late: 'LATE' };
  ClassCopies.classes('statuses').forEach(function (cid) {
    var raw = ClassCopies.get('statuses', cid);
    if (!raw) return;
    var obj;
    try {
      obj = JSON.parse(raw);
    } catch (e) {
      return;
    }
    if (!obj || typeof obj !== 'object') return;
    var changed = false;
    for (var k in obj) {
      if (Object.prototype.hasOwnProperty.call(obj, k) && MAP[obj[k]]) {
        obj[k] = MAP[obj[k]];
        changed = true;
      }
    }
    if (changed) {
      try {
        ClassCopies.set('statuses', cid, JSON.stringify(obj));
      } catch (e) {
        console.warn('[status-migration] write failed for', ClassCopies.key('statuses', cid), e);
      }
    }
  });
}

/** Load global data (courses + config). Call before initData(). */
/* Saved class data belongs to one teacher. If someone else signed in on
   this browser last (a shared computer whose previous user's session
   expired without signing out), their saved classes are removed before
   anything reads them. The outbox (fv-*) is left alone: its entries carry
   their own owner and are filtered by v2Queue. */
export function _scopeLocalDataToTeacher(uid: string | null | undefined) {
  if (!uid) return;
  var owner: string | null = null;
  try {
    owner = localStorage.getItem('gb-owner');
  } catch (e) {
    return;
  }
  if (owner && owner !== uid) {
    ClassCopies.clear();
    _removeLocalKeys(function (key: string) {
      return key.startsWith('gb-') || key.startsWith('gb_');
    });
    Object.keys(_DATA_KEYS).forEach(function (field) {
      (_cache as CacheByField)[field] = {};
    });
    bumpGradeData();
  }
  _safeLSSet('gb-owner', uid);
}

/* Remove saved data for classes the server no longer lists, e.g. a class
   deleted on another device. */
export function _purgeUnlistedCourseData(courses: Record<string, unknown> | null | undefined) {
  var listed = courses || {};
  ClassCopies.removeClasses((cid: string) => _isUuid(cid) && !listed[cid]);
  _removeLocalKeys(function (key: string) {
    var m = key.match(/^gb-.+-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i);
    return !!m && !listed[m[1]];
  });
}

/* The server's class list has just been read (`rows`). A save discarded
   for a class keeps the sync dot red until that class has been read again
   (_discardWrite). Two classes never are: one gone from the server (deleted
   on another device, or no longer this teacher's), and an archived one,
   which is not preloaded. For those the list itself is the server's word:
   a class gone from it ends the red dot now; an archived class's ends at
   the next app open, so it lasts through the sitting the save was
   discarded in. A live class waits to be read, as before. */
export function _releaseDiscardsByClassList(rows: import('../types/strict/L3-25').BootstrapData['courseRows'] | null) {
  var q = typeof window !== 'undefined' ? window.v2Queue : null;
  if (!q || typeof q.deadLetter !== 'function' || typeof q.releaseDiscarded !== 'function') return;
  // Its failed list is read once the outbox has loaded (IndexedDB answers late).
  if (q.whenLoaded && q.stats().loaded === false) return void q.whenLoaded(() => _releaseDiscardsByClassList(rows));
  try {
    var listed: Record<string, { id?: string; is_archived?: boolean }> = {};
    (rows || []).forEach(function (r: { id?: string; is_archived?: boolean }) {
      if (r && r.id) listed[r.id] = r;
    });
    var seen: Record<string, boolean> = {};
    var released = 0;
    q.deadLetter().forEach(function (e) {
      var cid = e && e.until_reload;
      if (!cid || seen[cid]) return;
      seen[cid] = true;
      if (!listed[cid]) released += (q as Window['v2Queue']).releaseDiscarded(cid);
      else if (listed[cid].is_archived)
        released += (q as Window['v2Queue']).releaseDiscarded(cid, { earlierPage: true });
    });
    if (released) _updateSyncIndicator();
  } catch (e) {
    /* the dot stays red; the next list read tries again */
  }
}

export function _removeLocalKeys(test: (key: string) => boolean) {
  try {
    var keys: string[] = [];
    for (var i = 0; i < localStorage.length; i++) {
      var key = localStorage.key(i);
      if (key && test(key)) keys.push(key);
    }
    keys.forEach(function (key) {
      localStorage.removeItem(key);
    });
  } catch (e) {
    console.warn('Could not clear saved class data:', e);
  }
}

// _configFromTeacher, the teacher's settings from bootstrap_teacher's answer, is in shared/data-teacher-prefs.js.

/* Take the server's class list (list_teacher_courses) and the teacher's
   settings, and save both on this device so an offline reload, a transient
   Supabase failure or the next start-up opens from them. `kept`, after a
   start-up that drew the saved list first: the class on screen, which stays
   the open one while the server still lists it, and this device's settings
   when one was changed since the draw (its save is newer than the answer),
   and the preference saves start-up noted as it asked (_notePrefSaves). */
export function _takeBootstrap(
  data: import('../types/strict/L3-25').BootstrapData,
  kept?: {
    open?: string;
    config?: Record<string, unknown> | null;
    saves?: { id: string; created_at: string; payload: Record<string, unknown> }[];
  },
) {
  const teacher = data.teacher || {};
  _teacherId = teacher.id || _teacherId;
  const prevCourses = _coursesBeforeBoot();
  saveCourses(_canonicalCoursesToBlob(data.courseRows || [], prevCourses));
  _sendUpCurriculumTags(data.courseRows, prevCourses);
  _cache.config = (kept && kept.config) || _configFromTeacher(teacher, kept && kept.saves);
  var open = kept && kept.open;
  if (open && getActiveCourse() !== open && COURSES[open] && !isCourseArchived(open))
    (_cache.config as Record<string, unknown>).activeCourse = open; // set just above
  _safeLSSet('gb-config', JSON.stringify(_cache.config));
  _purgeUnlistedCourseData(_cache.courses);
  _purgeStaleSavedCopies();
  _releaseDiscardsByClassList(data.courseRows);
  _syncStatus = 'idle';
  _updateSyncIndicator();
}

/* ── Start-up draws the saved class list first ────────────────
   Colin's ruling of 2026-11-13 (docs/DECISIONS.md, "Start-up draws the saved
   class list first"). The desktop asks its
   sign-in re-check (requireAuth: getUser) and hands the promise to
   initAllCourses. With this teacher's class list saved on this device, the
   server's list is asked for beside the re-check and the saved list and
   class are drawn at once. Until the re-check has answered (_signInWait):
     - the page is locked, as it is while a class is checked (setPageLock);
     - nothing is sent: the outbox is paused, a write RPC waits, and uploads
       left by an earlier visit wait;
     - no server answer is handed over: a read RPC may be asked, but its
       answer waits (_callRpcWithAuthGuard), and so does the class list;
     - a read made without that sender (DIBELS scores, the rubric tables,
       storage links, the class's change counter and realtime channel, the
       edge functions) is not asked at all: each waits on _signInWait;
     - a write queued now is held in the outbox (v2Queue.hold), and is
       removed unsent if the re-check fails (Colin, 2026-11-14).
   A re-check that fails, or names another user, removes the saved data and
   leaves for Sign In (shared/supabase.js); its promise never resolves, so
   none of this ever lifts. One that cannot reach the server stands aside
   after its retries, as it always has. */
export var _signInWait: Promise<unknown> | null = null; // the re-check's promise until it has answered

/* The class list this device saved for this teacher, or null: none saved,
   someone else's, offline (start-up is then as it always was), or saved
   copies switched off (FV_CACHE_FIRST). */
export function _savedClassListFor(uid: string) {
  if (!_cacheFirstEnabled() || !_classBundleEnabled()) return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  try {
    if (localStorage.getItem('gb-owner') !== uid) return null;
  } catch (e) {
    return null;
  }
  var list = _readCopy('courses', null, null);
  return list && typeof list === 'object' && Object.keys(list).length ? list : null;
}

export function _holdForSignIn(check: Promise<unknown>) {
  _signInWait = check;
  setPageLock('checking', true);
  var held = _outbox();
  if (held && typeof held.hold === 'function') held.hold();
  check.then(function () {
    _signInWait = null;
    setPageLock('checking', false);
    // What waited in the outbox goes now.
    var outbox = _outbox();
    if (outbox && typeof outbox.unhold === 'function') outbox.unhold();
    if (outbox) outbox.flush();
  });
}

/* The saved class list is on screen. The server's was asked for at the
   same moment as the re-check; it is taken only once the re-check has
   passed, and the page is drawn again (`redraw`) only if what the server
   holds differs from what is showing. The settings count as changed since
   the draw by what they hold, not by which copy holds them: a page that
   saves the class already open (the Gradebook's setActiveCourse) changed
   nothing, and the answer's settings are taken over it. */
export async function _serverClassListAfterDraw(
  sb: FvSupabase,
  check: Promise<unknown> | null,
  drawnConfig: unknown,
  redraw: (() => void) | undefined,
) {
  const drawn = JSON.stringify(drawnConfig);
  const saves = _notePrefSaves(); // the answer may not hold these: they are laid back over it
  var asked: Promise<{ data?: import('../types/strict/L3-25').BootstrapData; error?: unknown }> = Promise.all([
    _bootstrapWithRetry(sb),
    saves.loaded,
  ]).then(
    function (both) {
      return { data: both[0] };
    },
    function (e) {
      return { error: e };
    },
  );
  await check;
  var got = await asked;
  if (got.error) {
    console.warn('v2 course load failed after retry; entering degraded mode:', got.error);
    _enterDegradedMode(got.error);
    return;
  }
  var showing = function () {
    return JSON.stringify([_cache.courses, Object.assign({}, _cache.config, { activeCourse: getActiveCourse() })]);
  };
  var before = showing();
  var open = getActiveCourse();
  _takeBootstrap(got.data!, {
    open: open,
    config: JSON.stringify(_cache.config) !== drawn ? _cache.config : null,
    saves: saves.saves(),
  });
  if (showing() === before) return;
  // The class that was open is gone from the server's list: the one that
  // opens in its place is loaded before the page is drawn on it.
  var now = getActiveCourse();
  if (now && now !== open) await initData(now);
  if (typeof redraw === 'function') redraw();
}

/* opts.signInCheck: the desktop's sign-in re-check, already asked (see above).
   opts.onChange: draws the page again when the server's class list differs
   from the saved one already drawn. The phone passes neither: it has no
   re-check, and starts as it always has. */
export async function initAllCourses(
  opts?: { signInCheck?: Promise<unknown> | null; onChange?: () => void } | null | undefined,
) {
  var check = (opts && opts.signInCheck) || null;
  // Demo mode: hard-skip Supabase, force local-only, ensure seed data exists.
  // Set by the "Try Demo Mode" button on the login page. Gated on the
  // companion token set by shared/login-auth.js so a lone gb-demo-mode='1' written
  // in DevTools after sign-out cannot reactivate demo mode (see
  // isDemoMode() in shared/supabase.js).
  var _demoMode = typeof isDemoMode === 'function' && isDemoMode();
  if (_demoMode) {
    _useSupabase = false;
    _teacherId = 'demo-user';
    // The demo class (DEFAULT_COURSES) is in seed-data.js: have it before
    // the classes are read, so a first visit opens on it as it always has.
    await _loadSeedScript();
  }

  // Who this device says is signed in: getSession reads the saved session, with no request unless its token has run
  // out. With no answer to that one, the saved session still says whose it is; one the server refused is gone.
  var uid: string | null | undefined = null;
  const sb = !_demoMode && typeof getSupabase === 'function' ? getSupabase() : null;
  if (sb) {
    const read = await _withTimeout(sb.auth.getSession(), navigator.onLine === false ? 1000 : 4000, 'getSession');
    uid = (read.error ? window.v2Queue?.savedUser?.() : read.data?.session?.user)?.id;
  }
  // With this teacher's class list saved here, it is drawn while the
  // re-check and the server's list answer. With none, nothing is read or
  // asked until the re-check has answered, as before: bootstrap_teacher
  // makes a new teacher's rows, and nothing is written before it.
  var savedList = uid && check ? _savedClassListFor(uid) : null;
  if (check && !savedList) await check;
  // Run one-time LS format migrations before any read of cached data.
  _migrateAssignmentStatusFormat();
  // A student delete the old client held for its Undo toast can't be sent.
  dropHeldStudentDeletes();
  if (uid) {
    _useSupabase = true;
    _teacherId = uid;
    await enableClassCopies(BuildFlags.on('classCopiesIdb')); // the saved class copies in IndexedDB, when the classCopiesIdb switch is on
    _scopeLocalDataToTeacher(uid);
  }

  // Load global state from v2 RPCs (_takeBootstrap). On any failure fall
  // back to localStorage so the app still loads offline.
  if (_useSupabase && savedList) {
    _cache.courses = savedList;
    _cache.config = _safeParseLS('gb-config', {});
    _holdForSignIn(check as Promise<unknown>); // savedList is set only when check is
    _serverClassListAfterDraw(
      getSupabase() as FvSupabase, // _useSupabase is on only once a client answered
      check,
      _cache.config,
      (opts as { onChange?: () => void }).onChange,
    ).catch(function (e) {
      console.warn('The class list could not be taken from the server:', e);
    });
  } else if (_useSupabase) {
    try {
      _takeBootstrap(await _bootstrapWithRetry(getSupabase() as FvSupabase));
    } catch (e) {
      console.warn('v2 course load failed after retry; entering degraded mode:', e);
      _enterDegradedMode(e);
    }
  }

  // Fall back to localStorage when Supabase is unavailable or the RPC load failed.
  if (!_useSupabase || _cache.courses === null) {
    _cache.courses = _loadCoursesFromLS(!!uid);
    _cache.config = _safeParseLS('gb-config', {});
  }

  // Ensure COURSES global is set
  COURSES = _cache.courses as Record<string, FvCourse>; // filled just above when it was empty
  if (!ClassCopies.get('courses') && !_useSupabase) saveCourses(COURSES);

  // v2: the legacy gb-retry-queue (targeted dropped public-schema tables) is
  // permanently discarded — replaced by window.v2Queue in Phase 4.10.
  try {
    localStorage.removeItem('gb-retry-queue');
  } catch (e) {
    /* ignore */
  }

  // Start cross-tab conflict detection
  _initCrossTab();
  // Wire the outbox now, not at the first write: whichever tab owns the
  // sending must send through the auth guard and re-key the creates it lands.
  _outbox();

  // Realtime refresh: _subscribeCourseSyncCursor listens on the
  // course_sync_cursor channel and reloads a class when another device
  // changes it.

  // Re-fetch from Supabase when user returns to this tab/app
  _initVisibilityRefresh();
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _attemptInitialBootstrap,
  _bootstrapWithRetry,
  _enterDegradedMode,
  retrySupabaseRecovery,
  _exitDegradedMode,
  _scopeLocalDataToTeacher,
  _purgeUnlistedCourseData,
  _removeLocalKeys,
  _takeBootstrap,
});

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  _migrateAssignmentStatusFormat: {
    get: () => _migrateAssignmentStatusFormat,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (_migrateAssignmentStatusFormat = value),
    configurable: true,
  },
  _signInWait: { get: () => _signInWait, set: value => (_signInWait = value) },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  initAllCourses: { get: () => initAllCourses, set: value => (initAllCourses = value), configurable: true },
});
