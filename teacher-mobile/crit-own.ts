// @ts-check
/* crit-own.js — the phone's Line for One Student (Nov 24 2026): on a pair or
   group's card, a line under a rubric criterion's comment for one member
   alone (rubric_score.own_comment; the desktop's is teacher/crit-comment.js).
   tab-grade.js draws it through html, and passes its taps, typing and
   leaving here. */
export const MCritOwn = (function () {
  'use strict';

  // What tab-grade.js lends (configure, at its load).
  type CritOwnDeps = {
    findCriterion: (
      cid: string,
      aid: string,
      critId: string,
    ) => {
      assessment: FvAssessment | null | undefined;
      rubric: FvRubric | null | undefined;
      crit: PhoneCriterion;
    } | null;
    assessmentById: (cid: string, aid: string | null | undefined) => FvAssessment | null | undefined;
    syncReturnBar: (scrolled?: boolean) => void;
    fit: (el: HTMLElement) => void;
    timers: Record<string, number>;
  };
  var _deps: CritOwnDeps = {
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
  function configure(deps: Partial<CritOwnDeps>) {
    Object.keys(deps || {}).forEach(function (k) {
      (_deps as Record<string, unknown>)[k] = (deps as Record<string, unknown>)[k];
    });
  }
  function _esc(s: string) {
    return window.MComponents.esc(s);
  }

  /* On pair or group work, a line under the criterion's comment for one
     member alone (rubric_score.own_comment, as the desktop's Line for One
     Student): it prints only on their sheet and shows only on their page,
     and the group's grade is never copied over it. On a group's card the
     members who take its grade (not Missing or Excused) each have a name
     under the comment; tapped, it opens that member's box. */
  function _critOwnMembers(cid: string, a: FvAssessment | null | undefined, sid: string, crit: FvCriterion) {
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
  function _critOwnLines(cid: string, sid: string, aid: string, crit: FvCriterion) {
    var a = _deps.assessmentById(cid, aid);
    return _critOwnMembers(cid, a, sid, crit).ids.filter(function (m) {
      return !!getRubricCriterionOwn(cid, m, aid, crit);
    });
  }
  /* One member's box: named "<Name> Only", or not named on a row that is the
     member's own (their part of a group's split card already names them). */
  // html-safe: names and lines go through MC.esc; ids are ids; the rest is fixed markup.
  function _critOwnBoxHtml(
    st: FvStudent | undefined,
    m: string,
    a: FvAssessment,
    crit: FvCriterion,
    text: string,
    own: boolean,
  ) {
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
  function _critOwnHtml(cid: string, sid: string, a: FvAssessment, crit: FvCriterion) {
    var who = _critOwnMembers(cid, a, sid, crit);
    var students = getStudents(cid);
    var html = '';
    var buttons = '';
    var any = false;
    who.ids.forEach(function (m) {
      var st = students.find(function (x: FvStudent) {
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
  function openCritOwn(btn: HTMLElement) {
    var wrap: HTMLElement | null = btn.closest('.m-crit-own-wrap');
    var box: HTMLTextAreaElement | null =
      wrap && wrap.querySelector('.m-crit-own-input[data-sid="' + btn.dataset.own + '"]');
    if (!box) return;
    (box.closest('.m-crit-own') as HTMLElement).hidden = false;
    btn.hidden = true;
    box.focus();
  }
  /* The comment button on a member's own row (grade-group-rows.js): it opens
     their line, the cursor in it. False on any other row. */
  function openOwnRow(btn: HTMLElement) {
    var group: HTMLElement | null = btn.closest('.m-crit-group');
    var wrap: HTMLElement | null = group && group.querySelector('.m-crit-own-wrap.is-own');
    var box: HTMLTextAreaElement | null = wrap && wrap.querySelector('.m-crit-own-input');
    if (!box) return false;
    (wrap as HTMLElement).hidden = false;
    (box.closest('.m-crit-own') as HTMLElement).hidden = false;
    box.focus();
    return true;
  }
  function _saveCritOwn(cid: string, el: HTMLTextAreaElement) {
    var key = 'own:' + el.dataset.sid + ':' + el.dataset.aid + ':' + el.dataset.critid;
    clearTimeout(_deps.timers[key]);
    delete _deps.timers[key];
    var found = _deps.findCriterion(cid, el.dataset.aid as string, el.dataset.critid as string);
    if (!found) return;
    var text = el.value.trim();
    if (text === getRubricCriterionOwn(cid, el.dataset.sid as string, el.dataset.aid as string, found.crit)) return;
    window.Grader.setCriterionOwn(cid, el.dataset.sid!, el.dataset.aid!, el.dataset.critid!, text);
    var group = el.closest('.m-crit-group');
    var btn = group && group.querySelector('.m-crit-comment-btn');
    var card: HTMLElement | null = el.closest('.m-swiper-card');
    if (btn && card) {
      // Whose row it is: the member's own on a group's split card, else the card's.
      var sid = ((group as Element).getAttribute('data-sid') || card.dataset.sid) as string;
      var has =
        !!getRubricCriterionComment(cid, sid, el.dataset.aid as string, found.crit) ||
        _critOwnLines(cid, sid, el.dataset.aid as string, found.crit).length > 0;
      btn.classList.toggle('is-on', has);
    }
    _deps.syncReturnBar();
  }
  // Left empty: back behind the member's name.
  function _closeEmptyCritOwn(el: HTMLTextAreaElement) {
    if (el.value.trim()) return;
    var label: HTMLElement | null = el.closest('.m-crit-own');
    var wrap: HTMLElement | null = el.closest('.m-crit-own-wrap');
    if (wrap && wrap.classList.contains('is-own')) return void (wrap.hidden = true);
    var btn: HTMLElement | null = wrap && wrap.querySelector('.m-crit-own-btn[data-own="' + el.dataset.sid + '"]');
    if (!btn) return;
    (label as HTMLElement).hidden = true;
    btn.hidden = false;
  }

  // Typed in: saves a moment after the last key.
  function input(cid: string, el: HTMLTextAreaElement) {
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
