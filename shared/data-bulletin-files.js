// @ts-check
/* data-bulletin-files.js — Edit changes everything about a sent bulletin
   (Colin, Dec 9 2026: "do all 9 things"): its kind, and its files. Part of
   the Bulletins data layer (shared/data-bulletins.js, loaded first); the
   desktop's Edit (teacher/page-bulletins.js) and the phone's
   (teacher-mobile/bulletins-edit.js) save through saveBulletinChanges.

   Server (migrations/2026121001_bulletin_kind_and_files.sql): edit_bulletin
   takes kind; add_bulletin_file puts a new file on a posted bulletin, whose
   pages go up as a post's do (_bltUploadFiles) and finish_bulletin_file
   makes it ready (students see it only then); remove_bulletin_file deletes
   one file and queues its pages. A swap is an add, then a remove, so a
   bulletin with one photo and no words is never left empty between them.
   A file needs a connection, as a post with a file does. Demo Mode keeps the
   change on this device. */

import { BULLETIN_GENERAL, _bltMessage } from './bulletins-refusals.js';
import { _bltDataUrl, _bltDemoLoad, _bltDemoRead, _bltDemoSave } from './data-bulletins-demo.js';

/**
 * What an edit sends: only what changed. A change of kind carries what the
 * kind needs: an announcement is not pinned and links no assessment; a
 * reminder is pinned (its date and its assessment, if chosen, go with it).
 * Pure.
 * @param {{ kind: string, body: string, linkOn: boolean, linkUrl: string, linkTitle: string, until: string, assessmentId: string, reactions: boolean }} d
 * @param {any} b the bulletin as it is
 */
export function bulletinEditPatch(d, b) {
  /** @type {Record<string, any>} */
  const patch = {};
  const body = String(d.body || '').trim();
  if (body !== String(b.body || '').trim()) patch.body = body;
  const link = d.linkOn ? String(d.linkUrl || '').trim() : '';
  if (link !== (b.link_url || '')) patch.link_url = link || null;
  const title = d.linkOn ? String(d.linkTitle || '').trim() : '';
  if (link && title !== (b.link_title || '')) patch.link_title = title || null;
  const kind = d.kind === 'reminder' ? 'reminder' : 'announcement';
  if (kind !== b.kind) {
    patch.kind = kind;
    if (kind === 'announcement') Object.assign(patch, { pinned: false, pinned_until: null, assessment_id: null });
    else {
      patch.pinned = true;
      if (d.until) patch.pinned_until = d.until;
      if (d.assessmentId) patch.assessment_id = d.assessmentId;
    }
  } else if (kind === 'reminder') {
    if (b.pinned && (d.until || '') !== (b.pinned_until || '')) patch.pinned_until = d.until || null;
    if ((d.assessmentId || '') !== (b.assessment_id || '')) patch.assessment_id = d.assessmentId || null;
  }
  if (!!d.reactions !== (b.reactions_on === true)) patch.reactions_on = !!d.reactions;
  return patch;
}

/** @typedef {{ kind: string, title: string, pages: { blob: Blob, thumb?: Blob }[] }} BulletinNewFile */

/**
 * A new file on a sent bulletin: started on the server, its pages up, then
 * finished. One that does not go up is taken off again.
 * @param {string} cid @param {string} id @param {BulletinNewFile} file
 * @returns {Promise<BulletinWriteResult>}
 */
export function addBulletinFile(cid, id, file) {
  if (!cid || !id || !file || !file.pages || !file.pages.length)
    return Promise.resolve({ ok: false, message: 'That file could not be added.' });
  if (_isDemoSession()) return _bltDemoAddFile(cid, id, file);
  if (!_bltOnServer(cid) || !_isUuid(id)) return Promise.resolve({ ok: false, message: 'That bulletin is not there.' });
  const key = _newEntryId();
  const meta = {
    kind: file.kind === 'pdf' ? 'pdf' : 'photo',
    title: String(file.title || '').slice(0, BULLETIN_NAME_MAX),
    pages: file.pages.length,
  };
  _bltWriteBegan(cid);
  return Promise.resolve(
    _writeRpc('add_bulletin_file', { p_bulletin_id: id, p_file: meta, p_idempotency_key: key }, { entryId: key }),
  )
    .then(function (res) {
      if (res && res.error) return { ok: false, message: _bltMessage(res.error, 'add_bulletin_file') };
      const data = _rpcObject(res && res.data);
      const made =
        data &&
        data.bulletin &&
        (data.bulletin.files || []).filter(function (/** @type {any} */ f) {
          return f && String(f.id) === String(data.file_id);
        })[0];
      if (!made) return { ok: false, message: BULLETIN_GENERAL };
      return _bltUploadFiles(cid, { files: [made] }, [file]).then(function (out) {
        if (out.ok && out.bulletin) _bltPlace(cid, out.bulletin);
        // Not up: its row goes now rather than in two hours.
        if (!out.ok)
          _writeRpc('remove_bulletin_file', { p_bulletin_file_id: made.id, p_idempotency_key: _newEntryId() });
        return out.ok ? { ok: true } : { ok: false, message: out.message || BULLETIN_GENERAL };
      });
    })
    .then(null, function () {
      return { ok: false, message: BULLETIN_GENERAL };
    })
    .then(function (/** @type {BulletinWriteResult} */ out) {
      _bltWriteBegan(cid);
      _bltChanged(cid);
      refreshBulletins(cid, { force: true });
      return out;
    });
}

/**
 * Take one file off a sent bulletin. It goes from the screen at once; a
 * refusal brings it back.
 * @param {string} cid @param {string} id @param {string} fileId
 * @returns {Promise<BulletinWriteResult>}
 */
export function removeBulletinFile(cid, id, fileId) {
  if (!cid || !id || !fileId) return Promise.resolve({ ok: false, message: 'That file is not there.' });
  if (_isDemoSession()) return _bltDemoRemoveFile(cid, id, fileId);
  if (!_bltOnServer(cid) || !_isUuid(fileId)) return Promise.resolve({ ok: false, message: 'That file is not there.' });
  const mem = _bltMemory(cid);
  const before = mem.list;
  mem.list = mem.list.map(function (b) {
    if (b.id !== id) return b;
    return Object.assign({}, b, {
      files: b.files.filter(function (f) {
        return f.id !== fileId;
      }),
    });
  });
  _bltWriteBegan(cid);
  _bltChanged(cid);
  const key = _newEntryId();
  return Promise.resolve(
    _writeRpc('remove_bulletin_file', { p_bulletin_file_id: fileId, p_idempotency_key: key }, { entryId: key }),
  )
    .then(function (res) {
      // Already gone (dropped, or an earlier try got through): it is off, as asked.
      if (res && res.error && String(res.error.code || '') === 'P0002') return { ok: true };
      if (res && res.error) {
        mem.list = before;
        return { ok: false, message: _bltMessage(res.error, 'remove_bulletin_file') };
      }
      const data = _rpcObject(res && res.data);
      if (data && data.bulletin) _bltPlace(cid, data.bulletin);
      return { ok: true };
    })
    .then(null, function () {
      mem.list = before;
      return { ok: false, message: BULLETIN_GENERAL };
    })
    .then(function (/** @type {BulletinWriteResult} */ out) {
      _bltWriteBegan(cid);
      _bltChanged(cid);
      refreshBulletins(cid, { force: true });
      return out;
    });
}

/**
 * Edit's Save: the words and settings, then each new file, then each file
 * taken off, stopping at the first that is refused. A file needs a
 * connection: with none, nothing is sent and the edit stays in the box.
 * @param {string} cid @param {string} id @param {Record<string, any>} patch
 * @param {BulletinNewFile[]} adds @param {string[]} removes file ids
 * @returns {Promise<BulletinWriteResult & { offline?: boolean }>}
 */
export function saveBulletinChanges(cid, id, patch, adds, removes) {
  const files = (adds || []).length + (removes || []).length > 0;
  if (files && !_isDemoSession() && globalThis.navigator && navigator.onLine === false)
    return Promise.resolve({
      ok: false,
      offline: true,
      message: 'A file needs a connection. Your changes are kept; save them when you are back online.',
    });
  /** @type {(() => Promise<BulletinWriteResult>)[]} */
  const steps = [];
  if (Object.keys(patch || {}).length) steps.push(() => editBulletin(cid, id, patch));
  (adds || []).forEach(f => steps.push(() => addBulletinFile(cid, id, f)));
  (removes || []).forEach(fid => steps.push(() => removeBulletinFile(cid, id, fid)));
  return steps.reduce(
    (chain, step) => chain.then(out => (out.ok ? step() : out)),
    Promise.resolve(/** @type {BulletinWriteResult} */ ({ ok: true })),
  );
}

/* ── Demo Mode: kept on this device ─────────────────────────────────────── */

/** @param {string} cid @param {string} id @param {(row: any) => string} change a refusal's sentence, or '' */
export function _bltDemoFiles(cid, id, change) {
  const store = _bltDemoLoad(cid);
  const row = store.bulletins.filter(function (b) {
    return b.id === id;
  })[0];
  if (!row) return { ok: false, message: 'That bulletin is not there.' };
  row.files = Array.isArray(row.files) ? row.files : [];
  const said = change(row);
  if (said) return { ok: false, message: said };
  row.edited_at = row.updated_at = new Date().toISOString();
  _bltDemoSave(cid, store);
  _bltDemoRead(cid);
  _bltChanged(cid);
  return { ok: true };
}

/** @param {string} cid @param {string} id @param {BulletinNewFile} file @returns {Promise<BulletinWriteResult>} */
export function _bltDemoAddFile(cid, id, file) {
  return Promise.all(file.pages.map(p => _bltDataUrl(p.thumb || p.blob))).then(pictures =>
    _bltDemoFiles(cid, id, function (row) {
      const pages = row.files.reduce(
        (/** @type {number} */ n, /** @type {any} */ f) => n + (Number(f.page_count) || 1),
        0,
      );
      if (pages + file.pages.length > BULLETIN_PAGES_MAX)
        return 'A bulletin can hold up to ' + BULLETIN_PAGES_MAX + ' pages in all.';
      row.files.push({
        id: _newEntryId(),
        kind: file.kind === 'pdf' ? 'pdf' : 'photo',
        title: String(file.title || (file.kind === 'pdf' ? 'PDF' : 'Photo')).slice(0, BULLETIN_NAME_MAX),
        page_count: file.pages.length,
        bytes: file.pages.reduce((n, p) => n + (p.blob && p.blob.size ? p.blob.size : 0), 0),
        status: 'ready',
        position:
          row.files.reduce((/** @type {number} */ n, /** @type {any} */ f) => Math.max(n, Number(f.position) || 0), 0) +
          1,
        paths: pictures.filter(Boolean),
      });
      return '';
    }),
  );
}

/** @param {string} cid @param {string} id @param {string} fileId @returns {Promise<BulletinWriteResult>} */
export function _bltDemoRemoveFile(cid, id, fileId) {
  return Promise.resolve(
    _bltDemoFiles(cid, id, function (row) {
      const rest = row.files.filter((/** @type {any} */ f) => f.id !== fileId);
      if (rest.length === row.files.length) return 'That file is not there.';
      if (!rest.length && !String(row.body || '').trim() && !row.link_url)
        return 'Write something, add a link or add a file.';
      row.files = rest;
      return '';
    }),
  );
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  bulletinEditPatch,
  addBulletinFile,
  removeBulletinFile,
  saveBulletinChanges,
  _bltDemoFiles,
  _bltDemoAddFile,
  _bltDemoRemoveFile,
});
