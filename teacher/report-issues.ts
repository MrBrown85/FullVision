// @ts-check
/* report-issues.js — Issued reports: a fixed copy of every report at the
   moment it went home. Reprints use the copy, not later scores, and
   "changed since the last issue" compares each student's sheets with it.
   The record is the server row (report_issue and report_issue_student,
   migrations/20261020_report_issue.sql, through v2.createReportIssue and
   friends). This device keeps a copy too: the sheets' HTML in IndexedDB
   (too big for localStorage) and an index with each student's hash in
   localStorage, so the list is there before the server answers, Demo Mode
   works, and an issue the server never got is sent again the next time the
   class is listed (_rescue). An entry has serverId once the server has it.
   docs/DECISIONS.md "Report forms" 9; docs/report-forms-plan.md Phase 2. */
import { ClassCopies } from '../shared/class-copies.ts';
import { _tx } from './report-issue-pages.ts';

export const ReportIssues = (function () {
  'use strict';

  var MAX_PER_CLASS = 12;

  /* djb2, hex. Enough to tell "this student's sheets changed". The text of
     an element marked data-print-date (Missing Work's "As of" date) is left
     out, so a report is not changed just because it is printed another day.
     Each text's hash is kept: the Print dialog and the class fit hash the
     same reports again and again. */
  var _hashes: Map<string, string> = new Map();
  function hash(str: string | null | undefined) {
    str = String(str || '');
    var kept = _hashes.get(str);
    if (kept) return kept;
    var h = 5381;
    var s = str.replace(/(<[^>]*\sdata-print-date\b[^>]*>)[^<]*/g, '$1');
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    if (_hashes.size > 500) _hashes.clear();
    _hashes.set(str, (h >>> 0).toString(16));
    return _hashes.get(str) as string; // just set
  }

  function _readIndex(cid: string): import('../types/strict/L2-23').RiEntry[] {
    try {
      var raw = ClassCopies.get('report-issues', cid);
      var list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  }

  function _writeIndex(cid: string, list: import('../types/strict/L2-23').RiEntry[]) {
    try {
      ClassCopies.set('report-issues', cid, JSON.stringify(list));
    } catch (e) {
      /* the index is a convenience; the copy itself is in IndexedDB */
    }
  }

  function _v2(name: string) {
    return typeof window !== 'undefined' && window.v2 && typeof window.v2[name] === 'function' ? window.v2[name] : null;
  }
  function _isUuid(id: unknown) {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id || ''));
  }
  /* 'term-2' ↔ 2. Report periods are "Report N" on the page, so the id is
     always term-N; anything else counts as the first term. */
  function _termNumber(termId: string | null | undefined) {
    var m = /^term-(\d+)$/.exec(String(termId || ''));
    var n = m ? Number(m[1]) : 1;
    return n >= 1 && n <= 6 ? n : 1;
  }
  function _termId(n: number) {
    return 'term-' + n;
  }
  /* A server row (from list_report_issues) as an index entry. */
  function _entryFromRow(row: import('../types/strict/L2-23').RiRow): import('../types/strict/L2-23').RiEntry {
    return {
      id: row.id,
      serverId: row.id,
      cid: row.course_id,
      termId: _termId(row.term),
      termLabel: row.term_label || '',
      paper: row.paper || 'letter',
      issuedAt: row.issued_at,
      count: row.student_count || 0,
      hashes: row.hashes || {},
    };
  }
  function _byNewest(a: import('../types/strict/L2-23').RiEntry, b: import('../types/strict/L2-23').RiEntry) {
    return String(b.issuedAt || '').localeCompare(String(a.issuedAt || ''));
  }

  /* A copy's one idempotency key, made from its own id (issue-<time>-<random>, 13 letters), so the print, a retry,
     another tab and a reload all send the same key and the server keeps one copy. */
  function _keyOf(id: string) {
    const hex = Array.from(id.replace('issue-', ''), c => c.charCodeAt(0).toString(16).padStart(2, '0')).join('');
    return hex.padEnd(32, '0').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*$/, '$1-$2-$3-$4-$5');
  }

  /* A row the server made from this entry, though its answer never came back: same term, same sheets, same minutes.
     An older build's print sent a key it did not keep, so the key alone cannot tell. */
  function _isRowOf(row: import('../types/strict/L2-23').RiRow, e: import('../types/strict/L2-23').RiEntry) {
    return (
      _termId(row.term) === e.termId &&
      row.student_count === e.count &&
      !changedSince(e, row.hashes || {}).length &&
      Math.abs(Date.parse(row.issued_at) - Date.parse(e.issuedAt)) < 120000
    );
  }

  /* Sends one copy to the server and notes the answer in the index: resolves to what it noted, or null. A print takes
     the server's time. A copy sent later says how long ago it was printed, and keeps the printed date it has here. */
  async function _send(rec: import('../types/strict/L2-23').RiRecord, print?: { form: unknown }) {
    const create = _v2('createReportIssue');
    if (!create || !_isUuid(rec.cid)) return null;
    const res: import('../types/strict/L2-23').RiGetRes = await create({
      courseId: rec.cid,
      term: _termNumber(rec.termId),
      termLabel: rec.termLabel || null,
      paper: rec.paper,
      form: (print && print.form) || null,
      idempotencyKey: _keyOf(rec.id),
      madeMsAgo: print ? null : Date.now() - Date.parse(rec.issuedAt),
      students: rec.students.map(s => ({
        enrollmentId: s.sid,
        sheets: s.sheets,
        hash: rec.hashes[s.sid],
        html: s.html,
      })),
    }).catch(() => null);
    const row = res && res.data && res.data.id ? res.data : null;
    const noted: Partial<import('../types/strict/L2-23').RiEntry> = row ? { serverId: row.id } : {};
    if (row && print && row.issued_at) noted.issuedAt = row.issued_at;
    // Read by the server and never to be taken: a value it does not accept (a student no longer in the class) or too
    // large. Anything else (no network, signed out, busy) may pass another time, and so may a print without its form.
    const error = res && res.error;
    if (error && !print && (/^(22|23|54)/.test(error.code || '') || res.status === 413)) noted.refused = true;
    if (!row && !noted.refused) return null;
    _writeIndex(
      rec.cid,
      _readIndex(rec.cid)
        // A list read while the answer was on its way may have added this copy as the server's own line.
        .filter(e => !row || e.id === rec.id || e.serverId !== row.id)
        .map(e => (e.id === rec.id ? Object.assign(e, noted) : e)),
    );
    return noted;
  }

  /* Sends the copies the server never got, oldest first and one at a time, from the pages kept here. Only sync calls
     it, once the server has listed the class: that is what says the class is the signed-in teacher's. Quiet: only the
     sync dot shows it. */
  let _rescues: Promise<void> = Promise.resolve();
  function _rescue(cid: string) {
    _rescues = _rescues.then(async () => {
      for (const { id } of _readIndex(cid).reverse()) {
        // Read again each time: another tab may have sent it meanwhile.
        const entry = _readIndex(cid).find(e => e.id === id);
        if (!entry || entry.serverId || entry.refused) continue;
        const rec = (await load(id, cid)) as import('../types/strict/L2-23').RiRecord | null;
        if (rec) await _send(rec).catch(() => null); // one that cannot be read does not hold up the rest
      }
    });
  }

  /** Refresh the index from the server. Resolves true when it changed.
   *  With no server (Demo Mode, signed out, offline) the index stays.
   *  An issue the server has (serverId) but no longer lists was deleted
   *  elsewhere, so its copy goes here too; one made here that the server
   *  never got (no serverId) is kept, and sent again. */
  function sync(cid: string) {
    var list = _v2('listReportIssues');
    if (!list || !_isUuid(cid)) return Promise.resolve(false);
    // A copy that reaches the server after this list was asked for is not in it, and is not deleted.
    const asked = _readIndex(cid).map(e => e.serverId);
    return list(cid).then(
      function (res: import('../types/strict/L2-23').RiListRes | undefined) {
        if (!res || !Array.isArray(res.data)) return false;
        var local = _readIndex(cid);
        var before = JSON.stringify(local);
        var serverIds: Record<string, boolean> = {};
        var merged = res.data.map(function (row: import('../types/strict/L2-23').RiRow) {
          serverIds[row.id] = true;
          const mine = local.find(e => e.serverId === row.id) || local.find(e => !e.serverId && _isRowOf(row, e));
          if (mine) mine.serverId = row.id;
          return mine
            ? Object.assign(_entryFromRow(row), { id: mine.id, issuedAt: mine.issuedAt })
            : _entryFromRow(row);
        });
        var gone: string[] = [];
        local.forEach(function (e) {
          if (e.serverId && serverIds[e.serverId]) return;
          if (e.serverId && asked.includes(e.serverId)) gone.push(e.id);
          else merged.push(e);
        });
        merged.sort(_byNewest);
        _writeIndex(cid, merged);
        if (gone.length) {
          _tx('readwrite', function (store) {
            gone.forEach(function (id) {
              store.delete(id);
            });
            return true;
          }).catch(function () {
            /* no local copy to drop */
          });
        }
        _rescue(cid);
        return JSON.stringify(merged) !== before;
      },
      function () {
        return false;
      },
    );
  }

  /** Issues for a class, newest first; for one term when termId is given. */
  function list(cid: string, termId: string) {
    return _readIndex(cid).filter(function (e) {
      return !termId || e.termId === termId;
    });
  }

  function latest(cid: string, termId: string) {
    return list(cid, termId)[0] || null;
  }

  /** Each student's hash in their own newest copy this term: { sid: hash }.
   *  A "Changed since the last print" copy holds only some students; the
   *  others are compared with the copy they were last printed in. */
  function printedHashes(cid: string, termId: string) {
    var out: Record<string, string | undefined> = {};
    list(cid, termId).forEach(function (e) {
      Object.keys(e.hashes || {}).forEach(function (sid) {
        if (!(sid in out)) out[sid] = e.hashes[sid];
      });
    });
    return out;
  }

  /** Students whose sheets differ from an issue: ids whose hash changed or
   *  who were not in it. `hashes` is { sid: hash } for the sheets now. */
  function changedSince(
    entry: { hashes: Record<string, string | undefined> } | null | undefined,
    hashes: Record<string, string | undefined>,
  ) {
    if (!entry || !entry.hashes) return Object.keys(hashes || {});
    return Object.keys(hashes || {}).filter(function (sid) {
      return entry.hashes[sid] !== hashes[sid];
    });
  }

  /** Saves a copy. `students` is [{ sid, name, sheets, html }]; `form` is
   *  the form they were laid out with. Resolves to { entry, stored, server }:
   *  stored is false when IndexedDB refused and only the index (with the
   *  hashes) could be kept here; server is true once the server has the
   *  issue (entry.serverId is set), false with no server or when it could
   *  not be reached. The device copy is written first either way. */
  function issue(opts: import('../types/strict/L2-23').RiIssueOpts) {
    var now = new Date();
    var id = 'issue-' + now.getTime().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
    var hashes: Record<string, string | undefined> = {};
    opts.students.forEach(function (s) {
      hashes[s.sid] = hash(s.html);
    });
    var entry: import('../types/strict/L2-23').RiEntry = {
      id: id,
      cid: opts.cid,
      termId: opts.termId,
      termLabel: opts.termLabel || '',
      paper: opts.paper || 'letter',
      issuedAt: now.toISOString(),
      count: opts.students.length,
      hashes: hashes,
    };
    const record = Object.assign({}, entry, {
      students: opts.students.map(function (s) {
        return { sid: s.sid, name: s.name, sheets: s.sheets, html: s.html };
      }),
    });
    var index = [entry].concat(_readIndex(opts.cid));
    // Only the newest copies stay in IndexedDB. An entry the server has
    // stays in the index (load() fetches it); one it does not is gone.
    var evicted = index.slice(MAX_PER_CLASS);
    index = index.slice(0, MAX_PER_CLASS).concat(
      evicted.filter(function (e) {
        return !!e.serverId;
      }),
    );
    _writeIndex(opts.cid, index);
    var local = _tx('readwrite', function (store) {
      store.put(record);
      evicted.forEach(function (old) {
        store.delete(old.id);
      });
      return true;
    })
      .then(function () {
        return true;
      })
      .catch(function () {
        return false;
      });
    const remote = _send(record, { form: opts.form }).then(noted => !!Object.assign(entry, noted).serverId);
    return Promise.all([local, remote]).then(function (r) {
      return { entry: entry, stored: r[0], server: r[1] };
    });
  }

  /** The full copy, with each student's sheets, or null. The device copy
   *  answers first; an issue the server has (its index entry names the
   *  serverId, found through cid) is fetched when it is not here, and kept
   *  here for next time. A row from the server has no student names. */
  function load(id: string, cid: string) {
    return _tx('readonly', function (store) {
      return store.get(id);
    })
      .catch(function () {
        return null;
      })
      .then(function (rec) {
        if (rec) return rec;
        var entry = cid
          ? _readIndex(cid).find(function (e) {
              return e.id === id || e.serverId === id;
            })
          : null;
        var get = _v2('getReportIssue');
        if (!entry || !entry.serverId || !get) return null;
        return get(entry.serverId).then(
          function (res: import('../types/strict/L2-23').RiGetRes | undefined) {
            var row = res && res.data && res.data.id ? res.data : null;
            if (!row) return null;
            var full = Object.assign({}, entry, {
              students: (row.students || []).map(function (s: { enrollment_id: string; sheets: number; html: string }) {
                return { sid: s.enrollment_id, name: '', sheets: s.sheets, html: s.html };
              }),
            });
            _tx('readwrite', function (store) {
              store.put(full);
              return true;
            }).catch(function () {
              /* shown from memory this time */
            });
            return full;
          },
          function () {
            return null;
          },
        );
      });
  }

  function remove(cid: string, id: string) {
    var entry = _readIndex(cid).find(function (e) {
      return e.id === id;
    });
    _writeIndex(
      cid,
      _readIndex(cid).filter(function (e) {
        return e.id !== id;
      }),
    );
    var del = _v2('deleteReportIssue');
    if (entry && entry.serverId && del) del(entry.serverId);
    return _tx('readwrite', function (store) {
      store.delete(id);
      return true;
    }).catch(function () {
      return false;
    });
  }

  /** "Printed Oct 20, 3:40 p.m."; the year is added when it is not this year. */
  function label(entry: { issuedAt?: string } | null | undefined, now?: string | number | Date) {
    if (!entry || !entry.issuedAt) return '';
    var d = new Date(entry.issuedAt);
    var ref = now ? new Date(now) : new Date();
    var opts: Intl.DateTimeFormatOptions = {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    };
    if (d.getFullYear() !== ref.getFullYear()) opts.year = 'numeric';
    return 'Printed ' + d.toLocaleString('en-CA', opts);
  }

  return {
    hash: hash,
    sync: sync,
    list: list,
    latest: latest,
    changedSince: changedSince,
    printedHashes: printedHashes,
    issue: issue,
    load: load,
    remove: remove,
    label: label,
  };
})();

window.ReportIssues = ReportIssues; // bridge until the classic files that read it import it
