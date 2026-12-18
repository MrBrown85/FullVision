// @ts-check
/* team-asking.js — Groups Asking (artboard 71): "3 Groups Asking to Work Together", the dialog the assignment
   card's button and the Inbox card open. Each group is its faces, names and what it has added so far, with Say
   No, Change (Change Groups on that group, artboard 58), OK, then Later and OK All 3. Answers go through
   TeamRequests.answer and okAll; the list empties as groups are answered, and the dialog closes with the last.
   Behind the build flag workTogether.

   Built the way docs/screens.md describes: one state object, view(state) draws the whole dialog with html`…`,
   one click listener answers the data-action buttons, and each answer loads the list again and draws it again.

   TeamAsking.open(cid, aid)   draws the dialog for one piece; false when no group is asking on it. */
import { TeamDialog } from './team-dialog.ts';
import { TeamTeacherModel } from './team-teacher-model.ts';
import { html, raw, setHtml } from '../shared/html.ts';

export type AskState = {
  cid: string;
  aid: string;
  course: string;
  piece: { title: string; groups: TeamAsk[] };
  markId: string;
  busy: boolean;
  dlg: { el: HTMLElement; close: () => void } | null;
};

export const TeamAsking = (function () {
  'use strict';

  const CHECK = raw(
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7"></path></svg>',
  );
  const CROSS = raw(
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M18 6L6 18"></path><path d="M6 6l12 12"></path></svg>',
  );
  const PENCIL = raw(
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"></path><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"></path></svg>',
  );

  /** The dialog's state: the piece, the groups still asking, the group to mark as changed, and an answer on its way.
   */

  /**
   * One student's face and name.
   **/
  const chipView = (m: { name: string; initials: string }, i: number) =>
    html`<span class="team-chip"><span class="tt-face ${TeamTeacherModel.faceClass(i)}">${m.initials}</span>${m.name}</span>`;

  /** One group asking: its faces and names, what it has added, and its three answers.
   **/
  const rowView = (g: TeamAsk, marked: boolean) => html`
    <div class="team-ask-row" data-team-id="${g.id}" data-team-asked="${g.askedAt || ''}">
      <div class="team-ask-main">
        <div class="team-chips">${g.members.map(chipView)}</div>
        <span class="team-ask-note">${TeamTeacherModel.noteOf(g, false)}</span>
        ${marked && html`<span class="team-ask-changed">Changed · Check Again</span>`}
      </div>
      <button type="button" class="tt-btn team-btn-no" data-action="teamAskNo">${CROSS}Say No</button>
      <button type="button" class="tt-btn" data-action="teamAskChange">${PENCIL}Change</button>
      <button type="button" class="tt-btn team-btn-ok" data-action="teamAskOk">${CHECK}OK</button>
    </div>`;

  /** The whole inside of the dialog.*/
  function view(s: AskState) {
    const n = s.piece.groups.length;
    return html`
      <div class="team-head">
        <div class="team-head-text">
          <span class="team-title" id="team-ask-title">${n} ${n === 1 ? 'Group' : 'Groups'} Asking to Work Together</span>
          <span class="team-sub">${s.piece.title + (s.course ? ' · ' + s.course : '')}</span>
        </div>
        <button type="button" class="team-x" data-action="teamAskLater" aria-label="Close">${CROSS}</button>
      </div>
      <div class="team-body team-ask-list">${s.piece.groups.map(g => rowView(g, g.id === s.markId))}</div>
      <div class="team-foot">
        <span class="team-grow"></span>
        <button type="button" class="tt-btn tt-btn-quiet" data-action="teamAskLater">Later</button>
        <button type="button" class="tt-btn tt-btn-primary" data-action="teamAskOkAll" data-team-first>${CHECK}${n === 1 ? 'OK' : 'OK All ' + n}</button>
      </div>`;
  }

  function open(cid: string, aid: string) {
    return load(cid, aid).then(function (piece) {
      if (!piece) return false;
      const course = (typeof COURSES !== 'undefined' && COURSES[cid] && COURSES[cid].name) || '';
      const state: AskState = { cid, aid, course, piece, markId: '', busy: false, dlg: null };
      const dlg = TeamDialog.open({
        id: 'team-asking',
        width: 760,
        labelledBy: 'team-ask-title',
        html: String(view(state)),
      });
      state.dlg = dlg;
      dlg.el.addEventListener('click', e => click(state, e));
      return true;
    });
  }

  function load(cid: string, aid: string) {
    return TeamRequests.asking(cid).then(
      function (list) {
        const piece = list.find(p => p.assessmentId === aid);
        return piece && piece.groups.length ? piece : null;
      },
      () => null,
    );
  }

  /** Draws the dialog again from the state, and puts the focus on OK All.*/
  function draw(s: AskState) {
    if (!s.dlg) return;
    const box = s.dlg.el.querySelector('.team-dialog');
    if (box) setHtml(box, view(s));
    const first = s.dlg.el.querySelector('[data-team-first]') as HTMLElement | null;
    if (first) first.focus({ preventScroll: true });
  }

  /** Loads what is still asking and draws it; the dialog closes with the last group.
   *@param markId the group to mark as changed, or '' */
  function reload(s: AskState, markId: string) {
    return load(s.cid, s.aid).then(function (piece) {
      if (window.TeamHooks) TeamHooks.changed(s.cid);
      if (!piece) return s.dlg && s.dlg.close();
      Object.assign(s, { piece, markId });
      draw(s);
    });
  }

  /** Sends an answer, then draws the list again. A group that gained or lost someone after the list was drawn is
   * refused with `changed`: it is drawn again, marked, and asks again.
   **/
  function answer(s: AskState, sent: Promise<unknown>, id: string) {
    s.busy = true;
    sent.then(
      function () {
        s.busy = false;
        return reload(s, '');
      },
      function (err: (Error & { code?: string; teamId?: string }) | null) {
        s.busy = false;
        const changed = err && err.code === 'changed';
        return reload(s, changed ? err.teamId || id : '');
      },
    );
  }

  /** What each button does. `id` is its group, and `asked` the group as the teacher saw it.
   **/
  const ACTIONS: Record<string, (s: AskState, id: string, asked: string) => void> = {
    teamAskLater: s => s.dlg && s.dlg.close(),
    teamAskNo: (s, id, asked) => answer(s, TeamRequests.answer(s.cid, s.aid, id, 'no', asked), id),
    teamAskOk: (s, id, asked) => answer(s, TeamRequests.answer(s.cid, s.aid, id, 'ok', asked), id),
    teamAskOkAll: (s, id) => answer(s, TeamRequests.okAll(s.cid, s.aid), id),
    teamAskChange(s, id) {
      if (s.dlg) s.dlg.close();
      // Back from Change Groups: the list again if a group is still asking.
      const then = () => {
        open(s.cid, s.aid);
        if (window.TeamHooks) TeamHooks.changed(s.cid);
      };
      if (window.TeamChangeDialog) TeamChangeDialog.open(s.cid, s.aid, { focusTeam: id, then });
    },
  };

  /**
   * The one click listener: the button's data-action names what to do.
   **/
  function click(s: AskState, e: MouseEvent) {
    const btn = (e.target as Element).closest('[data-action]') as HTMLElement | null;
    const act = btn && ACTIONS[btn.getAttribute('data-action') || ''];
    if (!btn || !act || s.busy) return;
    const row = btn.closest('[data-team-id]');
    act(s, row ? row.getAttribute('data-team-id') || '' : '', row ? row.getAttribute('data-team-asked') || '' : '');
  }

  return { open: open };
})();

window.TeamAsking = TeamAsking; // bridge until the classic files that read it import it
