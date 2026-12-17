// @ts-check
/* ── add-work-split-stickers.js — Split the Scan: stickers name pieces (B4) ──
   A student sticks one of their stickers (teacher/scan-labels.js) on the
   first page of a paper. When Split the Scan has cut the pile, each piece's
   first page is read here, on this computer (ScanLabelRead, jsQR), and a
   sticker that reads cleanly names its piece. Pieces are still cut by Pages
   per Student, never by where stickers are: a sticker on a page that is not
   a piece's first page names no one.

   Only when the class has sticker codes: listScanLabels is asked once when
   the scan opens (for each class, with two classes on). Refused or empty,
   nothing is read, jsQR is never fetched and nothing is said.

   In the background: piece by piece, every kept page (a later page can
   show a wrong cut), each picture once (a page turned by hand is a new
   picture and is read again), as many pages at once as the reader has
   workers (ScanLabelRead.lanes()), in background workers, so typing stays
   live. Answers are taken in page order: a page's answer is used only once
   every page before it has its answer, whichever finished first. Match the Named Pieces never waits,
   so a piece is named by its sticker only once every one of its kept pages
   has been read; until then it says "Reading this piece's pages…" and has
   no name. A typed name never waits.

   A wrong cut: a later page of a piece carries any sticker but the piece's
   own student's (another listed student's, live or retired; another
   class's; a student no longer on the list). The piece is not named by its
   sticker (a typed name stays) and says which page. A student's own
   sticker on more of their pages, an old sheet's included, is fine, and is
   not "twice": only the same code on two pieces' first pages is.

   What a read does (ScanLabelRead.resolve over the pieces' first pages,
   worked out again at every draw, so it follows the cuts):
   - names the piece, kept against the page it was read from (review rule
     5): a moved cut un-names it and moving back names it again;
   - never replaces a name the teacher typed, nor a box they emptied
     (unless they press Use Sticker);
   - never names a student typed on another piece: shown on both;
   - twice, retired, another class's, a student no longer in the class:
     shown on the piece, never taken;
   - a sticker read upside down marks its page through
     AddWorkSplitTurn.finders ("Upside down?"); nothing is turned.

   Nothing is sent but listScanLabels, and no code, page or name is logged.

   AddWorkSplitStickers.start(s, ctx)   once the pieces are cut.
   AddWorkSplitStickers.sync(s, ctx)    at every draw (pure, then reads on).
   AddWorkSplitStickers.html(s)         the line under the tally.
   AddWorkSplitStickers.cardHtml(s, p, ctx)  what a piece's sticker says.
   AddWorkSplitStickers.click(s, what, btn, ctx)  Use Sticker.
   AddWorkSplitStickers.line(s)         the line's words.
   AddWorkSplitStickers.configure({ list, read, lanes })  seams for tests. */
import { esc } from '../shared/html.js';

export const AddWorkSplitStickers = (function () {
  'use strict';

  /** @typedef {import('../types/strict/L1-10').StickerRead} StickerRead */
  /** @typedef {import('../types/strict/L1-10').StickerLabel} StickerLabel */
  /** @typedef {import('../types/strict/L1-10').StickerResolved} StickerResolved */

  var W = /** @type {any} */ (window);
  /** @param {string} cid */
  function _defaultList(cid) {
    return W.listScanLabels(cid);
  }
  /** @param {object} picture @param {AbortSignal} [signal] */
  function _defaultRead(picture, signal) {
    return W.ScanLabelRead.read(picture, { signal: signal });
  }
  // A sticker on a page that is not of these classes, or of a student no longer on the list.
  var OTHER = '?';
  /** @type {(cid: string) => Promise<import('../types/strict/L1-10').StickerListAnswer | null>} */
  var _list = _defaultList;
  /** @type {(picture: object, signal?: AbortSignal) => Promise<StickerRead | null>} */
  var _read = _defaultRead;
  /** @type {number | null} how many pages are read at once (tests); null: the reader's own lanes() */
  var _lanes = null;
  // Each picture read: picture → { code, upsideDown, turn } or null. Pictures are let go with the scan.
  /** @type {WeakMap<object, StickerRead | null>} */
  var _seen = new WeakMap();

  // A sticker read upside down says its page is: only that page, never turned.
  /** @param {AwsPage} page */
  function _finder(page) {
    var r = page && typeof page === 'object' ? _seen.get(page) : null;
    return Promise.resolve(r && r.turn === 180 ? true : null);
  }
  function _addFinder() {
    var T = W.AddWorkSplitTurn;
    if (T && T.finders.indexOf(_finder) < 0) T.finders.push(_finder);
  }
  _addFinder();

  /** @param {AwsState} s @param {AwsCtx} ctx @param {AwsModel} m */
  function _alive(s, ctx, m) {
    return ctx.state() === s && s.m === m && !!s.stk && !!s.stk.labels;
  }

  /** @param {AwsState} s @param {AwsCtx} ctx */
  function start(s, ctx) {
    if (!s || !s.m || !W.ScanLabelRead) return Promise.resolve(false);
    if (_list === _defaultList && typeof W.listScanLabels !== 'function') return Promise.resolve(false);
    _addFinder();
    var m = s.m;
    var cids = Array.isArray(s.cids) && s.cids.length ? s.cids : [s.cid];
    s.stk = { labels: null, busy: 0, done: 0, total: 0, got: new Map(), flying: new Map(), watch: null };
    var stk = s.stk;
    return Promise.all(
      cids.map(function (/** @type {string} */ cid) {
        return Promise.resolve()
          .then(function () {
            return _list(cid);
          })
          .then(null, function () {
            return null;
          });
      }),
    ).then(function (answers) {
      if (ctx.state() !== s || s.m !== m || s.stk !== stk) return false;
      /** @type {StickerLabel[]} */
      var labels = [];
      var ok = answers.every(function (a) {
        if (!a || a.refused || a.error || !a.data || !Array.isArray(a.data.labels)) return false;
        labels = labels.concat(a.data.labels);
        return true;
      });
      // Refused (for either class) or no codes: nothing is read and nothing is said.
      if (!ok || !labels.length) {
        s.stk = null;
        return false;
      }
      stk.labels = labels;
      ctx.draw();
      return true;
    });
  }

  // The read of a piece's first page, or undefined while it has not been read.
  /** @param {AwsState} s @param {number} no */
  function _readOf(s, no) {
    var p = s.m.page(no);
    return p && _seen.has(p.page) ? _seen.get(p.page) : undefined;
  }

  // The stickers of the pieces' first pages, as the model keeps them, then the next read.
  /** @param {AwsState} s @param {AwsCtx} ctx */
  function sync(s, ctx) {
    var stk = s && s.stk;
    if (!stk || !stk.labels || !s.m) return;
    var ps = s.m.pieces();
    var reads = ps.map(function (/** @type {AwsPiece} */ p) {
      var r = _readOf(s, p.first);
      return r || null;
    });
    var res = W.ScanLabelRead.resolve(reads, stk.labels, s.list);
    /** @type {Record<number, import('../types/strict/L0-05').ScanSticker>} */
    var map = {};
    res.pieces.forEach(function (/** @type {StickerResolved} */ r, /** @type {number} */ i) {
      if (!r.code) return;
      /** @type {number[]} */
      var also = [];
      if (r.why === 'twice')
        res.pieces.forEach(function (/** @type {StickerResolved} */ o, /** @type {number} */ j) {
          if (j !== i && o.code === r.code) also.push(ps[j].at);
        });
      map[ps[i].first] = { sid: r.sid || '', why: r.why || '', code: r.code, also: also };
    });
    /* Whose sticker is on every page read: a listed student's (live or
       retired), or OTHER for a code not these classes' or of a student no
       longer on the list. On a later page of a piece, anyone's but the
       piece's own student's is a wrong cut. */
    /** @type {Record<string, boolean>} */
    var listed = {};
    (s.list || []).forEach(function (/** @type {FvStudent} */ st) {
      if (st && st.id) listed[st.id] = true;
    });
    /** @type {Record<string, string>} */
    var whose = {};
    stk.labels.forEach(function (/** @type {StickerLabel} */ l) {
      if (l && listed[l.enrollment_id]) whose[l.code] = l.enrollment_id;
    });
    /** @type {Record<number, string>} */
    var inside = {};
    /** @type {Record<number, boolean>} */
    var read = {};
    var order = _order(s);
    order.forEach(function (/** @type {number} */ no) {
      var r = _readOf(s, no);
      if (r !== undefined) read[no] = true;
      if (r && r.code) inside[no] = whose[r.code] || OTHER;
    });
    s.m.setStickers(map, inside, read);
    stk.total = order.length;
    stk.done = order.filter(function (/** @type {number} */ no) {
      return _readOf(s, no) !== undefined;
    }).length;
    _next(s, ctx);
  }

  /* The pages to read, in order: piece by piece, each piece's kept pages
     from its first, so names appear steadily from the top (a piece is
     named by its sticker only once all its pages are read). */
  /** @param {AwsState} s */
  function _order(s) {
    /** @type {number[]} */
    var out = [];
    s.m.pieces().forEach(function (/** @type {AwsPiece} */ p) {
      out = out.concat(p.nos);
    });
    return out;
  }

  /* A scan closed or replaced mid-read: its reads are stopped, so their work
     in the workers ends and the next scan's pages are read at once. One
     watch a scan, on while any of its pages is being read. */
  /** @param {AwsState} s @param {AwsCtx} ctx @param {AwsModel} m @param {import('../types/strict/L1-10').SplitStickerRun} stk */
  function _watchOn(s, ctx, m, stk) {
    if (stk.watch || typeof AbortController !== 'function') return;
    var ctl = new AbortController();
    var timer = setInterval(function () {
      if (!_alive(s, ctx, m) || s.stk !== stk) ctl.abort();
    }, 250);
    stk.watch = { ctl: ctl, timer: timer };
  }
  /** @param {import('../types/strict/L1-10').SplitStickerRun} stk */
  function _watchOff(stk) {
    if (stk.busy || !stk.watch) return;
    clearInterval(stk.watch.timer);
    stk.watch = null;
  }

  function _lanesNow() {
    if (_lanes) return _lanes;
    var R = W.ScanLabelRead;
    return _read === _defaultRead && R && typeof R.lanes === 'function' ? R.lanes() : 1;
  }

  /* Reads that came back are taken in page order: a page's answer is used
     only once every page before it has its answer, whichever came first. */
  /** @param {AwsState} s @param {AwsCtx} ctx @param {import('../types/strict/L1-10').SplitStickerRun} stk */
  function _commit(s, ctx, stk) {
    var turned = false;
    _order(s).every(function (/** @type {number} */ no) {
      var pic = /** @type {AwsSlot} */ (s.m.page(no)).page;
      if (_seen.has(pic)) return true;
      if (!stk.got.has(pic)) return false;
      var got = /** @type {StickerRead | null} */ (stk.got.get(pic));
      stk.got.delete(pic);
      _seen.set(pic, got);
      if (got && got.turn === 180) turned = true;
      return true;
    });
    if (turned && W.AddWorkSplitTurn) W.AddWorkSplitTurn.find(s, ctx);
  }

  /* What one page's read came to: its answer, null, or nothing at all (stopped). */
  /** @param {AwsState} s @param {import('../types/strict/L1-10').SplitStickerRun} stk @param {object} pic @param {{ reason?: string } | null} err @param {StickerRead | null} got */
  function _landed(s, stk, pic, err, got) {
    if (!err) return stk.got.set(pic, got && got.code ? got : null);
    // Stopped: the scan is gone, and this page was not read.
    if (err.reason === 'stopped') return;
    // jsQR could not be fetched: stickers are left alone for this scan, quietly.
    if (err.reason === 'no_reader') {
      if (s.stk === stk) s.stk = null;
      return;
    }
    stk.got.set(pic, null);
  }

  /** One page's read, from start to its answer taken. */
  /** @param {AwsState} s @param {AwsCtx} ctx @param {AwsModel} m @param {import('../types/strict/L1-10').SplitStickerRun} stk @param {object} pic */
  function _readOne(s, ctx, m, stk, pic) {
    stk.busy++;
    stk.flying.set(pic, true);
    _watchOn(s, ctx, m, stk);
    var signal = stk.watch ? stk.watch.ctl.signal : undefined;
    Promise.resolve()
      .then(function () {
        return _read(pic, signal);
      })
      .then(
        function (got) {
          _landed(s, stk, pic, null, got);
        },
        function (err) {
          _landed(s, stk, pic, err || {}, null);
        },
      )
      .then(function () {
        stk.busy--;
        stk.flying.delete(pic);
        _watchOff(stk);
        // The page closed, another scan opened, or the read was stopped: nothing is named.
        if (!_alive(s, ctx, m) || s.stk !== stk) return;
        _commit(s, ctx, stk);
        ctx.draw();
      });
  }

  // The next pages not yet read, in order, as many at once as the reader reads.
  /** @param {AwsState} s @param {AwsCtx} ctx */
  function _next(s, ctx) {
    var stk = /** @type {import('../types/strict/L1-10').SplitStickerRun} */ (s.stk); // null is checked next
    var m = s.m;
    if (!stk || !m) return;
    var lanes = _lanesNow();
    _order(s).every(function (/** @type {number} */ no) {
      if (stk.busy >= lanes) return false;
      var pic = /** @type {AwsSlot} */ (m.page(no)).page;
      if (!_seen.has(pic) && !stk.flying.has(pic) && !stk.got.has(pic)) _readOne(s, ctx, m, stk, pic);
      return true;
    });
  }

  /** @param {AwsState} s */
  function line(s) {
    var stk = s && s.stk;
    if (!stk || !stk.labels || !s.m || !stk.total) return '';
    if (stk.done < stk.total) return 'Reading stickers: ' + stk.done + ' of ' + stk.total;
    var ps = s.m.pieces();
    var by = ps.filter(function (/** @type {AwsPiece} */ p) {
      return p.bySticker;
    }).length;
    var left = ps.filter(function (/** @type {AwsPiece} */ p) {
      return !p.sid;
    }).length;
    return _plural(by, 'piece', 'pieces') + ' named by sticker, ' + left + ' left to type.';
  }

  // html-safe: counts and fixed words, through esc
  /** @param {AwsState} s */
  function html(s) {
    var words = line(s);
    return words ? '<p class="aws-hint aws-stk-line" role="status">' + esc(words) + '</p>' : '';
  }

  /** @param {number[]} ats */
  function _nums(ats) {
    var nums = ats.map(function (/** @type {number} */ at) {
      return String(at + 1);
    });
    if (nums.length < 2) return 'piece ' + nums[0];
    var last = nums.pop();
    return 'pieces ' + nums.join(', ') + ' and ' + last;
  }

  // What a piece's sticker says, in words; '' when there is nothing to say.
  /** @param {AwsState} s @param {AwsPiece} p @param {AwsCtx} [ctx] */
  function note(s, p, ctx) {
    var k = p.sticker;
    var call = function (/** @type {string} */ sid) {
      return (ctx && ctx.call ? ctx.call(s, sid) : '') || 'a student';
    };
    var two = Array.isArray(s.cids) && s.cids.length > 1;
    if (p.wrong)
      return (
        'Page ' +
        p.wrong.pos +
        ' of this piece has ' +
        (p.wrong.sid === OTHER
          ? two
            ? 'a sticker that isn’t one of these classes’.'
            : 'a sticker that isn’t this class’s.'
          : call(p.wrong.sid) + '’s sticker.') +
        ' Check where this piece ends.'
      );
    if (p.clash >= 0)
      return (
        'The sticker says ' +
        call(/** @type {{ sid: string }} */ (k).sid) +
        ', who is typed on piece ' +
        (p.clash + 1) +
        '.'
      );
    if (p.clashFrom && p.clashFrom.length)
      return 'The sticker on ' + _nums(p.clashFrom) + ' says ' + call(p.sid) + ' too.';
    if (!k) return '';
    if (k.why === 'twice') return 'The same sticker is on ' + _nums(k.also) + '. Type the name.';
    if (k.why === 'retired') return 'This sticker is from a sheet that was replaced.';
    if (k.why === 'other')
      return Array.isArray(s.cids) && s.cids.length > 1
        ? 'This sticker isn’t one of these classes’.'
        : 'This sticker isn’t one of this class’s.';
    if (k.why === 'gone') return 'This sticker is for a student no longer in the class.';
    if (k.sid && p.typed && k.sid !== p.sid) return 'The sticker says ' + call(k.sid) + '.';
    return '';
  }

  // html-safe: words through esc; numbers are ours (esc too)
  /** @param {AwsState} s @param {AwsPiece} p @param {AwsCtx} ctx */
  function cardHtml(s, p, ctx) {
    if (!s.stk || !s.stk.labels) return '';
    var words = note(s, p, ctx);
    var use = p.sticker && p.sticker.sid && p.typed && p.sticker.sid !== p.sid && p.clash < 0 && !p.wrong;
    if (p.pending) return '<div class="aws-stk"><span class="aws-stk-pending">Reading this piece’s pages…</span></div>';
    if (!p.bySticker && !words) return '';
    return (
      '<div class="aws-stk">' +
      (p.bySticker ? '<span class="aws-by-sticker">By Sticker</span>' : '') +
      (words ? '<span class="aws-stk-note">' + esc(words) + '</span>' : '') +
      (use
        ? '<button type="button" class="aws-stk-use" data-aws="useSticker" data-at="' +
          esc(String(p.at)) +
          '" data-key="useSticker:' +
          esc(String(p.first)) +
          '" tabindex="-1">Use Sticker</button>'
        : '') +
      '</div>'
    );
  }

  /** @param {AwsState} s @param {string} what @param {Element} btn @param {AwsCtx} ctx */
  function click(s, what, btn, ctx) {
    if (what !== 'useSticker') return false;
    if (s.m && s.m.useSticker(Number(btn.getAttribute('data-at')))) ctx.draw();
    return true;
  }

  /** @param {import('../types/strict/L1-10').StickerSeams} [opts] */
  function configure(opts) {
    opts = opts || {};
    if ('list' in opts) _list = opts.list || _defaultList;
    if ('read' in opts) _read = opts.read || _defaultRead;
    if ('lanes' in opts) _lanes = opts.lanes || null;
  }

  return {
    start: start,
    sync: sync,
    line: line,
    html: html,
    note: note,
    cardHtml: cardHtml,
    click: click,
    configure: configure,
  };
})();

window.AddWorkSplitStickers = AddWorkSplitStickers; // bridge until the classic files that read it import it
