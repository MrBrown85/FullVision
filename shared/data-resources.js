// @ts-check
/* data-resources.js — Handouts and Links. Moved from shared/data.js
   on 2026-12-04 with scripts/split/cut.mjs, as text, unchanged. A plain script: it
   loads right before data.js on every page that loads that. */
import { ClassCopies } from './class-copies.js';
import { _classOfAssessment, _serverKeepsRows } from './data-draft-returned.js';

/** @typedef {import('../types/strict/L3-25').ResRow} ResRow */
/** @typedef {import('../types/strict/L3-25').ResStore} ResStore */
/** @typedef {import('../types/strict/L3-25').ResUploadRec} ResUploadRec */
/** @typedef {import('../types/strict/L3-25').ResBatch} ResBatch */
/** @typedef {import('../types/strict/L3-25').ResQueuedPage} ResQueuedPage */
/** @typedef {import('../types/strict/L3-25').ResOut} ResOut */
/** @typedef {import('../types/strict/L3-25').ServerRes} ServerRes */
/** @typedef {import('../types/strict/L3-25').ResCaches} ResCaches */
/** @typedef {{ ok: boolean, reason?: string, resource?: ResOut }} ResAnswer */

/**
 * @param {string} cid
 * @returns {ResStore}
 */
export function _resStored(cid) {
  /** @type {string | null} */
  var raw = null;
  try {
    raw = ClassCopies.get('assessment-resources', cid);
  } catch (e) {
    raw = null;
  }
  var memo = /** @type {ResCaches['memo']} */ (_resMemo)[cid];
  if (memo && memo.raw === raw) return memo.value;
  /** @type {ResStore | { rows?: undefined, gone?: undefined } | null} */
  var value = null;
  try {
    value = raw ? JSON.parse(raw) : null;
  } catch (e) {
    value = null;
  }
  if (!_plainObject(value)) value = {};
  // value is an object here: _plainObject said so, or it was set to {} above.
  value = /** @type {ResStore} */ ({
    rows: Array.isArray(/** @type {Record<string, any>} */ (value).rows)
      ? /** @type {Record<string, any>} */ (value).rows.filter(_plainObject)
      : [],
    gone: Array.isArray(/** @type {Record<string, any>} */ (value).gone)
      ? /** @type {Record<string, any>} */ (value).gone.filter(function (/** @type {unknown} */ id) {
          return typeof id === 'string';
        })
      : [],
  });
  /** @type {ResCaches['memo']} */ (_resMemo)[cid] = { raw: raw, value: value };
  return value;
}

/**
 * @param {string} cid
 * @param {ResStore} value
 */
export function _resWrite(cid, value) {
  var raw = JSON.stringify(value);
  _saveCopy('assessment-resources', cid, raw);
  /** @type {ResCaches['memo']} */ (_resMemo)[cid] = { raw: raw, value: value };
}

// A copy of the class's store to change.
/**
 * @param {string} cid
 * @returns {ResStore}
 */
export function _resDraft(cid) {
  var s = _resStored(cid);
  return {
    rows: s.rows.map(function (/** @type {ResRow} */ r) {
      return Object.assign({}, r, { pages: Array.isArray(r.pages) ? r.pages.slice() : null });
    }),
    gone: s.gone.slice(),
  };
}

/* An address as a link keeps it: http:// or https:// only (one typed with
   no scheme gets https://), at most 2,000 characters, with a host that has
   a dot in it or is localhost. → { ok: true, url, host } or { ok: false,
   reason: 'empty' | 'not_web' | 'too_long' }. */
/**
 * @param {unknown} address
 * @returns {{ ok: true, url: string, host: string } | { ok: false, reason: string }}
 */
export function assessmentLinkCheck(address) {
  var s = String(address == null ? '' : address).trim();
  if (!s) return { ok: false, reason: 'empty' };
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s) || /^[a-z0-9.-]+:\d+(\/|$)/i.test(s)) s = 'https://' + s.replace(/^\/+/, '');
  if (s.length > RESOURCE_URL_MAX) return { ok: false, reason: 'too_long' };
  /** @type {URL | null} */
  var u = null;
  try {
    u = new URL(s);
  } catch (e) {
    u = null;
  }
  if (!u || (u.protocol !== 'http:' && u.protocol !== 'https:') || u.username || u.password) {
    return { ok: false, reason: 'not_web' };
  }
  var host = u.hostname.toLowerCase();
  if (!host || (host.indexOf('.') < 0 && host !== 'localhost') || /\.$/.test(host)) {
    return { ok: false, reason: 'not_web' };
  }
  var url = u.href;
  if (url.length > RESOURCE_URL_MAX) return { ok: false, reason: 'too_long' };
  return { ok: true, url: url, host: resourceHost(url) };
}

/* The site a link goes to, as a student reads it: its host without www.
   (britannica.com). '' for anything that is not an http(s) address. */
/** @param {unknown} url */
export function resourceHost(url) {
  try {
    var u = new URL(String(url || ''));
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    return u.hostname.toLowerCase().replace(/^www\./, '');
  } catch (e) {
    return '';
  }
}

/* The name a link with none is given: its address without https:// and
   www. (britannica.com/science/density), at most 200 characters. */
/** @param {unknown} url */
export function _resLinkTitle(url) {
  var s = String(url || '')
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/\/$/, '');
  return s.length > RESOURCE_TITLE_MAX ? s.slice(0, RESOURCE_TITLE_MAX - 1) + '…' : s;
}

/**
 * @param {unknown} title
 * @param {string} [fallback]
 */
export function _resTitle(title, fallback) {
  var t = String(title == null ? '' : title)
    .replace(/\s+/g, ' ')
    .trim();
  if (!t) t = fallback || '';
  return t.length > RESOURCE_TITLE_MAX ? t.slice(0, RESOURCE_TITLE_MAX) : t;
}

export function _resLocalId() {
  return 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/** @param {string | null | undefined} cid */
export function _resLive(cid) {
  return !!cid && !_isDemoSession() && _serverKeepsRows(cid);
}

/* Can class `cid` have handouts and links? Demo Mode, or a signed-in class
   the server keeps student-page rows for, once the server has the calls.
   The form shows the field only where the student page is on as well. */
/** @param {string | null | undefined} cid */
export function assessmentResourcesOffered(cid) {
  if (!cid) return false;
  if (_isDemoSession()) return true;
  return _resLive(cid) && !_resMissing;
}

/**
 * @param {ResRow} r
 * @returns {ResOut}
 */
export function _resRowOut(r) {
  var kind = r.kind === 'pdf' || _resIsFileKind(r.kind) ? r.kind : 'link';
  var pages = Array.isArray(r.pages) ? r.pages : null;
  return {
    id: String(r.id),
    assessmentId: String(r.assessment_id),
    kind: kind,
    title: String(r.title || ''),
    url: kind === 'link' ? String(r.url || '') : null,
    host: kind === 'link' ? resourceHost(r.url) : '',
    pageCount: kind === 'pdf' ? Math.max(0, Number(r.page_count) || (pages ? pages.length : 0)) : 0,
    bytes: _resIsFileKind(kind) ? Math.max(0, Number(r.bytes) || 0) : 0,
    hasOriginal: kind === 'pdf' && typeof r.original === 'string' && r.original !== '',
    status: r.status === 'uploading' ? 'uploading' : 'ready',
    position: Number(r.position) || 0,
  };
}

/**
 * @template {Partial<ResRow>} T
 * @param {T[]} rows
 * @returns {T[]}
 */
export function _resSorted(rows) {
  return rows.slice().sort(function (/** @type {Partial<ResRow>} */ x, /** @type {Partial<ResRow>} */ y) {
    return (
      (Number(x.position) || 0) - (Number(y.position) || 0) ||
      String(x.created_at || '').localeCompare(String(y.created_at || ''))
    );
  });
}

/* The handouts and links of assessment `aid`, in the order they were
   added: [ { id, assessmentId, kind, title, url, host, pageCount, status,
   position } ]. opts.ready: only those students can open (a handout still
   uploading is left out). */
/**
 * @param {string | null | undefined} cid
 * @param {string | null | undefined} aid
 * @param {{ ready?: boolean }} [opts]
 */
export function getAssessmentResources(cid, aid, opts) {
  if (!cid || !aid) return [];
  var ready = !!(opts && opts.ready);
  return _resSorted(
    _resStored(cid).rows.filter(function (/** @type {ResRow} */ r) {
      return r && String(r.assessment_id) === String(aid) && (!ready || r.status !== 'uploading');
    }),
  ).map(_resRowOut);
}

/**
 * @param {ResRow[]} rows
 * @param {string} aid
 */
export function _resNextPosition(rows, aid) {
  var top = 0;
  rows.forEach(function (/** @type {ResRow} */ r) {
    if (r && String(r.assessment_id) === String(aid)) top = Math.max(top, Number(r.position) || 0);
  });
  return top + 1;
}

/**
 * @param {string} cid
 * @param {string} rid
 * @returns {ResRow | null}
 */
export function _resFind(cid, rid) {
  return (
    _resStored(cid).rows.filter(function (/** @type {ResRow} */ r) {
      return r && r.id === rid;
    })[0] || null
  );
}

// Screens that show handouts and links draw again.
/** @param {string} cid */
export function _resChanged(cid) {
  if (typeof document === 'undefined') return;
  if (typeof document.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
    document.dispatchEvent(new CustomEvent('fv:resources-changed', { detail: { cid: cid } }));
  }
}

// A row the server sent, as it is kept here, or null.
/**
 * @param {ServerRes} row
 * @returns {ResRow | null}
 */
export function _resFromServer(row) {
  if (!_plainObject(row) || !_isUuid(row.id) || !_isUuid(row.assessment_id)) return null;
  var kind = row.kind === 'pdf' || row.kind === 'link' || _resIsFileKind(row.kind) ? row.kind : null;
  if (!kind) return null;
  /** @type {ResRow} */
  var out = {
    id: String(row.id).toLowerCase(),
    assessment_id: String(row.assessment_id).toLowerCase(),
    kind: kind,
    title: String(row.title || ''),
    url: kind === 'link' ? String(row.url || '') : null,
    page_count: kind === 'pdf' ? Number(row.page_count) || 0 : null,
    bytes: _resIsFileKind(kind) ? Number(row.bytes) || 0 : null,
    status: row.status === 'uploading' ? 'uploading' : 'ready',
    position: Number(row.position) || 0,
    created_at: row.created_at || null,
    pages: null,
    file: _resIsFileKind(kind) && typeof row.path === 'string' ? row.path : null,
    original: _resOriginalOf(kind, row),
  };
  if (kind === 'pdf' && Array.isArray(row.paths)) {
    out.pages = row.paths.filter(function (/** @type {unknown} */ p) {
      return typeof p === 'string';
    });
  }
  return out;
}

/* ── Adding and removing ── */

/* Add a link to assessment `aid`. `title` is the name students see; with
   none they see the address. → Promise of { ok: true, resource } or { ok:
   false, reason } (the reasons of assessmentLinkCheck, or 'not_available'). */
/**
 * @param {string} cid
 * @param {string} aid
 * @param {unknown} address
 * @param {unknown} title
 * @returns {Promise<ResAnswer>}
 */
export function addAssessmentLink(cid, aid, address, title) {
  var check = assessmentLinkCheck(address);
  if (!check.ok) return Promise.resolve(check);
  if (!assessmentResourcesOffered(cid) || !aid) return Promise.resolve({ ok: false, reason: 'not_available' });
  var draft = _resDraft(cid);
  var row = {
    id: _resLocalId(),
    assessment_id: aid,
    kind: 'link',
    title: _resTitle(title, _resLinkTitle(check.url)),
    url: check.url,
    page_count: null,
    status: 'ready',
    position: _resNextPosition(draft.rows, aid),
    created_at: new Date().toISOString(),
    pages: null,
  };
  draft.rows.push(row);
  _resWrite(cid, draft);
  if (_resLive(cid)) {
    var key = _newEntryId();
    _registerPendingCreate(cid, 'resource', row.id, 'add_assessment_link', { entryId: key });
    _rpcOrNoop(
      'add_assessment_link',
      { p_assessment_id: aid, p_url: row.url, p_title: row.title, p_idempotency_key: key },
      { entryId: key },
    );
  }
  _resChanged(cid);
  return Promise.resolve({ ok: true, resource: _resRowOut(row) });
}

/* Add a handout to assessment `aid`: `pages` are PhotoShrink.prepare's, in
   order, 1 to 20. `title` is the name students see (the file's name).
   → Promise of { ok: true, resource } or { ok: false, reason:
   'too_many_pages' | 'no_pages' | 'storage_full' | 'store_failed' |
   'no_photo_store' | 'not_available' }. `original`: the PDF itself, kept
   beside the pages when it can be (data-handout-files.js, "A PDF handout's original"). */
/**
 * @param {string} cid
 * @param {string} aid
 * @param {unknown} title
 * @param {{ blob: Blob, mime: string }[]} pages
 * @param {Blob | null | undefined} [original]
 * @returns {Promise<ResAnswer>}
 */
export function addAssessmentHandout(cid, aid, title, pages, original) {
  if (!Array.isArray(pages) || !pages.length) return Promise.resolve({ ok: false, reason: 'no_pages' });
  if (pages.length > RESOURCE_MAX_PAGES) return Promise.resolve({ ok: false, reason: 'too_many_pages' });
  if (!assessmentResourcesOffered(cid) || !aid) return Promise.resolve({ ok: false, reason: 'not_available' });
  var live = _resLive(cid);
  var q = live ? _wireWorkQueue() : window.PhotoQueue;
  if (!q || typeof q.addHandout !== 'function') return Promise.resolve({ ok: false, reason: 'no_photo_store' });
  var rid = _resLocalId();
  var name = _resTitle(title, 'Handout');
  return Promise.resolve(q.addHandout({ course: cid, assessment: aid, resource: rid }, pages))
    .then(
      /** @returns {Promise<ResAnswer> | ResAnswer} */ function (res) {
        if (!res || !res.ok)
          return { ok: false, reason: res && res.reason === 'storage_full' ? 'storage_full' : 'store_failed' };
        return _handoutOriginalQueue(
          /** @type {import('./data-handout-files.js').HandoutQueueAdder} */ (/** @type {unknown} */ (q)), // addHandout was checked above; PhotoQueue's type does not list it
          cid,
          aid,
          rid,
          original,
        ).then(function (kept) {
          var draft = _resDraft(cid);
          var row = {
            id: rid,
            assessment_id: aid,
            kind: 'pdf',
            title: name,
            url: null,
            page_count: pages.length,
            status: live ? 'uploading' : 'ready',
            position: _resNextPosition(draft.rows, aid),
            created_at: new Date().toISOString(),
            pages: res.ids.map(function (/** @type {string} */ id) {
              return 'photo-queue:' + id;
            }),
            original: kept ? 'photo-queue:' + /** @type {string[]} */ (kept.ids)[0] : null,
          };
          draft.rows.push(row);
          _resWrite(cid, draft);
          if (live) _handoutStart(cid, aid, rid, name, res, null, kept);
          _resChanged(cid);
          return { ok: true, resource: _resRowOut(row) };
        });
      },
    )
    .then(null, function () {
      return { ok: false, reason: 'store_failed' };
    });
}

/** @param {Partial<ResRow> | null | undefined} row */
export function _resQueueIds(row) {
  return ((row && row.pages) || [])
    .concat(row && typeof row.file === 'string' ? [row.file] : [])
    .concat(row && typeof row.original === 'string' ? [row.original] : [])
    .map(function (/** @type {unknown} */ p) {
      var m = typeof p === 'string' ? _STUDENT_WORK_QUEUE_PATH.exec(p) : null;
      return m && !m[2] ? m[1] : null;
    })
    .filter(Boolean);
}

/* Take a handout or link off its assessment. Its pages still on this
   device go too. → Promise of { ok }. */
/**
 * @param {string} cid
 * @param {string} rid
 * @returns {Promise<{ ok: boolean, reason?: string }>}
 */
export function removeAssessmentResource(cid, rid) {
  var row = _resFind(cid, rid);
  if (!row) return Promise.resolve({ ok: false, reason: 'not_found' });
  var draft = _resDraft(cid);
  draft.rows = draft.rows.filter(function (/** @type {ResRow} */ r) {
    return r.id !== rid;
  });
  var live = _resLive(cid);
  if (live && draft.gone.indexOf(rid) < 0) draft.gone.push(rid);
  _resWrite(cid, draft);
  // An upload on its way is given up: its start, if it lands, finds nothing to send.
  var uploads = _handoutUploads();
  Object.keys(uploads).forEach(function (k) {
    if (uploads[k] && uploads[k].rid === rid) delete uploads[k];
  });
  _handoutUploadsSave(uploads);
  if (live) _rpcOrNoop('remove_assessment_resource', { p_resource_id: rid, p_idempotency_key: _newEntryId() });
  _resChanged(cid);
  return _teacherWorkForget(_resQueueIds(row)).then(function () {
    return { ok: true };
  });
}

/* ── Reading the server's ── */

/* Read class `cid`'s handouts and links again (list_course_resources), at
   most once in 30 seconds unless `force`. A signed-in class only; Demo
   Mode's are all here. Rows this device added that have not landed, and
   rows removed here whose removal has not, are kept as this device has
   them. Resolves when done; never rejects. */
/**
 * @param {string} cid
 * @param {boolean} [force]
 * @returns {Promise<void>}
 */
export function refreshAssessmentResources(cid, force) {
  if (!_resLive(cid) || _resMissing) return Promise.resolve();
  if (/** @type {ResCaches['reading']} */ (_resReading)[cid])
    return /** @type {Promise<void>} */ (/** @type {ResCaches['reading']} */ (_resReading)[cid]); // just checked
  if (
    !force &&
    /** @type {ResCaches['readAt']} */ (_resReadAt)[cid] &&
    Date.now() - /** @type {ResCaches['readAt']} */ (_resReadAt)[cid] < _RES_REFRESH_MS
  )
    return Promise.resolve();
  var run = Promise.resolve()
    .then(function () {
      return _callRpcWithAuthGuard(
        'list_course_resources',
        { p_course_id: cid },
        { suppressSessionExpiredModal: true },
      );
    })
    .then(function (res) {
      if (!res || res.error) {
        if (res && res.error && _isMissingRpcError(res.error)) {
          _resMissing = true;
          _resChanged(cid);
        }
        return;
      }
      /** @type {ResCaches['readAt']} */ (_resReadAt)[cid] = Date.now();
      var data = res.data;
      var list =
        _plainObject(data) && Array.isArray(/** @type {Record<string, any>} */ (data).resources)
          ? /** @type {Record<string, any>} */ (data).resources
          : _rpcRows(data);
      _resTakeServer(cid, list.map(_resFromServer).filter(Boolean));
    })
    .then(null, function (e) {
      console.warn('list_course_resources failed:', e);
    })
    .then(function () {
      delete (/** @type {ResCaches['reading']} */ (_resReading)[cid]);
    });
  /** @type {ResCaches['reading']} */ (_resReading)[cid] = run;
  return run;
}

/**
 * @param {string} cid
 * @param {ResRow[]} serverRows
 */
export function _resTakeServer(cid, serverRows) {
  var before = _resStored(cid);
  var gone = before.gone.filter(function (/** @type {string} */ id) {
    // Still waiting to land: kept out of what the server says.
    return _isPendingLocalId(id) || _resRemovalQueued(id);
  });
  var uploads = _handoutUploads();
  /** @type {Record<string, boolean>} */
  var mine = {}; // rows with an upload on this device keep their pages here
  Object.keys(uploads).forEach(function (k) {
    if (uploads[k] && uploads[k].cid === cid) mine[uploads[k].rid] = true;
  });
  /** @type {Record<string, ResRow>} */
  var byId = {};
  before.rows.forEach(function (/** @type {ResRow} */ r) {
    byId[r.id] = r;
  });
  /** @type {Record<string, boolean>} */
  var onServer = {};
  var rows = serverRows
    .filter(function (/** @type {ResRow} */ r) {
      onServer[r.id] = true;
      return gone.indexOf(r.id) < 0;
    })
    .map(function (/** @type {ResRow} */ r) {
      var had = byId[r.id];
      if (had && mine[r.id]) return /** @type {ResRow} */ (_resKeepOwn(r, had)); // r with had's pages, status and original
      if (had && !r.pages && had.pages && had.status === 'ready') return Object.assign({}, r, { pages: had.pages });
      return r;
    });
  before.rows.forEach(function (/** @type {ResRow} */ r) {
    // Not on the server yet: added here, waiting in the outbox.
    if (!onServer[r.id] && (!_isUuid(r.id) || mine[r.id])) rows.push(r);
  });
  var next = { rows: rows, gone: gone };
  if (JSON.stringify(next) === JSON.stringify(before)) return;
  _resWrite(cid, next);
  _resChanged(cid);
}

/** @param {string} rid */
export function _resRemovalQueued(rid) {
  var q = window.v2Queue;
  if (!q || typeof q.queued !== 'function') return false;
  try {
    return q
      .queued('remove_assessment_resource')
      .some(function (/** @type {{ payload?: { p_resource_id?: string } }} */ e) {
        return e && e.payload && e.payload.p_resource_id === rid;
      });
  } catch (e) {
    return false;
  }
}

/* ── A handout's upload (signed in) ── */

/** @returns {Record<string, ResUploadRec>} */
export function _handoutUploads() {
  var all = _safeParseLS(_HANDOUT_UPLOADS_KEY, null);
  return _plainObject(all) ? all : {};
}
/** @param {Record<string, ResUploadRec>} all */
export function _handoutUploadsSave(all) {
  if (!Object.keys(all).length) {
    try {
      localStorage.removeItem(_HANDOUT_UPLOADS_KEY);
    } catch (e) {
      /* nothing kept */
    }
    return;
  }
  _safeLSSet(_HANDOUT_UPLOADS_KEY, JSON.stringify(all));
}

/* start_handout_upload (a PDF's pages) or, for a handout file (`file`: {
   kind, bytes }), start_handout_file, through the outbox, keyed so a retry
   is the same start. */
/**
 * @param {string} cid
 * @param {string} aid
 * @param {string} rid
 * @param {string} title
 * @param {{ ids: string[], batch?: unknown }} queued
 * @param {{ kind: string, bytes: number } | null | undefined} file
 * @param {{ ids?: string[], batch?: unknown, bytes?: number } | null | undefined} [original]
 */
export function _handoutStart(cid, aid, rid, title, queued, file, original) {
  var key = _newEntryId();
  var all = _handoutUploads();
  all[key] = {
    key: key,
    cid: cid,
    aid: aid,
    rid: rid,
    local: rid,
    title: title,
    n: queued.ids.length,
    ids: queued.ids,
    batch: queued.batch,
    kind: file ? file.kind : 'pdf',
    original: original || null,
  };
  _handoutUploadsSave(all);
  var endpoint = file ? 'start_handout_file' : 'start_handout_upload';
  _registerPendingCreate(cid, 'resource', rid, endpoint, { entryId: key });
  (file
    ? _handoutFileStartCall(aid, title, file, key)
    : _rpcOrNoop(
        'start_handout_upload',
        { p_assessment_id: aid, p_title: title, p_page_count: queued.ids.length, p_idempotency_key: key },
        { entryId: key },
      )
  ).then(function (/** @type {{ data?: unknown, error?: unknown } | null | undefined} */ res) {
    if (res && !res.error && res.data != null) _handoutStarted(key, res.data);
  });
}

/* start_handout_upload answered (from the call, or from the outbox's own
   event after a reload): { id, paths }. Each waiting page takes the
   server's resource id and the path named for it, in page order, and
   goes up. A path that is not this class's and this handout's, or a count
   that does not match, gives the upload up. Runs once per start. */
/**
 * @param {string} key
 * @param {unknown} data
 * @returns {Promise<null>}
 */
export function _handoutStarted(key, data) {
  var rec = _handoutUploads()[key];
  if (!rec || rec.placed) return Promise.resolve(null);
  var res = _rpcObject(data) || {};
  var id = _isUuid(res.id) ? String(res.id).toLowerCase() : null;
  var paths = _resIsFileKind(rec.kind)
    ? _handoutFilePaths(rec, res, id)
    : Array.isArray(res.paths)
      ? res.paths.map(String)
      : [];
  var q = _wireWorkQueue();
  if (!id || !q || typeof q.placeHandout !== 'function' || paths.length !== rec.ids.length) {
    return _handoutGiveUp(rec, true);
  }
  // In page order: by the number in each path's name.
  var numbered = paths.slice().sort(function (/** @type {string} */ x, /** @type {string} */ y) {
    return Number((/\/(\d+)\.jpg$/.exec(x) || [])[1]) - Number((/\/(\d+)\.jpg$/.exec(y) || [])[1]);
  });
  return Promise.resolve(q.ready && q.ready())
    .then(function () {
      // By the local id the pages were queued under: the class's own re-key may already have run.
      var local = rec.local || rec.rid;
      return local !== id ? /** @type {Window['PhotoQueue']} */ (q).rekey(local, id) : { ok: true };
    })
    .then(function (out) {
      if (!out || !out.ok) return { ok: false };
      /** @type {Record<string, string>} */
      var map = {};
      rec.ids.forEach(function (/** @type {string} */ qid, /** @type {number} */ i) {
        map[qid] = numbered[i];
      });
      return /** @type {Window['PhotoQueue']} */ (q).placeHandout(map);
    })
    .then(function (placed) {
      if (!placed || !placed.ok) return _handoutGiveUp(rec, true);
      var now = _handoutUploads();
      if (now[key]) {
        now[key].placed = true;
        now[key].rid = /** @type {string} */ (id); // a missing id returned above
        _handoutUploadsSave(now);
      }
      /** @type {Window['PhotoQueue']} */ (q).send();
      return null;
    })
    .then(null, function (e) {
      console.warn('A handout upload could not start:', e);
      return null;
    });
}

/* The upload is given up: its pages leave the device and the handout is
   taken off the assessment here. `refused`: the server said no after the
   form had closed, so the sync dot says photos were dropped. */
/**
 * @param {ResUploadRec} rec
 * @param {boolean} [refused]
 */
export function _handoutGiveUp(rec, refused) {
  var all = _handoutUploads();
  delete all[rec.key];
  _handoutUploadsSave(all);
  var draft = _resDraft(rec.cid);
  draft.rows = draft.rows.filter(function (r) {
    return r.id !== rec.rid;
  });
  _resWrite(rec.cid, draft);
  if (refused) _workNoteDropped();
  _resChanged(rec.cid);
  var queued = (rec.ids || []).concat((rec.original && rec.original.ids) || []);
  return _teacherWorkForget(queued).then(function () {
    return null;
  });
}

/** @param {unknown} batch */
export function _handoutUploadByBatch(batch) {
  var all = _handoutUploads();
  var keys = Object.keys(all);
  for (var i = 0; i < keys.length; i++) if (all[keys[i]] && all[keys[i]].batch === batch) return all[keys[i]];
  return null;
}

/* The photo queue's commit for a handout: every page is in storage;
   finish_handout_upload marks it ready under the batch's key. Answers {
   error } as the queue reads it: none once it is ready (or the handout is
   gone, so its pages are let go), a passing one while the server still
   misses a page (each is sent again), a lasting one for anything else. */
/** @param {ResBatch} batch */
export async function _handoutCommit(batch) {
  var rid = batch && batch.ids && batch.ids.resource;
  if (!_isUuid(rid)) return { error: { message: 'no resource id', status: 422 } };
  var fileKind = _handoutFileKindOf(batch);
  // A PDF handout's original is its own batch, handed in by its own call.
  if (fileKind === 'pdf') return _handoutOriginalCommit(batch);
  var rec = _handoutUploadByBatch(batch.key);
  var finish = { p_resource_id: rid, p_idempotency_key: batch.key };
  var quiet = { suppressSessionExpiredModal: true };
  var res = fileKind
    ? await _handoutFileFinishCall(finish, quiet)
    : await _callRpcWithAuthGuard('finish_handout_upload', finish, quiet);
  if (!res || res.error) return { error: (res && res.error) || { message: 'no answer', status: 503 } };
  var row = _rpcObject(res.data) || {};
  var cid = (rec && rec.cid) || batch.ids.course;
  if (row.status === 'ready') {
    var draft = _resDraft(cid);
    draft.rows.forEach(function (r) {
      if (r.id !== rid) return;
      r.status = 'ready';
      if (fileKind) return _handoutFileReady(/** @type {{ file?: string, bytes?: number }} */ (r), batch, row); // it only sets the two
      r.pages = (batch.files || [])
        .slice()
        .sort(function (/** @type {{ order?: number }} */ x, /** @type {{ order?: number }} */ y) {
          return (x.order || 0) - (y.order || 0);
        })
        .map(function (/** @type {{ path: string }} */ f) {
          return f.path;
        });
    });
    _resWrite(cid, draft);
    if (rec) {
      var all = _handoutUploads();
      delete all[rec.key];
      var next = fileKind ? null : _handoutOriginalNext(all, rec, cid, rid); // the original beside the pages starts now
      _handoutUploadsSave(all);
      if (next) _handoutOriginalStart(next);
    }
    _resChanged(cid);
    _resReadAfterWrite({ p_course_id: cid });
    return { error: null };
  }
  /* A page the server refused (row.bad) cannot be sent again: no teacher
     may replace a file in storage. The handout is removed here and on the
     server, and the sync dot says pages were dropped (independent review,
     Nov 11). */
  if (row.status === 'uploading' && ((Array.isArray(row.bad) && row.bad.length) || row.bad === true)) {
    if (cid) removeAssessmentResource(cid, rid);
    if (rec) await _handoutGiveUp(rec, true);
    return { error: null };
  }
  if (row.status === 'uploading') {
    // Still missing a page (row.missing names them by number): those go again.
    var q = window.PhotoQueue;
    // A handout file says missing: true: its one page goes again.
    var missing = Array.isArray(row.missing) ? row.missing.map(Number) : row.missing === true ? [1] : null;
    var pages = q && typeof q.pages === 'function' ? q.pages() : [];
    await Promise.all(
      pages
        .filter(function (p) {
          return p.batch === batch.key && (!missing || missing.indexOf((p.order || 0) + 1) >= 0 || !missing.length);
        })
        .map(function (p) {
          return Promise.resolve(q.retry(p.id, { again: true })).then(null, function () {});
        }),
    );
    return { error: { message: 'missing_pages', status: 503 } };
  }
  /* Gone: removed, its assessment deleted, or its two hours to upload ran
     out. Nothing to hand in; its pages are let go, and when the teacher did
     not remove it the sync dot says the pages were dropped. */
  if (row.status === 'gone' || row.error === 'not_found' || row.result === 'not_found') {
    if (rec) await _handoutGiveUp(rec, true);
    return { error: null };
  }
  return { error: { message: String(row.error || row.result || 'refused'), status: 409 } };
}

/* The outbox's word on a handouts-and-links write (_onOutboxEvent). */
/**
 * @param {string} kind
 * @param {string} endpoint
 * @param {{ p_idempotency_key?: string, p_resource_id?: string, p_course_id?: string, p_assessment_id?: string } | null | undefined} payload
 * @param {unknown} data
 */
export function _onResourceWriteEvent(kind, endpoint, payload, data) {
  // Adding or removing one does not move the class's sync version: the class is read again after each write lands.
  if (kind === 'flush:success') _resReadAfterWrite(payload);
  try {
    var key = payload && payload.p_idempotency_key;
    if (endpoint === 'start_handout_original' && key) return _handoutOriginalEvent(kind, key, data);
    if ((endpoint === 'start_handout_upload' || endpoint === 'start_handout_file') && key) {
      if (kind === 'flush:success') _handoutStarted(key, data);
      else {
        var rec = _handoutUploads()[key];
        if (rec) _handoutGiveUp(rec, true);
      }
      return;
    }
    if (endpoint === 'add_assessment_link' && kind === 'flush:success') {
      var row = _resFromServer(_rpcObject(data));
      var cid = row ? _classOfAssessment(row.assessment_id) : null;
      if (!row || !cid) return;
      var draft = _resDraft(cid);
      var changed = false;
      draft.rows = draft.rows.map(function (r) {
        if (r.id !== /** @type {NonNullable<typeof row>} */ (row).id) return r;
        changed = true;
        return Object.assign({}, r, {
          title: /** @type {NonNullable<typeof row>} */ (row).title,
          url: /** @type {NonNullable<typeof row>} */ (row).url,
          position: /** @type {NonNullable<typeof row>} */ (row).position,
          status: 'ready',
        });
      });
      if (changed) _resWrite(cid, draft);
      return;
    }
    if (endpoint === 'add_assessment_link' && kind === 'flush:dead-letter' && key) {
      // Refused: the link this device added (still under its local id) goes.
      _pendingCreatesByEntry(key).forEach(function (p) {
        if (p.kind !== 'resource') return;
        var d = _resDraft(p.cid);
        d.rows = d.rows.filter(function (r) {
          return r.id !== p.localId;
        });
        _resWrite(p.cid, d);
        _resChanged(p.cid);
      });
    }
    if (endpoint === 'remove_assessment_resource' && payload && payload.p_resource_id) {
      var rid = payload.p_resource_id;
      Object.keys(_resMemo).forEach(function (c) {
        if (_resStored(c).gone.indexOf(rid) < 0) return;
        var d = _resDraft(c);
        d.gone = d.gone.filter(function (x) {
          return x !== rid;
        });
        _resWrite(c, d);
      });
    }
    if (kind === 'flush:dead-letter') {
      // A refused add or removal: the class is read again, so the screens show what the server has.
      Object.keys(_resReadAt).forEach(function (c) {
        refreshAssessmentResources(c, true);
      });
    }
  } catch (e) {
    console.warn('Handouts and links: following up a write failed:', e);
  }
}

/* After one of this device's writes landed: the class it was in is read
   again (list_course_resources), a tick later so the write's own follow-up
   is in first. A removal names no class: each class read before is. */
/** @param {{ p_course_id?: string, p_assessment_id?: string } | null | undefined} payload */
export function _resReadAfterWrite(payload) {
  var cid =
    (payload && payload.p_course_id) ||
    (payload && payload.p_assessment_id ? _classOfAssessment(payload.p_assessment_id) : null);
  var cids = cid ? [cid] : Object.keys(_resReadAt);
  setTimeout(function () {
    cids.forEach(function (c) {
      refreshAssessmentResources(c, true);
    });
  }, 0);
}

/* A resource's local id became the server's (_rekey 'resource'): the row,
   the removal list, the upload on its way and its waiting pages take it. */
/**
 * @param {string} cid
 * @param {string} localId
 * @param {string} serverId
 */
export function _rekeyResource(cid, localId, serverId) {
  var s = _resStored(cid);
  var hit =
    s.gone.indexOf(localId) >= 0 ||
    s.rows.some(function (r) {
      return r.id === localId;
    });
  if (hit) {
    var d = _resDraft(cid);
    d.rows.forEach(function (r) {
      if (r.id === localId) r.id = serverId;
    });
    d.gone = d.gone.map(function (x) {
      return x === localId ? serverId : x;
    });
    _resWrite(cid, d);
  }
  var all = _handoutUploads();
  var moved = false;
  Object.keys(all).forEach(function (k) {
    if (all[k] && all[k].rid === localId) {
      all[k].rid = serverId;
      moved = true;
    }
  });
  if (moved) _handoutUploadsSave(all);
  var q = window.PhotoQueue;
  if (q && typeof q.rekey === 'function') Promise.resolve(q.rekey(localId, serverId)).then(null, function () {});
}

// A new assessment's id became the server's: its handouts and links follow it.
/** @param {{ detail: { kind: string, cid: string, from: string, to: string } }} e */
export function _resAssessmentRekeyed(e) {
  var d = e && e.detail;
  if (!d || d.kind !== 'assessment' || !d.cid || !_isUuid(d.to)) return;
  var hit = _resStored(d.cid).rows.some(function (r) {
    return r.assessment_id === d.from;
  });
  if (hit) {
    var draft = _resDraft(d.cid);
    draft.rows.forEach(function (r) {
      if (r.assessment_id === d.from) r.assessment_id = d.to;
    });
    _resWrite(d.cid, draft);
  }
  var all = _handoutUploads();
  var moved = false;
  Object.keys(all).forEach(function (k) {
    if (all[k] && all[k].aid === d.from) {
      all[k].aid = d.to;
      moved = true;
    }
  });
  if (moved) _handoutUploadsSave(all);
}

/* A signed-in page opening: handout pages left waiting by an earlier visit go. */
export function _resumeHandoutUploads() {
  if (_signInWait) return void _signInWait.then(_resumeHandoutUploads); // not before start-up's re-check has answered
  if (_isDemoSession() || !_writesEnabled() || !Object.keys(_handoutUploads()).length) return;
  var q = _wireWorkQueue();
  if (q && typeof q.send === 'function') q.send();
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _resWrite,
  _resDraft,
  assessmentLinkCheck,
  _resTitle,
  _resLocalId,
  _resLive,
  assessmentResourcesOffered,
  _resRowOut,
  _resNextPosition,
  _resChanged,
  addAssessmentLink,
  addAssessmentHandout,
  removeAssessmentResource,
  refreshAssessmentResources,
  _handoutUploads,
  _handoutUploadsSave,
  _handoutStart,
  _handoutUploadByBatch,
  _handoutCommit,
  _onResourceWriteEvent,
  _resReadAfterWrite,
  _rekeyResource,
  _resAssessmentRekeyed,
  _resumeHandoutUploads,
});

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  getAssessmentResources: {
    get: () => getAssessmentResources,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (getAssessmentResources = value),
    configurable: true,
  },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  _resFind: { get: () => _resFind, set: value => (_resFind = value), configurable: true },
});
