// @ts-check
/* team-phone-change.js — Change on the phone's Groups Asking sheet: a short list to move one student of the
   group (artboard 72 has no screen for it, so it is as plain as the phone's other lists). Tap a student, then
   where they go: another group, a new group, or Not in a Group. Saved through TeamRequests.changeGroups; a
   graded student is held by the seam, so nothing here moves a grade. Back goes to the list of groups asking.
   Behind the build flag workTogether.

   TeamPhoneChange.open(cid, aid, teamId)   the list of the group's students, in the group's order */
import { esc } from '../shared/html.ts';

export const TeamPhoneChange = (function () {
  'use strict';

  function groupsOf(cid: string, aid: string): string[][] {
    var a = (getAssessments(cid) || []).find(function (x: FvAssessment) {
      return x && x.id === aid;
    });
    var lists = a ? (a.collaboration === 'pair' ? a.pairs : a.collaboration === 'group' ? a.groups : []) : [];
    return (Array.isArray(lists) ? lists : []).filter(Array.isArray).map(function (g: string[]) {
      return g.slice();
    });
  }

  function nameOf(cid: string, sid: string) {
    var st = (getStudents(cid) || []).find(function (s: FvStudent) {
      return s.id === sid;
    });
    return st ? displayName(st) : 'A Student';
  }

  function row(label: string, attrs: string) {
    return '<button type="button" class="m-team-pick" ' + attrs + '>' + esc(label) + '</button>';
  }

  function sheet(title: string, sub: string, rows: string, cid: string, aid: string) {
    return (
      '<div class="m-team-sheet" data-cid="' +
      esc(cid) +
      '" data-aid="' +
      esc(aid) +
      '" role="dialog" aria-modal="true" aria-labelledby="m-team-title">' +
      '<div class="m-team-head"><div class="m-team-title-box"><span class="m-team-title" id="m-team-title">' +
      esc(title) +
      '</span><span class="m-team-sub">' +
      esc(sub) +
      '</span></div>' +
      '<button type="button" class="m-team-all is-quiet" data-team-back>Back</button></div>' +
      rows +
      '</div>'
    );
  }

  function whoHtml(cid: string, aid: string, members: string[]) {
    var rows = members
      .map(function (sid) {
        return row(nameOf(cid, sid), 'data-team-who="' + esc(sid) + '"');
      })
      .join('');
    return sheet('Change Group', 'Tap a student to move them to another group.', rows, cid, aid);
  }

  function whereHtml(cid: string, aid: string, sid: string, cols: string[][]) {
    var rows = cols
      .map(function (g, i) {
        if (g.indexOf(sid) >= 0) return '';
        var names = g.map(function (x) {
          return nameOf(cid, x).split(' ')[0];
        });
        return row(TeamTeacherModel.listNames(names), 'data-team-to="' + i + '"');
      })
      .join('');
    rows += row('New Group', 'data-team-to="new"') + row('Not in a Group', 'data-team-to="none"');
    return sheet('Move ' + nameOf(cid, sid).split(' ')[0] + ' To', nameOf(cid, sid), rows, cid, aid);
  }

  function open(cid: string, aid: string, teamId: string) {
    var made = TeamRequests.madeByStudents(cid, aid).find(function (t) {
      return t.id === teamId;
    });
    var members = made ? made.members : [];
    var box = document.querySelector('#m-sheet-container .m-sheet-content') as HTMLElement | null;
    if (!box || !members.length) return;
    // html-safe: whoHtml and whereHtml escape every name
    box.innerHTML = whoHtml(cid, aid, members);
    var held = box;
    held.addEventListener('click', function handle(e) {
      var el = (e.target as Element).closest('button') as HTMLElement | null;
      if (!el) return;
      if (el.hasAttribute('data-team-back')) {
        held.removeEventListener('click', handle);
        void TeamPhone.redraw(cid, aid);
      } else if (el.hasAttribute('data-team-who')) {
        // html-safe: whereHtml escapes every name
        held.innerHTML = whereHtml(cid, aid, el.getAttribute('data-team-who') || '', groupsOf(cid, aid));
        held.setAttribute('data-team-sid', el.getAttribute('data-team-who') || '');
      } else if (el.hasAttribute('data-team-to')) {
        held.removeEventListener('click', handle);
        save(cid, aid, held.getAttribute('data-team-sid') || '', el.getAttribute('data-team-to') || '');
      }
    });
  }

  function save(cid: string, aid: string, sid: string, to: string) {
    var cols = TeamTeacherModel.move(groupsOf(cid, aid), sid, to === 'new' || to === 'none' ? to : Number(to));
    TeamRequests.changeGroups(
      cid,
      aid,
      cols.filter(function (g) {
        return g.length >= 2;
      }),
    ).then(
      function () {
        return TeamPhone.redraw(cid, aid);
      },
      function () {
        return TeamPhone.redraw(cid, aid);
      },
    );
  }

  return { open: open };
})();

window.TeamPhoneChange = TeamPhoneChange; // bridge until the classic files that read it import it
