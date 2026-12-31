// @ts-check
/* data-other-tabs.ts — Telling the teacher's other tabs about a change or a new id, and hearing them.
   Moved from shared/data.ts with scripts/split/cut-module.mjs, as text, unchanged (docs/plans/data-split-map.md). */
import { bumpGradeData } from './grade-version.ts';
import { tellData } from './data-heard.ts';
import { ClassCopies } from './class-copies.ts';
import { _pendingLocalCids } from './data-state.ts';
import { _readCopy } from './data-local-copies.ts';
import { _isGradebookField, _isStudentRecordField } from './data-server-changes.ts';
import { _demo } from './data-utilities.ts';

/* ══════════════════════════════════════════════════════════════════
   Cross-tab conflict detection
   ══════════════════════════════════════════════════════════════════ */
export let _crossTabChannel: BroadcastChannel | null = null;
export let _crossTabAlerted = false;
/* Another tab said Demo Mode's class changed, and its copy may still be on its way here. */
let _demoCopyDue = false;

const _isOpenClassCopy = (key: string | null, cid: string | null | undefined) =>
  !!key && !!cid && key.startsWith('gb-') && key.endsWith('-' + cid);

export function _initCrossTab() {
  if (_crossTabChannel) return;
  _crossTabAlerted = false;
  try {
    _crossTabChannel = new BroadcastChannel('td-data-sync');
    _crossTabChannel.onmessage = function (event) {
      var msg = event && event.data;
      if (msg && msg.type === 'rekey') return _applyRemoteRekey(msg);
      if (!msg || !msg.cid || msg.cid !== getActiveCourse()) return;
      _demoCopyDue = _demo();
      if (_isGradebookField(msg.field)) {
        _handleExternalCourseUpdate(msg.cid, 'gradebook', true);
      } else if (_isStudentRecordField(msg.field)) {
        _handleExternalCourseUpdate(msg.cid, 'student-records', true);
      }
    };
  } catch (e) {
    // BroadcastChannel not supported — fall back to storage event
  }
  // Demo Mode's class is only in this browser's storage, and Firefox can bring the word of a change before the change
  // itself. The storage event comes with it, so the class is then read once more. Once for each word, never for a load.
  ClassCopies.onOtherTab(function (e) {
    const cid = getActiveCourse();
    if (!_demoCopyDue || !_isOpenClassCopy(e.key, cid)) return;
    _demoCopyDue = false;
    _handleExternalCourseUpdate(cid, 'gradebook', true);
  });
  // Fallback for browsers without BroadcastChannel: the storage event fires
  // when another tab writes localStorage. Only the open class's keys count.
  // With both listeners, every load in one tab (which writes localStorage)
  // made the other tab reload, and that reload made the first one reload.
  if (_crossTabChannel) return;
  ClassCopies.onOtherTab(function (e) {
    var cid = getActiveCourse();
    if (_isOpenClassCopy(e.key, cid) && !_crossTabAlerted) {
      _crossTabAlerted = true;
      _handleExternalCourseUpdate(cid, 'gradebook', true).finally(function () {
        _crossTabAlerted = false;
      });
    }
  });
}

export function _broadcastChange(cid: string, field: string) {
  if (_crossTabChannel) {
    try {
      _crossTabChannel.postMessage({ type: 'data-changed', cid: cid, field: field });
    } catch (e) {
      /* fire-and-forget — channel may be closed */
    }
  }
}

/* A create landed here and its local id became a server id. The outbox is
   shared, so the tab that queued the create is often not the one that sent
   it; every tab holding the local id in memory needs the new one. */
// What a re-key may carry beside the ids: the student's person and place, and that another tab already did the rest.
export interface RekeyExtra {
  personId?: string | null;
  rosterPosition?: number;
  remote?: boolean;
}
// What a tab tells the others when a create lands (BroadcastChannel 'rekey').
export interface RekeyMessage {
  type?: string;
  cid?: string;
  kind?: string;
  localId?: string;
  serverId?: string;
  extra?: RekeyExtra | null;
}
export function _broadcastRekey(
  cid: string,
  kind: string,
  localId: string,
  serverId: string,
  extra?: RekeyExtra | null,
) {
  if (!_crossTabChannel) return;
  try {
    _crossTabChannel.postMessage({
      type: 'rekey',
      cid: cid,
      kind: kind,
      localId: localId,
      serverId: serverId,
      extra: extra || null,
    });
  } catch (e) {
    /* fire-and-forget */
  }
}

/* The other tab already rewrote the shared gb-* copy, the outbox and the server; this tab only brings its memory in line
   (_applyingRemoteRekey keeps _rekeyField off localStorage). A course moves in COURSES only: the wizard's replay
   (_migrateCourseDataLocalToCanonical) ran in the other tab. */
export var _applyingRemoteRekey = false;
export function _applyRemoteRekey(msg: RekeyMessage | null | undefined) {
  if (!msg || !msg.cid || !msg.kind || !msg.localId || !msg.serverId) return;
  if (msg.kind === 'course') {
    var saved = _readCopy('courses', null, null);
    if (saved && typeof saved === 'object') {
      COURSES = saved;
      _cache.courses = COURSES;
      bumpGradeData();
      tellData('data');
    }
    _pendingLocalCids.delete(msg.localId);
    return;
  }
  _applyingRemoteRekey = true;
  try {
    _rekey(msg.cid, msg.kind, msg.localId, msg.serverId, Object.assign({}, msg.extra || {}, { remote: true }));
  } finally {
    _applyingRemoteRekey = false;
  }
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _initCrossTab,
  _broadcastChange,
  _applyRemoteRekey,
});

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  _applyingRemoteRekey: { get: () => _applyingRemoteRekey, set: value => (_applyingRemoteRekey = value) },
});
