/* Withdraw and Replace: the question asked over the card, and what each answer does. s/send.ts hands over what it
   shares through shareSend() as it loads. */
import { askHtml } from './send-ask.ts';
import type { StudentSendState } from './send.ts';

interface SendParts {
  pageState: StudentSendState;
  pieceOf: (id: string) => SvPiece | null;
  open: (id: string, replace: boolean) => void;
  unsendReal: (id: string) => unknown;
}
let pageState: SendParts['pageState'];
let pieceOf: SendParts['pieceOf'];
let open: SendParts['open'];
let unsendReal: SendParts['unsendReal'];
export function shareSend(parts: SendParts) {
  pageState = parts.pageState;
  pieceOf = parts.pieceOf;
  open = parts.open;
  unsendReal = parts.unsendReal;
}

/* ── Withdraw and Replace (S5-F3), asked over the card ─────────── */

/* After an Withdraw: the piece is to do again, so the page goes to its card
   on Assignments (Outstanding or Upcoming by its due date), out of the
   sent card My Learning had open (Colin, 2026-11-14). A piece that is not
   to do (the teacher's pages keep it handed in) stays where it is. */
export function unsent(id: string) {
  const view =
    typeof (StudentPage as StudentPageFull).viewOf === 'function'
      ? (StudentPage as StudentPageFull).viewOf(pageState.S)
      : null;
  const p =
    view &&
    view.work.filter(function (x) {
      return x.id === id;
    })[0];
  const seg = p && p.kind !== 'sent' && typeof StudentPageView !== 'undefined' && StudentPageView.segmentOf(p, view!);
  if (!seg) return StudentPage.paint(pageState.S.card ? '.sp-piece-title' : '.sp-segment-on');
  pageState.S.tab = 'assignments';
  pageState.S.segment = seg;
  pageState.S.pick = id;
  pageState.S.card = '';
  StudentPage.paint('[data-piece="' + String(id).replace(/["\\]/g, '') + '"] .sp-piece-title');
}

export function ask(kind: string, id: string) {
  const p = pieceOf(id);
  if (!p || !p.send || !p.send.sent || !p.send.sent.canChange) return;
  pageState.S.sendAsk = { kind: kind, id: id };
  StudentPage.paint('#sp-send-ask-title');
}

/** Withdraw on a recording or a link, from its card or its own screens: the same question, and `run` on Withdraw.
    `from` is the button's data-act, which the focus goes back to on Cancel. */
export function askWithdraw(id: string, from: string, run: () => unknown) {
  if (!pieceOf(id)) return run();
  pageState.S.sendAsk = { kind: 'unsend', id: id, from: from, run: run };
  StudentPage.paint('#sp-send-ask-title');
}

export function answer(yes: boolean) {
  const q = pageState.S.sendAsk as StudentSendAsk | null;
  // An Withdraw on its way to the server: its buttons wait for the answer.
  if (q && q.busy) return;
  pageState.S.sendAsk = null;
  if (q && q.run) {
    StudentPage.paint(yes ? undefined : '[data-act="' + q.from + '"]');
    return yes ? q.run() : undefined;
  }
  if (!q || !yes || q.kind === 'said') {
    const piece = q ? '[data-piece="' + String(q.id).replace(/["\\]/g, '') + '"]' : '';
    StudentPage.paint(
      !q ? null : q.kind === 'said' ? piece + ' .sp-piece-title' : '[data-act="send-' + q.kind + '"]' + piece,
    );
    return;
  }
  const p = pieceOf(q.id);
  // Asked again at the press: grading may have started, or the piece closed, since the card was drawn.
  if (!p || !p.send || !p.send.sent || !p.send.sent.canChange) {
    StudentPage.paint();
    return;
  }
  if (q.kind === 'replace') {
    open(q.id, true);
    return;
  }
  if (!pageState.S.demo) return unsendReal(q.id);
  // Withdraw My Revision (S11-F2): the revision goes, and the piece needs its revision again.
  const revs =
    p.revision && typeof (StudentPage as StudentPageFull).demoRevisions === 'function'
      ? (StudentPage as StudentPageFull).demoRevisions(pageState.S)
      : null;
  if (revs && revs[q.id] && revs[q.id].revision) {
    revs[q.id].revision = null;
    unsent(q.id);
    return;
  }
  const rec = pageState.S.demoSent[q.id];
  if (rec && rec.teacherPages > 0) {
    // The teacher's pages stay, and the work stays handed in, as the teacher's (ruling 92).
    rec.pages = [];
    rec.teacherOnly = true;
    rec.note = '';
  } else {
    window.SendWriting.demoUnsent(pageState.S, pageState.S.page!.student.id, q.id, rec);
    delete pageState.S.demoSent[q.id];
  }
  unsent(q.id);
}

/* The question over the card (s/send-ask.ts). A recording asks it over its own screens too. */
export function dialogHtml(state: StudentSendDialogState) {
  const q = (state && state.sendAsk) as StudentSendAsk | null;
  return q && (state.screen === 'assignments' || q.run) ? askHtml(q, pieceOf(q.id)) : '';
}
