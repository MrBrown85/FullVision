// @ts-check
/* team-phone-change.ts — Change on the phone's Groups Asking sheet: a short list to move one student of the
   group (artboard 72 has no screen for it, so it is as plain as the phone's other lists). Tap a student, then
   where they go: another group, a new group, or Not in a Group. Saved through saveTeams (data-api/); a
   graded student is held there, so nothing here moves a grade. Back goes to the list of groups asking.
   Behind the build flag workTogether.

   TeamPhoneChange.open(cid, aid, teamId)   the list of the group's students, in the group's order */
import { readTeamWork, saveTeams, type Teams } from '../data-api/changeGroups.ts';
import { toAssessmentId, toClassId, toStudentId } from '../data-api/ids.ts';
import { readStudents } from '../data-api/students.ts';
import { draftOf, movedTo } from '../features/work-groups/model/change.ts';
import { listed, nameOr } from '../features/work-groups/model/labels.ts';
import { esc } from '../shared/html.ts';
import { TeamPhone } from './team-phone.ts';

export const TeamPhoneChange = (function () {
  'use strict';

  function workOn(cid: string, aid: string) {
    return readTeamWork(toClassId(cid), toAssessmentId(aid));
  }

  function nameOf(cid: string, sid: string) {
    return nameOr(readStudents(toClassId(cid), 'lastName').find(({ id }) => id === sid)?.name);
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

  function whoHtml(cid: string, aid: string, members: readonly string[]) {
    const rows = members
      .map(function (sid) {
        return row(nameOf(cid, sid), 'data-team-who="' + esc(sid) + '"');
      })
      .join('');
    return sheet('Change Group', 'Tap a student to move them to another group.', rows, cid, aid);
  }

  function whereHtml(cid: string, aid: string, sid: string, cols: Teams) {
    let rows = cols
      .map(function (g, i) {
        if (g.some(id => id === sid)) return '';
        const names = g.map(function (x) {
          return nameOf(cid, x).split(' ')[0];
        });
        return row(listed(names), 'data-team-to="' + i + '"');
      })
      .join('');
    rows += row('New Group', 'data-team-to="new"') + row('Not in a Group', 'data-team-to="none"');
    return sheet('Move ' + nameOf(cid, sid).split(' ')[0] + ' To', nameOf(cid, sid), rows, cid, aid);
  }

  function open(cid: string, aid: string, teamId: string) {
    const members = workOn(cid, aid)?.made.find(({ team }) => team === teamId)?.studentIds ?? [];
    const box = document.querySelector('#m-sheet-container .m-sheet-content') as HTMLElement | null;
    if (!box || !members.length) return;
    // html-safe: whoHtml and whereHtml escape every name
    box.innerHTML = whoHtml(cid, aid, members);
    const held = box;
    held.addEventListener('click', function handle(e) {
      const el = (e.target as Element).closest('button') as HTMLElement | null;
      if (!el) return;
      if (el.hasAttribute('data-team-back')) {
        held.removeEventListener('click', handle);
        void TeamPhone.redraw(cid, aid);
      } else if (el.hasAttribute('data-team-who')) {
        // html-safe: whereHtml escapes every name
        held.innerHTML = whereHtml(cid, aid, el.getAttribute('data-team-who') || '', workOn(cid, aid)?.teams ?? []);
        held.setAttribute('data-team-sid', el.getAttribute('data-team-who') || '');
      } else if (el.hasAttribute('data-team-to')) {
        held.removeEventListener('click', handle);
        save(cid, aid, held.getAttribute('data-team-sid') || '', el.getAttribute('data-team-to') || '');
      }
    });
  }

  function save(cid: string, aid: string, sid: string, to: string) {
    const work = workOn(cid, aid);
    if (!work) return void TeamPhone.redraw(cid, aid);
    const moved = movedTo(draftOf(work), toStudentId(sid), to === 'new' || to === 'none' ? to : Number(to));
    void saveTeams(toClassId(cid), toAssessmentId(aid), moved.teams).then(() => TeamPhone.redraw(cid, aid));
  }

  return { open: open };
})();

window.TeamPhoneChange = TeamPhoneChange; // bridge until the classic files that read it import it
