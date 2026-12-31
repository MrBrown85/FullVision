// @ts-check
/* grade-reader.js — Full Screen scoring on the phone grader
   (docs/status/phone-new-look.md, L4).

   The paper on a black page, read as large as it will go, with one white bar
   under it: one criterion, its track and − and +, and a dot for each
   criterion. A level scored moves the bar on to the next criterion still
   unscored. Once every criterion is scored the dots become a strip of the
   levels given, each a tap to go back to, and the bar takes For Revision and
   Return and Next (Next Student where nothing is returned).

   Everything it writes is the card's own write (MGrade.readerScore and
   readerMod: setCriterionScore, setScore and the ± of each), so the card
   under it, the progress line and the counts stay as they are. */
/** One button of Full Screen's bar: a level and how it is drawn. */
interface ReaderButton {
  value: number;
  code: string;
  tone: number;
  six: boolean;
}

/** What Full Screen scores while the paper is read (MGrade.readerModel). */
interface ReaderModel {
  name: string;
  items: PhoneReaderItem[];
  buttons: ReaderButton[];
  act: () => string;
}

import { firstNameOf, studentAt } from './grade-shared.ts';

export const MGradeReader = (function () {
  'use strict';

  const W = window;
  const MC = W.MComponents;

  let _s: { cid: string; sid: string; aid: string; at: number; opener: Element | null; model: ReaderModel } | null =
    null;
  let _advance: number | null = null;

  const PENCIL =
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/></svg>';
  const CLOSE =
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

  function _allScored(m: ReaderModel) {
    return (
      m.items.length > 0 &&
      m.items.every(function (it) {
        return it.value > 0;
      })
    );
  }

  // The chosen level's code, with its ±: "PRF +".
  function _code(m: ReaderModel, it: PhoneReaderItem, b: ReaderButton) {
    if (it.value !== b.value) return b.code;
    return b.six || !it.mod ? b.code : b.code + ' ' + scoreModSuffix(it.mod);
  }

  function _chipText(m: ReaderModel, it: PhoneReaderItem) {
    const b = m.buttons.find(function (x) {
      return x.value === it.value;
    });
    return b ? _code(m, it, b) : '';
  }

  // The bar: the criterion on view, its track, then the dots (or the strip) and the buttons.
  // html-safe: names go through esc; ids are ours; codes are fixed words
  function _barHtml(m: ReaderModel, at: number) {
    const it = m.items[at];
    if (!it) return m.act() ? '<div class="m-reader-act">' + m.act() + '</div>' : '';
    const six = !!(m.buttons[0] && m.buttons[0].six);
    const mods = it.value && !six ? [-1, 1] : [];
    const tune = mods
      .map(function (d: number) {
        const allowed = normalizeScoreMod(it.level, d) === d;
        const on = allowed && it.mod === d;
        return (
          '<button type="button" class="m-mod-btn' +
          (on ? ' m-mod-active' : '') +
          '" data-action="m-reader-mod" data-mod="' +
          d +
          '" aria-pressed="' +
          on +
          '"' +
          (allowed ? '' : ' disabled') +
          '><span class="m-mod-sign" aria-hidden="true">' +
          scoreModSuffix(d) +
          '</span><span class="m-sr">' +
          (d > 0 ? 'Plus' : 'Minus') +
          '</span></button>'
        );
      })
      .join('');
    const track = m.buttons
      .map(function (b) {
        const on = it.value === b.value;
        return (
          '<button type="button" class="m-score-btn' +
          (b.six ? ' m-six-btn' : '') +
          (on ? ' m-score-active' : '') +
          '" data-action="m-reader-score" data-score="' +
          b.value +
          '" data-tone="' +
          b.tone +
          '" aria-pressed="' +
          on +
          '"><span>' +
          _esc(_code(m, it, b)) +
          '</span></button>'
        );
      })
      .join('');
    const done = _allScored(m);
    const marks = m.items
      .map(function (x, i) {
        const cur = i === at;
        if (done)
          return (
            '<button type="button" class="m-reader-chip' +
            (cur ? ' is-current' : '') +
            '" data-action="m-reader-go" data-idx="' +
            i +
            '" data-level="' +
            x.level +
            '" aria-label="' +
            _esc(x.name + ', ' + _chipText(m, x)) +
            '"' +
            (cur ? ' aria-current="true"' : '') +
            '>' +
            _esc(_chipText(m, x)) +
            '</button>'
          );
        return (
          '<button type="button" class="m-reader-dot' +
          (cur ? ' is-current' : '') +
          '" data-action="m-reader-go" data-idx="' +
          i +
          '" data-level="' +
          x.level +
          '" aria-label="' +
          _esc(x.name + (x.value ? ', ' + _chipText(m, x) : ', not scored')) +
          '"' +
          (cur ? ' aria-current="true"' : '') +
          '><span class="m-reader-dot-mark"></span></button>'
        );
      })
      .join('');
    return (
      '<div class="m-score-group" data-level="' +
      it.level +
      '"><div class="m-crit-head"><span class="m-crit-name">' +
      _esc(it.name!) +
      '</span><div class="m-crit-tools">' +
      tune +
      '</div></div><div class="m-score-btns" role="radiogroup" aria-label="Level for ' +
      _esc(it.name!) +
      '">' +
      track +
      '</div></div>' +
      '<div class="' +
      (done ? 'm-reader-chips' : 'm-reader-dots') +
      '">' +
      marks +
      '</div>' +
      (done && m.act() ? '<div class="m-reader-act">' + m.act() + '</div>' : '')
    );
  }

  function _esc(t: string) {
    return MC.esc(t);
  }

  function _draw() {
    const s = _s;
    const root = document.getElementById('m-reader');
    const bar = root && root.querySelector('.m-reader-bar');
    if (!s || !bar) return;
    s.model = W.MGrade.readerModel(s.cid, s.sid, s.aid) as ReaderModel;
    if (!s.model) return;
    s.at = Math.max(0, Math.min(s.at, s.model.items.length - 1));
    // html-safe: _barHtml escapes every name; the buttons are MGrade's checked bar
    bar.innerHTML = _barHtml(s.model, s.at);
    (bar as HTMLElement).hidden = !s.model.items.length;
  }

  /* Open Full Screen on a student's work: the pages, one under another, and
     the bar of the piece's marks. */
  function open(cid: string, sid: string, aid: string) {
    const sub = W.MGradePhotos.work(cid, sid, aid);
    const files = (sub && sub.files) || [];
    const model = W.MGrade.readerModel(cid, sid, aid);
    const st = studentAt(cid, sid);
    if (!files.length || !model || !st) return;
    close();
    const name = model.name || st.name;
    const first = firstNameOf(st);
    // The first criterion not yet scored, else the first.
    const at = Math.max(
      0,
      model.items.findIndex(function (it: PhoneReaderItem) {
        return !it.value;
      }),
    );
    _s = { cid: cid, sid: sid, aid: aid, at: at, opener: document.activeElement, model: model };
    const root = document.createElement('div');
    root.className = 'm-reader';
    root.id = 'm-reader';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Full Screen: ' + name);
    const ids = ' data-sid="' + sid + '" data-aid="' + aid + '"';
    // html-safe: names go through esc; ids are ours; the pictures are filled by MGradePhotos.hydrate
    root.innerHTML =
      '<div class="m-reader-top"><button type="button" class="m-reader-round" data-action="m-reader-close" aria-label="Close">' +
      CLOSE +
      '</button><div class="m-reader-name">' +
      _esc(name) +
      '</div>' +
      MC.syncDot() +
      (W.MMarkUp && W.MMarkUp.can(cid, aid, sid, 0)
        ? '<button type="button" class="m-reader-round" data-action="m-markup-open"' +
          ids +
          ' data-page="0" aria-label="Mark Up">' +
          PENCIL +
          '</button>'
        : '<span class="m-reader-round-gap"></span>') +
      '</div><div class="m-reader-stage"><div class="m-reader-paper" data-work-box' +
      ids +
      '>' +
      files
        .map(function (f, i: number) {
          return (
            '<div class="m-reader-sheet"><img class="m-reader-page" alt="' +
            _esc('Page ' + (i + 1) + ' of ' + first + '’s work') +
            '" data-work-pic data-work-which="page" data-work-first="thumb" data-fv-page="' +
            i +
            '"></div>'
          );
        })
        .join('') +
      '</div>' +
      (files.length > 1 ? '<span class="m-work-count m-reader-count">1 of ' + files.length + '</span>' : '') +
      '</div><div class="m-reader-bar"></div>';
    document.body.appendChild(root);
    _draw();
    W.MGradePhotos.hydrate(root, cid);
    W.MGradeReaderBar.wire(root, _step);
    const close_ = root.querySelector('[data-action="m-reader-close"]') as HTMLElement | null;
    if (close_) close_.focus({ preventScroll: true });
    const paper = root.querySelector('.m-reader-paper') as HTMLElement;
    if (paper)
      paper.addEventListener(
        'scroll',
        function () {
          const pages = paper.querySelectorAll('.m-reader-page');
          const mid = paper.getBoundingClientRect().top + paper.clientHeight / 2;
          let idx = 0;
          pages.forEach(function (p, i) {
            if (p.getBoundingClientRect().top <= mid) idx = i;
          });
          const count = root.querySelector('.m-reader-count');
          if (count) count.textContent = idx + 1 + ' of ' + pages.length;
          const mark = root.querySelector('[data-action="m-markup-open"]');
          if (mark) mark.setAttribute('data-page', String(idx));
        },
        { passive: true },
      );
  }

  /** A swipe on the bar: the next criterion (dir 1) or the one before (-1); false at either end (grade-reader-bar.js).
   **/
  function _step(dir: number) {
    const to = _s && _s.model ? _s.at + dir : -1;
    if (!_s || to < 0 || to >= _s.model.items.length) return false;
    clearTimeout(_advance!);
    _s.at = to;
    _draw();
    return true;
  }

  function close() {
    clearTimeout(_advance!);
    const root = document.getElementById('m-reader');
    const back = _s && _s.opener;
    if (root) root.remove();
    _s = null;
    if (back && back.isConnected && typeof (back as HTMLElement).focus === 'function')
      (back as HTMLElement).focus({ preventScroll: true });
    if (W.MGradePhotos) W.MGradePhotos.releaseUnused();
  }

  function onClick(e: MouseEvent) {
    if (!_s || !e.target || typeof (e.target as Element).closest !== 'function') return;
    const root = document.getElementById('m-reader');
    const target = (e.target as Element).closest('[data-action]');
    if (!root || !target || !root.contains(target)) return;
    const s = _s;
    const action = target.getAttribute('data-action');
    if (action === 'm-reader-close') return close();
    if (action === 'm-reader-go') {
      clearTimeout(_advance!);
      s.at = Number(target.getAttribute('data-idx')) || 0;
      return _draw();
    }
    const it = s.model.items[s.at];
    if (action === 'm-reader-score' && it) {
      const value = Number(target.getAttribute('data-score'));
      const was = it.value;
      W.MGrade.readerScore(s.cid, s.sid, s.aid, it, value);
      _draw();
      // A level newly scored moves the bar on to the next criterion still unscored.
      if (!was && !_allScored(s.model)) {
        const from = s.at;
        clearTimeout(_advance!);
        _advance = setTimeout(function () {
          if (!_s || _s !== s) return;
          const n = s.model.items.length;
          for (let k = 1; k <= n; k++) {
            const j = (from + k) % n;
            if (!s.model.items[j].value) {
              s.at = j;
              break;
            }
          }
          _draw();
        }, 220);
      }
      return;
    }
    if (action === 'm-reader-mod' && it) {
      W.MGrade.readerMod(s.cid, s.sid, s.aid, it, Number(target.getAttribute('data-mod')));
      return _draw();
    }
    // For Revision and Return and Next are the grading screen's own (shell.js):
    // Full Screen goes first, so the card and its toast are what is seen.
    if (action === 'm-grade-return-next' || action === 'm-grade-next-student' || action === 'm-grade-revision') close();
  }
  document.addEventListener('click', onClick);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && _s && !document.getElementById('m-markup')) close();
  });

  return { open: open, close: close, onClick: onClick };
})();

window.MGradeReader = MGradeReader; // bridge until the classic files that read it import it
