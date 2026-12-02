// @ts-check
/* grader-group-rows-draw.js — The grader's rubric on a piece whose rows split (G3; teacher/grader-group-rows.js
   says what is drawn and why). After each draw of the grader (AssignGraderKeys._renderGrader), the rows that
   assign-card-list.js drew for the lead are changed in place:
   - a row Graded Individually: its four levels become a grid, a line per member (GraderGroupRows.gridHtml), with
     its comment a box per member, shown while its Comment chip is open (a competency's always);
   - a row of the group's: ⋯ in its head (Grade <Name> Separately), and a grid of the members apart on it under
     its levels;
   - rows whose keys cannot be read (the rubric is not loaded): a sentence saying so, and the rows set aside;
   - a Six-Point or Single-Point rubric: a sentence saying this grader cannot mark a row for each student on it.
   A piece with neither key is left exactly as drawn. */
/** @type {any} */ (window).GraderRowDraw = (function () {
  'use strict';
  var W = /** @type {any} */ (window);

  var BLOCKED =
    'This rubric hasn’t loaded, so FullVision can’t tell which rows are the group’s and which are each student’s. ' +
    'Grading is paused here until it loads: close the grader and open it again in a moment.';
  var UNSUPPORTED =
    'This grader can’t mark a row for each student on a Six-Point or Single-Point rubric yet. ' +
    'The group’s rows are here as before.';

  var APART_ICON =
    '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6" cy="5.25" r="2.75"/><path d="M1 14a5 5 0 0 1 10 0"/><path d="M11.5 6.5h3.5M13.25 4.75L15 6.5l-1.75 1.75"/></svg>';

  /* The row's ⋯ on a group row: Grade <Name> Separately for each linked member with the group on it (the board's
     words; the member is then marked on their own for this row only). '' when there is no one to take apart. */
  // html-safe: names through esc; ids are ours; the icons are fixed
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
          esc('Grade ' + displayNameWithLast(R.student(cid, m)) + ' Separately') +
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

  function _frag(html) {
    var tpl = document.createElement('template');
    // html-safe: built by GraderGroupRows' builders, every name and comment through esc
    tpl.innerHTML = html;
    return tpl.content;
  }
  function _drop(root, sel) {
    root.querySelectorAll(sel).forEach(function (/** @type {Element} */ el) {
      el.remove();
    });
  }
  function _unchoose(sec) {
    sec.querySelectorAll('.rsg-words .is-chosen').forEach(function (/** @type {Element} */ el) {
      el.classList.remove('is-chosen');
    });
  }

  /* A sentence at the top of the rubric: why it is set aside, or what this grader cannot do here. */
  function _say(body, text) {
    if (!text) return;
    var p = document.createElement('p');
    p.className = 'gf-refused';
    p.setAttribute('role', 'status');
    p.textContent = text;
    body.insertBefore(p, body.firstChild);
  }

  /* Six-Point and Single-Point rubrics are drawn with other controls, which this grid does not take. */
  function _unsupported(cid, a) {
    var rubric = a.rubricId ? getRubricById(cid, a.rubricId) : null;
    return !!rubric && (rubricStyle(rubric) === 'single_point' || !!(W.RubricScale && W.RubricScale.has(rubric)));
  }

  /* What any member holds as their own comment on `rowId`: the chip shows it has one. */
  function _anyNote(cid, a, rowId, members) {
    var crit = _rubricCriterionById(cid, a, rowId);
    return members.some(function (/** @type {string} */ m) {
      return !!(crit ? getRubricCriterionOwn(cid, m, a.id, crit) : getTagComment(cid, m, a.id, rowId));
    });
  }

  /* A row Graded Individually: the grid, a line for each member; the group's comment, checklist and Suggested go
     (each member's are their own); a comment box each under the chip. */
  function _eachRow(sec, ps, cid, a, view, rowId) {
    var R = W.GraderGroupRows;
    var controls = sec.querySelector('.grdl-controls');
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
      '.rsg-checks-btn, .grdr-checklist, .grdr-note, .rsg-crit-own-note, .grdr-suggested, textarea.grdt-note, .grdl-note-label, .grdt-not-scored',
    );
    _unchoose(sec);
    sec.classList.remove('is-open');
    sec.classList.add('gf-each');
    sec.setAttribute('tabindex', '-1');
    var chip = sec.querySelector('.rsg-crit-comment');
    if (chip) chip.classList.toggle('has-comment', _anyNote(cid, a, rowId, view.linked));
    if (!chip || chip.classList.contains('is-open')) sec.appendChild(_frag(R.notesHtml(cid, a, rowId, view.linked)));
  }

  /* The lead apart on a group's row (only when everyone is apart on some row): its levels are drawn for `forSid`,
     the group's line, or with everyone apart on it, a sentence. */
  function _leadApart(sec, cid, a, view, rowId, forSid) {
    var R = W.GraderGroupRows;
    var controls = sec.querySelector('.grdl-controls');
    if (!controls || forSid === R.lead(cid, a, view)) return;
    var p = document.createElement('p');
    p.className = 'gf-all-apart';
    p.textContent = 'Everyone in ' + view.label + ' is graded separately on this row.';
    controls.replaceWith(
      forSid
        ? _frag(
            R.gridHtml(
              cid,
              a,
              rowId,
              'Graded for the Group',
              R.lineHtml(cid, a, rowId, forSid, { label: view.label }),
              ' has-more',
            ),
          )
        : p,
    );
    _drop(
      sec,
      '.grdr-note, textarea.grdt-note, .grdl-note-label, .rsg-crit-own-note, .grdt-not-scored, .rsg-crit-comment',
    );
    _unchoose(sec);
  }

  /* A row of the group's: ⋯ to take a member apart on it, and the members apart on it under its levels. When the
     lead is apart on it, its levels are another member's (the group's line) or, with everyone apart, a sentence. */
  function _groupRow(sec, ps, cid, a, view, split, rowId) {
    var R = W.GraderGroupRows;
    var menu = ps._grader.rowsMenu || {};
    var head = sec.querySelector('.grdr-head') || sec.querySelector('.grdl-name-row');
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
      sec.querySelector('.grdl-controls') ||
      sec.querySelector('.gf-grid') ||
      sec.querySelector('.gf-all-apart');
    var block = _frag(
      '<div class="gf-apart">' + R.gridHtml(cid, a, rowId, 'Graded Separately', lines, ' has-more') + '</div>',
    );
    if (at) at.after(block);
    else sec.appendChild(block);
  }

  /* After each draw: the rubric in `dialog` for the group `view`, with the piece's split (or null). */
  function draw(dialog, ps, cid, a, view, split) {
    var body = dialog.querySelector('.grader-body');
    if (!body) return;
    W.GraderRowActs.bind(dialog, ps);
    var blocked = !!view && _groupRowsBlocked(cid, a);
    body.classList.toggle('gf-blocked', blocked);
    if (blocked) return _say(body, BLOCKED);
    if (!view || !split) return;
    var unsupported = _unsupported(cid, a);
    _say(body, ps._grader.rowsNotice || (unsupported ? UNSUPPORTED : ''));
    body.querySelectorAll('.grdt-crit[data-critid], .grdl-card[data-tag]').forEach(function (/** @type {any} */ sec) {
      var rowId = sec.dataset.critid || sec.dataset.tag;
      if (unsupported) {
        if (split.each[rowId]) _drop(sec, '.grdl-controls');
        return;
      }
      if (split.each[rowId]) _eachRow(sec, ps, cid, a, view, rowId);
      else _groupRow(sec, ps, cid, a, view, split, rowId);
    });
  }

  return { draw: draw };
})();
