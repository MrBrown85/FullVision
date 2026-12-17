// @ts-check
/* Your Rubric on Your Feedback (Colin, Dec 5 2026; the Student Feedback Screen board, rows "Less Wall, Less
   Grey" and "Edge Cases, Layout D"): each criterion as the rubric the student knows, levels highest first, with
   their own level outlined, a plus or minus in a solid dot beside its name, and the teacher's comment on the row
   right under that box. On a phone the student's level and the one above stay open, and so does any level with
   a box ticked or the level the row was before; the rest fold to their coloured names, one tap to read. Where
   the screen is wide enough, the same rubric as printed: one row per criterion, a column per level, the comment
   in its own row under the criterion. A Single-Point Rubric keeps its own card (s/page-view.js).
   Your Work and Your Rubric are the two halves of one switch, drawn here too. Nothing here works out a grade:
   every level and word is the view's (shared/student-view.js, calc.js). */
import { FbRubricGrid } from './fb-rubric-grid.js';
import { esc } from '../shared/html.js';

export const FbRubric = (function () {
  'use strict';

  let TICKED =
    '<svg class="sp-fbr-box" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="10" fill="currentColor"/><path d="M7.5 12.3l3 3 6-6.3" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  let NOT_YET =
    '<svg class="sp-fbr-box sp-fbr-box-open" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="3 3"/></svg>';
  let CHEVRON =
    '<svg class="sp-fbr-chev" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 6.25 8 10.25l4-4"/></svg>';
  let REVISE =
    '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M13 8a5 5 0 1 1-1.6-3.67M13.25 2.5v3h-3"/></svg>';
  let PAGE_ICON =
    '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 1.75h5.5L12.25 4.5v9.75H4z"/><path d="M9.25 1.75V4.75h3"/></svg>';
  let GRID_ICON =
    '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="2" y="2.5" width="12" height="11" rx="1.5"/><path d="M2 6.25h12M2 9.75h12M6 2.5v11"/></svg>';

  // Which folded levels the student has opened: "piece|row|level" → true. Kept here, not in the page's state.
  /** @type {Record<string, boolean>} */
  let opened = {};
  // The pieces whose Your Feedback has been drawn with the switch: Your Work there is not a screen of its own.
  /** @type {Record<string, boolean>} */
  let drawn = {};

  /** @param {unknown} level */
  function lvClass(level) {
    let lv = Math.round(Number(level));
    return lv >= 1 && lv <= 4 ? lv : 0;
  }

  // The plus or minus on "Proficient +", "Developing −"; '' for none.
  /** @param {string} text */
  function signOf(text) {
    let last = String(text || '').slice(-1);
    return last === '+' || last === '\u2212' ? last : '';
  }

  /** @param {string} sign @param {boolean} [hollow] */
  function dotHtml(sign, hollow) {
    if (!sign) return '';
    return (
      '<span class="sp-fbr-sign' +
      (hollow ? ' sp-fbr-sign-was' : '') +
      '" aria-label="' +
      (sign === '+' ? 'plus' : 'minus') +
      '">' +
      sign +
      '</span>'
    );
  }

  // Does this piece show Your Work and Your Rubric as a switch: a rubric with levels and pages to see.
  /** @param {any} p */
  function tabbed(p) {
    return !!(p && p.rubric && p.rubric.style !== 'single_point' && canSeeWork(p));
  }

  /** @param {any} p */
  function canSeeWork(p) {
    return !!(window.StudentPageWork && StudentPageWork.canSeeWork(p));
  }

  // The row's levels as drawn: highest first, a level with no words and no boxes left out unless it is theirs.
  /** @param {any} row */
  function levelsOf(row) {
    return (row.whole || []).slice().reverse();
  }

  /* Which levels stay open on a phone: theirs and the one above (the one below at the top), any with a box
     ticked, and the one the row was before it changed. With no level given every level folds. */
  /** @param {any} row */
  function openLevels(row) {
    let all = levelsOf(row);
    let at = -1;
    all.forEach(
      /** @param {import('../types/strict/L1-09').SvWhole} l @param {number} i */ function (l, i) {
        if (l.you) at = i;
      },
    );
    /** @type {Record<number, boolean>} */
    let open = {};
    if (at < 0) return open;
    open[at] = true;
    open[at > 0 ? at - 1 : at + 1] = true;
    all.forEach(
      /** @param {import('../types/strict/L1-09').SvWhole} l @param {number} i */ function (l, i) {
        let ticked = (l.checks || []).some(
          /** @param {{ ticked?: boolean }} k */ function (k) {
            return k.ticked;
          },
        );
        if (ticked || (row.wasLevel && !row.six && l.level === row.wasLevel)) open[i] = true;
      },
    );
    return open;
  }

  /** @param {any[]} checks */
  function checksHtml(checks) {
    if (!checks || !checks.length) return '';
    return (
      '<span class="sp-fbr-checks">' +
      checks
        .map(function (k) {
          return (
            '<span class="sp-fbr-check' +
            (k.ticked ? '' : ' sp-fbr-check-open') +
            '">' +
            (k.ticked ? TICKED : NOT_YET) +
            '<span>' +
            esc(k.label) +
            '<span class="sp-vh">' +
            (k.ticked ? ', ticked' : ', not ticked') +
            '</span></span></span>'
          );
        })
        .join('') +
      '</span>'
    );
  }

  // The teacher's words on a row: the comment, and on pair or group work whose it is and a line for this student.
  /** @param {any} row */
  function saidHtml(row) {
    let whose = window.RowOwner ? RowOwner.lineHtml(row) : '';
    if (!row.comment && !row.own) return whose ? '<div class="sp-fbr-said">' + whose + '</div>' : '';
    return (
      '<div class="sp-fbr-said">' +
      whose +
      (row.comment ? '<p class="sp-fbr-note">' + esc(row.comment) + '</p>' : '') +
      (row.own ? '<p class="sp-fbr-note sp-fbr-own">' + esc(row.own) + '</p>' : '') +
      '</div>'
    );
  }

  // A level's name as it heads its box: theirs with its plus or minus; the one they were with "Was".
  /** @param {any} row @param {any} l */
  function nameHtml(row, l) {
    let four = !row.six;
    if (l.you) {
      return (
        '<span class="sp-fbr-lvname"><span class="sp-vh">Your level: </span>' +
        esc(four ? l.name : row.levelName || l.name) +
        (four ? dotHtml(signOf(row.text)) : '') +
        '</span>'
      );
    }
    if (four && row.wasLevel && l.level === row.wasLevel) {
      return (
        '<span class="sp-fbr-lvname">' +
        esc(l.name) +
        dotHtml(signOf(row.was), true) +
        '<span class="sp-fbr-wastag">Was</span></span>'
      );
    }
    return '<span class="sp-fbr-lvname">' + esc(l.name) + '</span>';
  }

  /** @param {any} row @param {any} l */
  function wordsHtml(row, l) {
    return (l.descriptor ? '<span class="sp-fbr-words">' + esc(l.descriptor) + '</span>' : '') + checksHtml(l.checks);
  }

  /** @param {string} pid @param {any} row @param {any} l @param {number} i */
  function foldedHtml(pid, row, l, i) {
    let key = pid + '|' + row.id + '|' + l.level + '|' + i;
    let open = !!opened[key];
    return (
      '<li class="sp-fbr-level sp-fbr-folded sp-fbr-c' +
      lvClass(l.level) +
      '"><button type="button" class="sp-fbr-fold" data-act="fb-fold" data-key="' +
      esc(key) +
      '" aria-expanded="' +
      (open ? 'true' : 'false') +
      '">' +
      nameHtml(row, l) +
      CHEVRON +
      '</button>' +
      (open ? '<span class="sp-fbr-body">' + wordsHtml(row, l) + '</span>' : '') +
      '</li>'
    );
  }

  /** @param {string} pid @param {any} row */
  function levelsHtml(pid, row) {
    let open = openLevels(row);
    let said = saidHtml(row);
    let given = false;
    let out = levelsOf(row).map(
      /** @param {import('../types/strict/L1-09').SvWhole} l @param {number} i */ function (l, i) {
        let bare = !l.descriptor && !(l.checks || []).length;
        if (!l.you && !bare && !open[i]) return foldedHtml(pid, row, l, i);
        let was = !row.six && !l.you && row.wasLevel && l.level === row.wasLevel;
        if (l.you) given = true;
        return (
          '<li class="sp-fbr-level sp-fbr-c' +
          lvClass(l.level) +
          (l.you ? ' sp-fbr-you' : '') +
          (was ? ' sp-fbr-was' : '') +
          (bare ? ' sp-fbr-bare' : '') +
          '">' +
          nameHtml(row, l) +
          wordsHtml(row, l) +
          '</li>' +
          (l.you && said ? '<li class="sp-fbr-saidrow">' + said + '</li>' : '')
        );
      },
    );
    // No level given: the teacher's words sit under the criterion's name.
    return (given || !said ? '' : said) + '<ul class="sp-fbr-levels">' + out.join('') + '</ul>';
  }

  // The level given, in the header's corner; "Not Graded" when there is none; what it was, and Revise.
  /** @param {any} row @param {boolean} fix */
  function cornerHtml(row, fix) {
    return (
      '<span class="sp-fbr-corner">' +
      (row.text
        ? '<span class="sp-fbr-given sp-lvt-' + lvClass(row.level) + '">' + esc(row.text) + '</span>'
        : '<span class="sp-fbr-given sp-fbr-none">Not Graded</span>') +
      (row.was ? '<span class="sp-fbr-wasline">' + esc('Was ' + row.was) + '</span>' : '') +
      (fix ? '<span class="sp-fbr-fixtag">' + REVISE + 'Revise</span>' : '') +
      '</span>'
    );
  }

  // The criteria a revision was asked on, by name (shared/student-view.js, revisionView).
  /** @param {any} p */
  function fixing(p) {
    let r = p && p.kind === 'revise' && p.revision;
    return r && Array.isArray(r.criteria) ? r.criteria : [];
  }

  /** @param {any} p */
  function cardsHtml(p) {
    let fix = fixing(p);
    let six = window.RubricScale && p.rubric.rows.some(sixRow);
    return (
      '<div class="sp-fbr-cards">' +
      p.rubric.rows
        .map(
          /** @param {SvRow & { six?: boolean }} row */ function (row) {
            row = Object.assign({}, row, { six: !!six && sixRow(row) });
            let mine = fix.indexOf(row.name) >= 0;
            return (
              '<section class="sp-fbr-card' +
              (mine ? ' sp-fbr-fix' : '') +
              '"><div class="sp-fbr-head"><h3 class="sp-fbr-name">' +
              esc(row.name) +
              '</h3>' +
              cornerHtml(row, mine) +
              '</div>' +
              levelsHtml(p.id, row) +
              '</section>'
            );
          },
        )
        .join('') +
      '</div>'
    );
  }

  // A Six-Point rubric's row has six levels (shared/rubric-scale.js).
  /** @param {any} row */
  function sixRow(row) {
    return (row.whole || []).length !== 4;
  }

  /* Your Rubric: the cards, and where the screen is wide the rubric as printed (s/fb-rubric-grid.js). */
  /** @param {any} p */
  function rubricHtml(p) {
    return (
      '<div class="sp-fbr">' +
      cardsHtml(p) +
      FbRubricGrid.html(p, {
        fixing: fixing(p),
        sign: dotHtml,
        signOf: signOf,
        lvClass: lvClass,
        checksHtml: checksHtml,
      }) +
      '</div>'
    );
  }

  // The switch between Your Work and Your Rubric; Your Work is on while See Your Work is open on this piece.
  /** @param {any} ui @param {any} p */
  function switchHtml(ui, p) {
    let work = !!(ui && ui.work === p.id);
    /** @param {boolean} on @param {string} act @param {string} icon @param {string} word */
    let btn = function (on, act, icon, word) {
      return (
        '<button type="button" class="sp-segment sp-fbr-tab' +
        (on ? ' sp-segment-on' : '') +
        '" data-act="' +
        act +
        '" data-piece="' +
        esc(p.id) +
        '" aria-pressed="' +
        (on ? 'true' : 'false') +
        '">' +
        icon +
        '<span>' +
        word +
        '</span></button>'
      );
    };
    return (
      '<div class="sp-segments sp-fbr-switch" data-piece="' +
      esc(p.id) +
      '" role="group" aria-label="Your Work or Your Rubric">' +
      btn(work, 'work', PAGE_ICON, 'Your Work') +
      btn(!work, 'fb-rubric', GRID_ICON, 'Your Rubric') +
      '</div>'
    );
  }

  /* Under Your Result on Your Feedback: the switch and the half that is on, or Your Rubric alone when there are
     no pages. `workHtml` draws Your Work (s/page-work.js). */
  /** @param {any} view @param {any} ui @param {any} p @param {(view: any, ui: any, p: any) => string} workHtml */
  function html(view, ui, p, workHtml) {
    if (!p.rubric || p.rubric.style === 'single_point') return '';
    if (!tabbed(p)) return '<h2 class="sp-fb-section">Your Rubric</h2>' + rubricHtml(p);
    drawn[p.id] = true;
    let work = ui && ui.work === p.id;
    return switchHtml(ui, p) + (work ? workHtml(view, ui, p) : rubricHtml(p));
  }

  // Does Your Feedback open on Your Work: there are notes on the pages to read.
  /** @param {any} p */
  function opensOnWork(p) {
    return tabbed(p) && !!(p.marks && p.marks.notes > 0);
  }

  /* A press on Your Rubric's switch or a folded level. The page's state is not changed by a fold. */
  /** @param {any} next @param {any} view @param {string} act @param {any} el */
  function press(next, view, act, el) {
    if (act === 'fb-rubric') return { ui: next, focus: '.sp-fbr-tab[data-act="fb-rubric"]', stay: true };
    if (act !== 'fb-fold') return null;
    let key = (el && el.getAttribute && el.getAttribute('data-key')) || '';
    if (!key) return null;
    opened[key] = !opened[key];
    return { ui: next, focus: '[data-act="fb-fold"][data-key="' + key.replace(/["\\]/g, '') + '"]', stay: true };
  }

  /* See Your Work opened on piece `w`: from its Your Feedback with the switch, Your Work is that screen's half,
     and the page stays where it was; from anywhere else, its own screen. */
  /** @param {any} next @param {any} w @param {boolean} fromFeedback */
  function workOpened(next, w, fromFeedback) {
    let inline = fromFeedback && tabbed(w);
    return { ui: next, focus: inline ? '.sp-fbr-tab[data-act="work"]' : '#sp-work-title', work: w.id, stay: inline };
  }

  /* Your Feedback opened on piece `f`: on Your Work when there are notes on its pages to read. */
  /** @param {any} next @param {any} f */
  function feedbackOpened(next, f) {
    if (!next.whole && opensOnWork(f)) Object.assign(next, { work: f.id, workPage: 0, marksOff: false });
    return { ui: next, focus: '#sp-fb-title', work: next.work || '' };
  }

  /* Your Work's pages came in (s/feedback.js): drawn again with the focus where it was when Your Work is a half
     of Your Feedback (or always, `keep`: the writing sent with it came in), or on See Your Work's title when it is a
     screen of its own. */
  /** @param {string} id @param {boolean} [keep] */
  function paintWork(id, keep) {
    const inline = document.querySelector('.sp-fbr-switch[data-piece="' + id + '"]');
    if (!inline && !keep) return StudentPage.paint('#sp-work-title');
    const el = /** @type {HTMLElement | null} */ (document.activeElement);
    const attr = (/** @type {string} */ n) => (el && el.getAttribute && el.getAttribute(n)) || '';
    const same = ['data-act', 'data-piece', 'data-note', 'data-key', 'data-page']
      .filter(attr)
      .map(n => '[' + n + '="' + attr(n).replace(/["\\]/g, '') + '"]')
      .join('');
    StudentPage.paint(el && el.id ? '#' + el.id : same);
  }

  return {
    paintWork: paintWork,
    workOpened: workOpened,
    feedbackOpened: feedbackOpened,
    html: html,
    press: press,
    tabbed: tabbed,
    opensOnWork: opensOnWork,
    /** @param {string} id */
    drewTabs: function (id) {
      return !!drawn[id];
    },
    signOf: signOf,
  };
})();

window.FbRubric = FbRubric; // bridge until the classic files that read it import it
