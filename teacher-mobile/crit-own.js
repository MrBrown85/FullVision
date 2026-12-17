// @ts-check
/* crit-own.js — the phone's Line for One Student (Nov 24 2026): on a pair or
   group's card, a line under a rubric criterion's comment for one member
   alone (rubric_score.own_comment; the desktop's is teacher/crit-comment.js).
   tab-grade.js draws it through html, and passes its taps, typing and
   leaving here. */
export const MCritOwn = (function () {
  'use strict';

  // What tab-grade.js lends (configure, at its load).
  /** @type {any} */
  var _deps = {
    findCriterion: function () {
      return null;
    },
    assessmentById: function () {
      return null;
    },
    syncReturnBar: function () {},
    fit: function () {},
    timers: {},
  };
  /** @param {Record<string, unknown>} deps */
  function configure(deps) {
    Object.keys(deps || {}).forEach(function (k) {
      _deps[k] = deps[k];
    });
  }
  /** @param {string} s */
  function _esc(s) {
    return /** @type {any} */ (window).MComponents.esc(s);
  }

  /* On pair or group work, a line under the criterion's comment for one
     member alone (rubric_score.own_comment, as the desktop's Line for One
     Student): it prints only on their sheet and shows only on their page,
     and the group's grade is never copied over it. On a group's card the
     members who take its grade (not Missing or Excused) each have a name
     under the comment; tapped, it opens that member's box. */
  /** @param {string} cid @param {FvAssessment | null | undefined} a @param {string} sid @param {FvCriterion} crit */
  function _critOwnMembers(cid, a, sid, crit) {
    if (!a || !isLinkedGroupMember(cid, a.id, sid)) return { group: false, ids: [sid] };
    // A row that is the member's own (graded for each student, or they are
    // apart on it; grade-group-rows.js): the line is theirs alone.
    if (isRowForEachStudent(cid, a, crit.id) || isApartOnRow(cid, a, sid, crit.id))
      return { group: false, own: true, ids: [sid] };
    var g = getCollabGroupOf(a, sid);
    return {
      group: true,
      // Not a member apart on this row: their line is in their own part, under their own row.
      ids: ((g && g.members) || []).filter(function (m) {
        return isLinkedGroupMember(cid, a.id, m) && !isGroupWithheld(cid, m, a.id) && !isApartOnRow(cid, a, m, crit.id);
      }),
    };
  }
  /** @param {string} cid @param {string} sid @param {string} aid @param {FvCriterion} crit */
  function _critOwnLines(cid, sid, aid, crit) {
    var a = _deps.assessmentById(cid, aid);
    return _critOwnMembers(cid, a, sid, crit).ids.filter(function (m) {
      return !!getRubricCriterionOwn(cid, m, aid, crit);
    });
  }
  /* One member's box: named "<Name> Only", or not named on a row that is the
     member's own (their part of a group's split card already names them). */
  // html-safe: names and lines go through MC.esc; ids are ids; the rest is fixed markup.
  /** @param {FvStudent | undefined} st @param {string} m @param {FvAssessment} a @param {FvCriterion} crit @param {string} text @param {boolean} own */
  function _critOwnBoxHtml(st, m, a, crit, text, own) {
    return (
      '<label class="m-crit-own"' +
      (text ? '' : ' hidden') +
      '>' +
      (own ? '' : '<span class="m-crit-own-label">' + _esc((st ? displayNameWithLast(st) : '') + ' Only') + '</span>') +
      '<textarea class="m-crit-own-input" rows="1" maxlength="500" placeholder="' +
      _esc('Only on ' + (st ? displayNameFirst(st) : '') + '\u2019s sheet and page') +
      '" data-sid="' +
      m +
      '" data-aid="' +
      a.id +
      '" data-critid="' +
      crit.id +
      '">' +
      _esc(text) +
      '</textarea></label>'
    );
  }
  // html-safe: names and lines go through MC.esc; ids are ids; _critOwnBoxHtml is checked; the rest is fixed markup.
  /** @param {string} cid @param {string} sid @param {FvAssessment} a @param {FvCriterion} crit */
  function _critOwnHtml(cid, sid, a, crit) {
    var who = _critOwnMembers(cid, a, sid, crit);
    var students = getStudents(cid);
    var html = '';
    var buttons = '';
    var any = false;
    who.ids.forEach(function (m) {
      var st = students.find(function (/** @type {FvStudent} */ x) {
        return x.id === m;
      });
      var text = getRubricCriterionOwn(cid, m, a.id, crit);
      if (text) any = true;
      if (!text && !who.group && !who.own) return;
      html += _critOwnBoxHtml(st, m, a, crit, text, !!who.own);
      if (who.group)
        buttons +=
          '<button type="button" class="m-crit-own-btn" data-action="m-grade-crit-own" data-own="' +
          m +
          '"' +
          (text ? ' hidden' : '') +
          '>' +
          _esc(st ? displayNameFirst(st) : '') +
          '</button>';
    });
    if (!html) return '';
    var open = any || !!getRubricCriterionComment(cid, sid, a.id, crit);
    return (
      '<div class="m-crit-own-wrap' +
      (who.own ? ' is-own' : '') +
      '"' +
      (open ? '' : ' hidden') +
      '>' +
      html +
      (buttons
        ? '<div class="m-crit-each"><span class="m-crit-each-label">Line for One Student</span>' + buttons + '</div>'
        : '') +
      '</div>'
    );
  }
  // A member's name tapped: their box opens, the cursor in it.
  /** @param {HTMLElement} btn */
  function openCritOwn(btn) {
    /** @type {HTMLElement | null} */
    var wrap = btn.closest('.m-crit-own-wrap');
    /** @type {HTMLTextAreaElement | null} */
    var box = wrap && wrap.querySelector('.m-crit-own-input[data-sid="' + btn.dataset.own + '"]');
    if (!box) return;
    /** @type {HTMLElement} */ (box.closest('.m-crit-own')).hidden = false;
    btn.hidden = true;
    box.focus();
  }
  /* The comment button on a member's own row (grade-group-rows.js): it opens
     their line, the cursor in it. False on any other row. */
  /** @param {HTMLElement} btn */
  function openOwnRow(btn) {
    /** @type {HTMLElement | null} */
    var group = btn.closest('.m-crit-group');
    /** @type {HTMLElement | null} */
    var wrap = group && group.querySelector('.m-crit-own-wrap.is-own');
    /** @type {HTMLTextAreaElement | null} */
    var box = wrap && wrap.querySelector('.m-crit-own-input');
    if (!box) return false;
    /** @type {HTMLElement} */ (wrap).hidden = false;
    /** @type {HTMLElement} */ (box.closest('.m-crit-own')).hidden = false;
    box.focus();
    return true;
  }
  /** @param {string} cid @param {HTMLTextAreaElement} el */
  function _saveCritOwn(cid, el) {
    var key = 'own:' + el.dataset.sid + ':' + el.dataset.aid + ':' + el.dataset.critid;
    clearTimeout(_deps.timers[key]);
    delete _deps.timers[key];
    var found = _deps.findCriterion(cid, el.dataset.aid, el.dataset.critid);
    if (!found) return;
    var text = el.value.trim();
    if (
      text ===
      getRubricCriterionOwn(
        cid,
        /** @type {string} */ (el.dataset.sid),
        /** @type {string} */ (el.dataset.aid),
        found.crit,
      )
    )
      return;
    /** @type {any} */ (window).Grader.setCriterionOwn(cid, el.dataset.sid, el.dataset.aid, el.dataset.critid, text);
    var group = el.closest('.m-crit-group');
    var btn = group && group.querySelector('.m-crit-comment-btn');
    /** @type {HTMLElement | null} */
    var card = el.closest('.m-swiper-card');
    if (btn && card) {
      // Whose row it is: the member's own on a group's split card, else the card's.
      var sid = /** @type {string} */ (/** @type {Element} */ (group).getAttribute('data-sid') || card.dataset.sid);
      var has =
        !!getRubricCriterionComment(cid, sid, /** @type {string} */ (el.dataset.aid), found.crit) ||
        _critOwnLines(cid, sid, /** @type {string} */ (el.dataset.aid), found.crit).length > 0;
      btn.classList.toggle('is-on', has);
    }
    _deps.syncReturnBar();
  }
  // Left empty: back behind the member's name.
  /** @param {HTMLTextAreaElement} el */
  function _closeEmptyCritOwn(el) {
    if (el.value.trim()) return;
    /** @type {HTMLElement | null} */
    var label = el.closest('.m-crit-own');
    /** @type {HTMLElement | null} */
    var wrap = el.closest('.m-crit-own-wrap');
    if (wrap && wrap.classList.contains('is-own')) return void (wrap.hidden = true);
    /** @type {HTMLElement | null} */
    var btn = wrap && wrap.querySelector('.m-crit-own-btn[data-own="' + el.dataset.sid + '"]');
    if (!btn) return;
    /** @type {HTMLElement} */ (label).hidden = true;
    btn.hidden = false;
  }

  // Typed in: saves a moment after the last key.
  /** @param {string} cid @param {HTMLTextAreaElement} el */
  function input(cid, el) {
    _deps.fit(el);
    var key = 'own:' + el.dataset.sid + ':' + el.dataset.aid + ':' + el.dataset.critid;
    clearTimeout(_deps.timers[key]);
    _deps.timers[key] = setTimeout(function () {
      _saveCritOwn(cid, el);
    }, 800);
  }

  return {
    configure: configure,
    html: _critOwnHtml,
    lines: _critOwnLines,
    open: openCritOwn,
    openOwnRow: openOwnRow,
    save: _saveCritOwn,
    closeEmpty: _closeEmptyCritOwn,
    input: input,
  };
})();

window.MCritOwn = MCritOwn; // bridge until the classic files that read it import it
