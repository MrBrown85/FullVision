// @ts-check
/* grader-group-rows-draw.js — The grader's rubric on a piece whose rows split (G3; teacher/grader-group-rows.js
   says what is drawn and why). After each draw of the grader (AssignGraderKeys._renderGrader), the rows that
   assign-card-list.js drew for the lead are changed in place:
   - a row Graded Individually: its levels become a grid, a line per member (GraderGroupRows.gridHtml; a rubric's
     own columns or a Single-Point rubric's levels, GraderRowKinds), with its comment a box per member, shown while
     its Comment chip is open (a competency's always; a Single-Point rubric's Work On and Went Beyond), and an
     Advanced Rubric's checklist with the chosen member's own ticks;
     (GraderRowNotes: each member's other comments on the row show under theirs);
   - a row of the group's: ⋯ in its head (Grade <Name> Separately on <Row>), and a grid of the members apart on it
     under its levels; when the lead is apart on it, every control on it is the group's, for a member with the group
     on it, or absent (_leadApart);
   - rows whose keys cannot be read (the rubric is not loaded): a sentence saying so, and the rows set aside.
   A piece with neither key is left exactly as drawn. */
import { esc } from '../shared/html.js';

export const GraderRowDraw = (function () {
  'use strict';
  var W = /** @type {any} */ (window);

  var BLOCKED =
    'This rubric hasn’t loaded, so FullVision can’t tell which rows are the group’s and which are each student’s. ' +
    'Grading is paused here until it loads: close the grader and open it again in a moment.';
  // A row's levels as assign-card-list.js draws them: a rubric's (four or its own columns), or a Single-Point one's.
  var CONTROLS = '.grdl-controls, .grsp-controls';

  var APART_ICON =
    '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6" cy="5.25" r="2.75"/><path d="M1 14a5 5 0 0 1 10 0"/><path d="M11.5 6.5h3.5M13.25 4.75L15 6.5l-1.75 1.75"/></svg>';

  /* The row's ⋯ on a group row: Grade <Name> Separately on <Row> for each linked member with the group on it (the
     member is then marked on their own for this row only; the members card's Grade Separately is the whole piece). '' when there is no one to take apart. */
  // html-safe: names through esc; ids are ours; the icons are fixed
  /** @param {string} cid @param {FvAssessment} a @param {GraderGroupView} view @param {import('../types/strict/L1-16').GrSplit} split @param {string} rowId @param {boolean} open */
  function _rowMoreHtml(cid, a, view, split, rowId, open) {
    var R = W.GraderGroupRows;
    var name = R.rowName(cid, a, rowId);
    var items = view.linked
      .filter(function (/** @type {string} */ m) {
        return !(split.apart[m] && split.apart[m][rowId]) && !!R.student(cid, m);
      })
      .map(function (/** @type {string} */ m) {
        return (
          '<button type="button" role="menuitem" data-gr="apart" data-sid="' +
          m +
          '">' +
          APART_ICON +
          '<span>' +
          esc('Grade ' + displayNameWithLast(R.student(cid, m)) + ' Separately on ' + name) +
          '</span></button>'
        );
      });
    if (!items.length) return '';
    return (
      '<span class="gf-more-wrap"><button type="button" class="grader-member-more" data-gr="row-menu" data-row="' +
      esc(rowId) +
      '" aria-label="' +
      esc('More for ' + name) +
      '" aria-haspopup="menu" aria-expanded="' +
      !!open +
      '">' +
      R.MORE_ICON +
      '</button>' +
      (open
        ? '<div class="gf-menu" role="menu" aria-label="' +
          esc(name) +
          '" data-row="' +
          esc(rowId) +
          '">' +
          items.join('') +
          '</div>'
        : '') +
      '</span>'
    );
  }

  /** @param {string} html */
  function _frag(html) {
    var tpl = document.createElement('template');
    // html-safe: built by GraderGroupRows' builders, every name and comment through esc
    tpl.innerHTML = html;
    return tpl.content;
  }
  /** @param {HTMLElement} root @param {string} sel */
  function _drop(root, sel) {
    root.querySelectorAll(sel).forEach(function (/** @type {Element} */ el) {
      el.remove();
    });
  }
  /** @param {HTMLElement} sec */
  function _unchoose(sec) {
    sec.querySelectorAll('.rsg-words .is-chosen').forEach(function (/** @type {Element} */ el) {
      el.classList.remove('is-chosen');
    });
  }

  /* A sentence at the top of the rubric: why it is set aside, or what this grader cannot do here. */
  /** @param {Element} body @param {string} text */
  function _say(body, text) {
    if (!text) return;
    var p = document.createElement('p');
    p.className = 'gf-refused';
    p.setAttribute('role', 'status');
    p.textContent = text;
    body.insertBefore(p, body.firstChild);
  }

  /* An Advanced Rubric's checklist for one member's ticks: on a row Graded Individually the chosen member's, under
     their name; on a group's row drawn for another member than the lead, the group's (`label`). The chip counts
     theirs. */
  /** @param {HTMLElement} sec @param {string} cid @param {FvAssessment} a @param {string} rowId @param {string} sid @param {string} label */
  function _checklistFor(sec, cid, a, rowId, sid, label) {
    var K = W.GraderRowKinds;
    var crit = _rubricCriterionById(cid, a, rowId);
    var chip = sec.querySelector('.rsg-checks-btn');
    if (!chip || !crit) return;
    var n = K.checksChip(cid, a, crit, sid);
    var st = W.GraderGroupRows.student(cid, sid);
    var who = label || (st ? displayNameWithLast(st) : '');
    var icon = chip.querySelector('svg');
    chip.textContent = n ? String(n) : 'Checklist';
    if (icon) chip.insertBefore(icon, chip.firstChild);
    chip.classList.toggle('has-ticks', !!n);
    chip.setAttribute('aria-label', 'Checklist for ' + crit.name + ', ' + who + ', ' + n + ' ticked');
    var list = sec.querySelector('.grdr-checklist');
    if (!list) return;
    // html-safe: built by GraderRowKinds.checklistHtml, labels through esc
    list.innerHTML = K.checklistHtml(cid, a, crit, sid);
    var p = document.createElement('p');
    p.className = 'gf-checks-who';
    p.textContent = who + '’s Checklist';
    list.before(p);
  }

  /* A row Graded Individually: the grid, a line for each member; the group's comment and Suggested go (each
     member's are their own); a comment box each under the chip (a Single-Point rubric's two); the checklist is the
     chosen member's. */
  /** @param {HTMLElement} sec @param {GraderPageState} ps @param {string} cid @param {FvAssessment} a @param {GraderGroupView} view @param {string} rowId */
  function _eachRow(sec, ps, cid, a, view, rowId) {
    var R = W.GraderGroupRows;
    var K = W.GraderRowKinds;
    var controls = sec.querySelector(CONTROLS);
    if (!controls) return;
    var chosen = R.workSid(ps);
    var lines = view.linked
      .map(function (/** @type {string} */ m) {
        return R.lineHtml(cid, a, rowId, m, { chosen: m === chosen });
      })
      .join('');
    controls.replaceWith(_frag(R.gridHtml(cid, a, rowId, 'Graded Individually', lines, ' has-more')));
    _drop(
      sec,
      '.grdr-note, .rsg-crit-own-note, .grdr-suggested, textarea.grdt-note, .grdl-note-label, .grdt-not-scored, .grsp-note',
    );
    _unchoose(sec);
    sec.classList.add('gf-each');
    sec.setAttribute('tabindex', '-1');
    _checklistFor(sec, cid, a, rowId, chosen, '');
    var N = W.GraderRowNotes;
    if (_rubricCriterionById(cid, a, rowId) && K.single(cid, a))
      return sec.appendChild(_frag(N.singleHtml(cid, a, rowId, view.linked)));
    var chip = sec.querySelector('.rsg-crit-comment');
    if (chip) chip.classList.toggle('has-comment', N.anyNote(cid, a, rowId, view.linked));
    if (!chip || chip.classList.contains('is-open')) sec.appendChild(_frag(N.eachHtml(cid, a, rowId, view.linked)));
  }

  /* A group's row the lead is apart on (only when nobody is with the group on every row): every control on it is
     the group's, written for `forSid`, a member with the group on it, or absent. Its levels are the group's line,
     its checklist the group's ticks, its comment the group's; with everyone apart on it, a sentence and nothing to
     grade. Keys on the card go to the group's line too (GraderRowActs). */
  /** @param {HTMLElement} sec @param {string} cid @param {FvAssessment} a @param {GraderGroupView} view @param {string} rowId @param {string | null} forSid */
  function _leadApart(sec, cid, a, view, rowId, forSid) {
    var R = W.GraderGroupRows;
    var controls = sec.querySelector(CONTROLS);
    if (!controls || forSid === R.lead(cid, a, view)) return;
    sec.classList.add('gf-lead-apart');
    sec.setAttribute('data-gf-for', forSid || '');
    _drop(
      sec,
      '.grdr-note, textarea.grdt-note, .grdl-note-label, .rsg-crit-own-note, .grdt-not-scored, .grsp-note, .grdr-suggested',
    );
    _unchoose(sec);
    if (!forSid) {
      var p = document.createElement('p');
      p.className = 'gf-all-apart';
      p.textContent = 'Everyone in ' + view.label + ' is graded separately on this row.';
      controls.replaceWith(p);
      return _allApartChips(sec, cid, a, view, rowId);
    }
    var line = R.lineHtml(cid, a, rowId, forSid, { label: view.label });
    controls.replaceWith(_frag(R.gridHtml(cid, a, rowId, 'Graded for the Group', line, ' has-more')));
    _checklistFor(sec, cid, a, rowId, forSid, view.label);
    var N = W.GraderRowNotes;
    var crit = _rubricCriterionById(cid, a, rowId);
    var single = !!crit && W.GraderRowKinds.single(cid, a);
    var chip = sec.querySelector('.rsg-crit-comment');
    if (chip) chip.classList.toggle('has-comment', !!N.noteOf(cid, a, forSid, rowId, crit ? 'work' : 'tag'));
    if (single || !chip || chip.classList.contains('is-open'))
      sec.appendChild(_frag(N.groupHtml(cid, a, rowId, forSid, view.label)));
  }

  /* Everyone apart on a group's row: no group's checklist; the chips open each member's ticks and comments, drawn
     under their lines (_apartOwn). */
  /** @param {HTMLElement} sec @param {string} cid @param {FvAssessment} a @param {GraderGroupView} view @param {string} rowId */
  function _allApartChips(sec, cid, a, view, rowId) {
    _drop(sec, '.grdr-checklist');
    var checks = sec.querySelector('.rsg-checks-btn');
    if (checks) {
      var icon = checks.querySelector('svg');
      checks.textContent = 'Checklist';
      if (icon) checks.insertBefore(icon, checks.firstChild);
      checks.classList.remove('has-ticks');
      checks.setAttribute(
        'aria-label',
        'Checklist for ' + W.GraderGroupRows.rowName(cid, a, rowId) + ', each student’s',
      );
    }
    var chip = sec.querySelector('.rsg-crit-comment');
    if (chip) chip.classList.toggle('has-comment', W.GraderRowNotes.anyNote(cid, a, rowId, view.linked));
  }

  /* The members apart on a group's row, at the foot of the row after the group's own: their ticks while its
     checklist is open (headed by name, as the group's is then), and their comments while its Comment is open or any of them holds one there. */
  /** @param {HTMLElement} sec @param {string} cid @param {FvAssessment} a @param {GraderGroupView} view @param {string} rowId @param {string[]} apart */
  function _apartOwn(sec, cid, a, view, rowId, apart) {
    var K = W.GraderRowKinds;
    var N = W.GraderRowNotes;
    var crit = _rubricCriterionById(cid, a, rowId);
    var checks = sec.querySelector('.rsg-checks-btn');
    if (crit && checks && checks.classList.contains('is-open')) {
      var list = sec.querySelector('.grdr-checklist');
      if (list && !sec.querySelector('.gf-checks-who'))
        list.before(_frag('<p class="gf-checks-who">' + esc(view.label + '’s Checklist') + '</p>'));
      var own = apart
        .map(function (/** @type {string} */ m) {
          var st = W.GraderGroupRows.student(cid, m);
          if (!st) return '';
          return (
            '<p class="gf-checks-who">' +
            esc(displayNameWithLast(st) + '’s Checklist') +
            '</p><div class="grdr-checklist gf-apart-checks">' +
            K.checklistHtml(cid, a, crit, m) +
            '</div>'
          );
        })
        .join('');
      sec.appendChild(_frag(own));
    }
    var chip = sec.querySelector('.rsg-crit-comment');
    var single = !!crit && K.single(cid, a);
    if (single || !chip || chip.classList.contains('is-open') || N.anyNote(cid, a, rowId, apart))
      sec.appendChild(_frag(N.apartHtml(cid, a, rowId, apart)));
  }

  /* A row of the group's: ⋯ to take a member apart on it, and the members apart on it under its levels. When the
     lead is apart on it, its levels are another member's (the group's line) or, with everyone apart, a sentence.
     Each member apart on it has their own ticks and comments there (_apartOwn). */
  /** @param {HTMLElement} sec @param {GraderPageState} ps @param {string} cid @param {FvAssessment} a @param {GraderGroupView} view @param {import('../types/strict/L1-16').GrSplit} split @param {string} rowId */
  function _groupRow(sec, ps, cid, a, view, split, rowId) {
    var R = W.GraderGroupRows;
    var menu = ps._grader.rowsMenu || {};
    var head =
      sec.querySelector('.grdr-head') || sec.querySelector('.grdl-name-row') || sec.querySelector('.grsp-standard');
    var more = _rowMoreHtml(cid, a, view, split, rowId, menu.row === rowId && !menu.sid);
    if (head && more) head.appendChild(_frag(more));
    _leadApart(sec, cid, a, view, rowId, R.rowFor(cid, a, view, split, rowId));
    var apart = view.linked.filter(function (/** @type {string} */ m) {
      return !!(split.apart[m] && split.apart[m][rowId]);
    });
    if (!apart.length) return;
    var chosen = R.workSid(ps);
    var lines = apart
      .map(function (/** @type {string} */ m) {
        return R.lineHtml(cid, a, rowId, m, {
          apart: true,
          chosen: m === chosen,
          menu: menu.row === rowId && menu.sid === m,
        });
      })
      .join('');
    var at =
      sec.querySelector('.rsg-words') ||
      sec.querySelector(CONTROLS) ||
      sec.querySelector('.gf-grid') ||
      sec.querySelector('.gf-all-apart');
    var block = _frag(
      '<div class="gf-apart">' + R.gridHtml(cid, a, rowId, 'Graded Separately', lines, ' has-more') + '</div>',
    );
    if (at) at.after(block);
    else sec.appendChild(block);
    _apartOwn(sec, cid, a, view, rowId, apart);
  }

  /* The Overall Comment is the group's: the copy carries it to every member, apart on a row or not. Its placeholder
     names the group, not the member the grader is drawn for (who may be apart on a row). */
  /** @param {HTMLElement} dialog @param {GraderGroupView} view */
  function _overallForGroup(dialog, view) {
    var box = dialog.querySelector('textarea[data-action-blur="rsgOverallComment"]');
    if (box) box.setAttribute('placeholder', 'Add an overall comment for ' + view.label);
  }

  /* After each draw: the rubric in `dialog` for the group `view`, with the piece's split (or null). */
  /** @param {HTMLElement} dialog @param {GraderPageState} ps @param {string} cid @param {FvAssessment} a @param {GraderGroupView | null} view @param {import('../types/strict/L1-16').GrSplit | null} split */
  function draw(dialog, ps, cid, a, view, split) {
    var body = dialog.querySelector('.grader-body');
    if (!body) return;
    W.GraderRowActs.bind(dialog, ps);
    var blocked = !!view && _groupRowsBlocked(cid, a);
    body.classList.toggle('gf-blocked', blocked);
    if (blocked) return _say(body, BLOCKED);
    if (!view || !split) return;
    _overallForGroup(dialog, view);
    _say(body, ps._grader.rowsNotice || '');
    /** @type {NodeListOf<HTMLElement>} */ (
      body.querySelectorAll('.grdt-crit[data-critid], .grdl-card[data-tag]')
    ).forEach(function (sec) {
      var rowId = /** @type {string} */ (sec.dataset.critid || sec.dataset.tag);
      if (split.each[rowId]) _eachRow(sec, ps, cid, a, view, rowId);
      else _groupRow(sec, ps, cid, a, view, split, rowId);
    });
  }

  return { draw: draw };
})();

window.GraderRowDraw = GraderRowDraw; // bridge until the classic files that read it import it
