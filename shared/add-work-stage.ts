// @ts-check
/* ── add-work-stage.js — Add Work for the Class: the staging model and the run ──
   Moved out of teacher/add-work-class.js (the screen) on 2026-11-17 so the
   screen has room for later slices. No HTML and no DOM here: the model is
   handed pages, however they arrived (a file chosen, Split the Scan, a
   folder matched by name), and answers the writes to run; run() makes them
   one at a time through the data layer's calls, passed in.

   AddWorkStage.stage(list)          the model (see below).
   AddWorkStage.run(stage, api, opts) the writes, each awaited in turn. */
export type WorkPage = import('../types/strict/L0-05').WorkPage;
export type StagedPiece = import('../types/strict/L0-05').StagedPiece;
export type StagedRow = import('../types/strict/L0-05').StagedRow;
export type StageWrite = import('../types/strict/L0-05').StageWrite;
export type StagePlaced = import('../types/strict/L0-05').StagePlaced;
export type StageMoved = import('../types/strict/L0-05').StageMoved;
export type StageWriteStudent = import('../types/strict/L0-05').StageWriteStudent;
export type StageAnswer = import('../types/strict/L0-05').StageAnswer;
export type StageApi = import('../types/strict/L0-05').StageApi;
export type StageRunOpts = import('../types/strict/L0-05').StageRunOpts;
export type StageRunOut = import('../types/strict/L0-05').StageRunOut;
export type StageListed = import('../types/strict/L0-05').StageListed;

export const AddWorkStage = (function () {
  'use strict';

  function _maxPages() {
    return 30;
  }

  /* ── The staging model ─────────────────────────────────────────
     stage(list): list is [{ id, had }] in roster order, had 'none' (nothing
     in), 'work' (photos or links in) or 'paper' (handed in on paper).

     A row: { sid, had, pieces: [{ id, from, pages }], choice, onPaper, note }.
     choice: for had 'work', 'add' (the default), 'replace' or 'skip'; for
     had 'paper', 'replace' (the default) or 'skip'; null for had 'none',
     or when the student must be decided again (work came in meanwhile). */
  let _pieceSeq = 0;

  function _defaultChoice(had: string) {
    return had === 'work' ? 'add' : had === 'paper' ? 'replace' : null;
  }

  function _choices(had: string) {
    return had === 'work' ? ['add', 'replace', 'skip'] : had === 'paper' ? ['replace', 'skip'] : [];
  }

  // Each page a copy, named by where it sits: no file name is kept.
  function _renamed(pages: WorkPage[] | undefined, from: number) {
    return (pages || []).map(function (p, i) {
      const copy = Object.assign({}, p);
      copy.name = 'page-' + (from + i + 1) + '.jpg';
      return copy;
    });
  }

  function _pageCount(row: StagedRow) {
    return row.pieces.reduce(function (n: number, piece: StagedPiece) {
      return n + piece.pages.length;
    }, 0);
  }

  function stage(list: StageListed[] | undefined) {
    const rows: StagedRow[] = [];
    const byId: Record<string, StagedRow> = {};
    (list || []).forEach(function (st) {
      if (!st || !st.id || byId[st.id]) return;
      const had = st.had === 'work' || st.had === 'paper' ? st.had : 'none';
      const row = { sid: st.id, had: had, pieces: [], choice: _defaultChoice(had), onPaper: false, note: '' };
      rows.push(row);
      byId[st.id] = row;
    });

    function row(sid: string) {
      return byId[sid] || null;
    }

    function _settle(r: StagedRow) {
      if (!r.pieces.length) r.choice = _defaultChoice(r.had);
    }

    /* A piece ({ from, pages }) placed on a student, after what waits there.
       → { ok: true, piece } or { ok: false, reason: 'not_found' | 'empty'
       | 'too_many_pages' }. */
    function place(sid: string, given: { from?: string; pages?: WorkPage[] }): StagePlaced {
      const r = row(sid);
      if (!r) return { ok: false, reason: 'not_found' };
      const pages = (given && given.pages) || [];
      if (!pages.length) return { ok: false, reason: 'empty' };
      if (_pageCount(r) + pages.length > _maxPages()) return { ok: false, reason: 'too_many_pages' };
      const piece = { id: 'p' + ++_pieceSeq, from: String((given && given.from) || ''), pages: _renamed(pages, 0) };
      if (!r.pieces.length) r.choice = _defaultChoice(r.had);
      r.pieces.push(piece);
      r.onPaper = false;
      r.note = '';
      return { ok: true, piece: piece };
    }

    function _find(sid: string, pid: string) {
      const r = row(sid);
      if (!r) return -1;
      for (let i = 0; i < r.pieces.length; i++) if (r.pieces[i].id === pid) return i;
      return -1;
    }

    /* One piece (pid), or every piece, from one student to another, after
       what waits there. → { ok, moved: [pieces] } or { ok: false, reason }. */
    function move(fromSid: string, toSid: string, pid: string): StageMoved {
      const from = row(fromSid);
      const to = row(toSid);
      if (!from || !to) return { ok: false, reason: 'not_found' };
      if (from === to) return { ok: false, reason: 'same' };
      const moving = pid
        ? from.pieces.filter(function (p) {
            return p.id === pid;
          })
        : from.pieces.slice();
      if (!moving.length) return { ok: false, reason: 'empty' };
      const n = moving.reduce(function (k, p) {
        return k + p.pages.length;
      }, 0);
      if (_pageCount(to) + n > _maxPages()) return { ok: false, reason: 'too_many_pages' };
      from.pieces = from.pieces.filter(function (p) {
        return moving.indexOf(p) < 0;
      });
      if (!to.pieces.length) to.choice = _defaultChoice(to.had);
      to.pieces = to.pieces.concat(moving);
      to.onPaper = false;
      from.note = '';
      to.note = '';
      _settle(from);
      return { ok: true, moved: moving };
    }

    /* One piece, or all of a student's, taken off. → the pieces taken. */
    function takeOff(sid: string, pid?: string) {
      const r = row(sid);
      if (!r) return [];
      const at = pid ? _find(sid, pid) : -1;
      const gone = pid ? (at < 0 ? [] : r.pieces.splice(at, 1)) : r.pieces.splice(0, r.pieces.length);
      if (gone.length) r.note = '';
      _settle(r);
      return gone;
    }

    function choose(sid: string, choice: string | null) {
      const r = row(sid);
      if (!r) return false;
      if (choice !== null && _choices(r.had).indexOf(choice) < 0) return false;
      r.choice = choice;
      r.note = '';
      return true;
    }

    // On Paper: only a student with nothing in and nothing placed.
    function setOnPaper(sid: string, on: boolean) {
      const r = row(sid);
      if (!r) return false;
      if (on && (r.had !== 'none' || r.pieces.length)) return false;
      r.onPaper = !!on;
      return true;
    }

    // What is in for the student now (an answer from the data layer).
    function setHad(sid: string, had: string, choice: string | null) {
      const r = row(sid);
      if (!r) return;
      r.had = had === 'work' || had === 'paper' ? had : 'none';
      r.choice = choice === undefined ? _defaultChoice(r.had) : choice;
      if (r.had !== 'none') r.onPaper = false;
    }

    function note(sid: string, text: unknown) {
      const r = row(sid);
      if (r) r.note = String(text || '');
    }

    // The student leaves the page (no longer in the class). → their pieces.
    function drop(sid: string) {
      const r = row(sid);
      if (!r) return [];
      rows.splice(rows.indexOf(r), 1);
      delete byId[sid];
      return r.pieces;
    }

    function _ready(r: StagedRow) {
      if (r.onPaper) return true;
      if (!r.pieces.length) return false;
      return r.had === 'none' || r.choice === 'add' || r.choice === 'replace';
    }
    function _decide(r: StagedRow) {
      return r.pieces.length > 0 && r.had !== 'none' && !r.choice;
    }

    function counts() {
      const out = { ready: 0, decide: 0, notIn: 0, files: 0, pages: 0, paper: 0, replace: 0 };
      rows.forEach(function (r) {
        out.files += r.pieces.length;
        out.pages += _pageCount(r);
        if (_ready(r)) out.ready++;
        if (r.onPaper) out.paper++;
        if (_decide(r)) out.decide++;
        if (r.pieces.length && r.had !== 'none' && r.choice === 'replace') out.replace++;
        if (r.had === 'none' && !r.pieces.length && !r.onPaper) out.notIn++;
      });
      return out;
    }

    function buttonLabel() {
      const n = counts().ready;
      return 'Add Work for ' + n + (n === 1 ? ' Student' : ' Students');
    }

    // "N ready to add · M to decide · K students with nothing to add stay Not In"
    function footerText() {
      const c = counts();
      const parts = [];
      if (c.ready) parts.push(c.ready + ' ready to add');
      if (c.decide) parts.push(c.decide + ' to decide');
      if (c.notIn)
        parts.push(
          c.notIn === 1
            ? '1 student with nothing to add stays Not In'
            : c.notIn + ' students with nothing to add stay Not In',
        );
      return parts.join(' · ');
    }

    /* The writes, in roster order: one per student with pages, then one
       for the On Paper students. Each student's pages are numbered in
       order across their pieces. */
    function writes() {
      const out: StageWrite[] = [];
      const paper: string[] = [];
      rows.forEach(function (r) {
        if (r.onPaper) paper.push(r.sid);
        if (!_ready(r) || !r.pieces.length) return;
        let pages: WorkPage[] = [];
        // The pieces in this write: only these leave the student when it is added.
        const ids = r.pieces.map(function (piece) {
          pages = pages.concat(_renamed(piece.pages, pages.length));
          return piece.id;
        });
        const w: StageWriteStudent = { kind: 'replace', sid: r.sid, pages: pages, pieces: ids };
        if (r.had === 'none' || r.choice === 'add') {
          w.kind = 'add';
          w.mode = r.had === 'none' ? 'new' : 'add';
        }
        out.push(w);
      });
      if (paper.length) out.push({ kind: 'paper', sids: paper });
      return out;
    }

    return {
      rows: function () {
        return rows.slice();
      },
      row: row,
      choices: function (sid: string) {
        const r = row(sid);
        return r ? _choices(r.had) : [];
      },
      place: place,
      move: move,
      takeOff: takeOff,
      choose: choose,
      setOnPaper: setOnPaper,
      setHad: setHad,
      note: note,
      drop: drop,
      counts: counts,
      buttonLabel: buttonLabel,
      footerText: footerText,
      writes: writes,
    };
  }

  function _say(res: StageAnswer) {
    return window.AddWorkFiles ? AddWorkFiles.answer(res) : "The photos couldn't be kept. Try again.";
  }

  /* The run: each write awaited in turn. api: { add(sid, pages, mode),
     replace(sid, pages), paper(sids) }, each a Promise of the data layer's
     answer. opts.alive() is asked before each write and each answer is
     used (false: the page closed, stop and change nothing more);
     opts.progress(done, total) before each student; opts.release(pieces)
     for pieces that leave the page. → Promise of { added, paper, stopped,
     said, closed }: `added` the students whose pages were added, `paper`
     those set to Handed in on paper; `stopped` is 'class_full' or 'storage_full' when the run
     stopped there, `said` its words (once). */
  function run(
    s: import('../types/strict/L0-05').StageRunTarget,
    api: StageApi,
    opts: StageRunOpts,
  ): Promise<StageRunOut> {
    opts = opts || {};
    const alive =
      opts.alive ||
      function () {
        return true;
      };
    const release = opts.release || function () {};
    const list = s.writes();
    const total = list.reduce(function (n, w) {
      return n + (w.kind === 'paper' ? w.sids.length : 1);
    }, 0);
    const out: StageRunOut = { added: 0, paper: 0, stopped: null, said: '', closed: false, total: total };
    let done = 0;
    let at = 0;

    function answerOf(p: () => Promise<StageAnswer | null | undefined> | StageAnswer | null | undefined) {
      return Promise.resolve()
        .then(p)
        .then(null, function () {
          return { result: 'store_failed' };
        })
        .then(function (res) {
          return res || { result: 'store_failed' };
        });
    }

    function student(w: StageWriteStudent, res: StageAnswer) {
      const r = res.result;
      const sub = res.submission || null;
      if (r === 'sent') {
        // Only the pieces that were written: one placed since stays, waiting.
        let gone: StagedPiece[] = [];
        (w.pieces || []).forEach(function (pid) {
          gone = gone.concat(s.takeOff(w.sid, pid));
        });
        release(gone);
        s.setHad(w.sid, 'work');
        out.added++;
        return;
      }
      if (r === 'already_sent' || r === 'on_paper') {
        s.setHad(w.sid, r === 'on_paper' || (sub && sub.on_paper) ? 'paper' : 'work', null);
        s.note(w.sid, _say(res));
        return;
      }
      if (r === 'nothing_sent') {
        s.setHad(w.sid, 'none');
        s.note(w.sid, _say(res));
        return;
      }
      if (r === 'not_found') {
        release(s.drop(w.sid));
        return;
      }
      if (r === 'class_full' || r === 'storage_full') {
        out.stopped = r;
        out.said = _say(res);
        return;
      }
      s.note(w.sid, _say(res));
    }

    function paper(w: import('../types/strict/L0-05').StageWritePaper, res: StageAnswer) {
      if (res.result !== 'sent') {
        if (res.result === 'class_full' || res.result === 'storage_full') out.stopped = res.result;
        out.said = _say(res);
        return;
      }
      const made: Record<string, boolean> = {};
      (res.submissions || []).forEach(function (sub) {
        if (sub && sub.enrollment_id) made[sub.enrollment_id] = true;
      });
      w.sids.forEach(function (sid) {
        s.setOnPaper(sid, false);
        // A student not marked had work in by then.
        s.setHad(sid, made[sid] ? 'paper' : 'work');
      });
      out.paper += typeof res.marked === 'number' ? res.marked : Object.keys(made).length;
    }

    function next(): Promise<StageRunOut> {
      if (!alive()) {
        out.closed = true;
        return Promise.resolve(out);
      }
      if (out.stopped || at >= list.length) return Promise.resolve(out);
      const w = list[at++];
      if (opts.progress) opts.progress(Math.min(done + 1, total), total);
      const call =
        w.kind === 'paper'
          ? function () {
              return api.paper((w as import('../types/strict/L0-05').StageWritePaper).sids);
            }
          : w.kind === 'replace'
            ? function () {
                return api.replace((w as StageWriteStudent).sid, (w as StageWriteStudent).pages);
              }
            : function () {
                return api.add(
                  (w as StageWriteStudent).sid,
                  (w as StageWriteStudent).pages,
                  (w as StageWriteStudent).mode,
                );
              };
      return answerOf(call).then(function (res) {
        if (!alive()) {
          out.closed = true;
          return out;
        }
        if (w.kind === 'paper') {
          done += w.sids.length;
          paper(w, res);
        } else {
          done++;
          student(w, res);
        }
        return next();
      });
    }
    return next();
  }

  return { stage: stage, run: run };
})();

window.AddWorkStage = AddWorkStage; // bridge until the classic files that read it import it
