// @ts-check
/* send-ask.ts: the question over a card, Withdraw Work? or Replace Photos?, and what a refused Withdraw said (S5-F3;
   s/send.ts asks and answers it). The words are Colin's (ruling 102, s8-f1-wording-draft.md items 3 and 4); the page
   never names the teacher (ruling 112). */
import { html } from '../shared/html.ts';

const TEACHER = 'your teacher';
const LATER = 'After grading starts, ask ' + TEACHER + ' instead.';
const NO_WAY_BACK = 'Deleted photos cannot be restored.';

/** The question, or '' when there is nothing in to ask about. */
export function askHtml(q: StudentSendAsk, p: SvPiece | null): string {
  if (!p) return '';
  const sent = p.send && p.send.sent;
  if (q.run) {
    // A recording: photos or writing handed in beside it stay in.
    const stays = !!sent && (sent.pages > 0 || sent.writing > 0);
    return sheetHtml('Withdraw Work?', stays ? LATER : returns(p), 'Withdraw', 'Cancel', true);
  }
  // What a real Withdraw's refusal says, over the card, with one way out.
  if (q.kind === 'said') return sheetHtml(q.title, q.text, '', 'OK', false);
  if (!sent) return '';
  // A real Withdraw on its way: the same question, its buttons held until the answer.
  if (q.kind === 'unsend')
    return sheetHtml(
      'Withdraw Work?',
      withdrawWords(p, sent),
      q.busy ? 'Withdrawing…' : 'Withdraw',
      'Cancel',
      true,
      q.busy,
    );
  return sheetHtml('Replace Photos?', replaceWords(p, sent), 'Replace Photos', 'Cancel', false);
}

type Sent = NonNullable<NonNullable<SvPiece['send']>['sent']>;

const returns = (p: SvPiece) => p.title + ' returns to Assignments. ' + LATER;

function photosAre(sent: Sent) {
  const mine = sent.pages - sent.teacherPages;
  return mine === 1 ? 'Your photo is' : 'Your ' + mine + ' photos are';
}

function withdrawWords(p: SvPiece, sent: Sent) {
  if (sent.teacherPages > 0) {
    const stay =
      sent.teacherPages === 1
        ? 'The page ' + TEACHER + ' added stays.'
        : 'The ' + sent.teacherPages + ' pages ' + TEACHER + ' added stay.';
    return photosAre(sent) + ' deleted. ' + stay + ' ' + NO_WAY_BACK;
  }
  if (!sent.pages) return returns(p); // writing alone: it is the student's draft again
  return photosAre(sent) + ' deleted and ' + p.title + ' returns to Assignments. ' + NO_WAY_BACK + ' ' + LATER;
}

function replaceWords(p: SvPiece, sent: Sent) {
  const late = p.send!.lateNow ? ' The due date has passed, so the new photos are marked Late.' : '';
  return photosAre(sent) + ' deleted when the new photos are handed in. ' + NO_WAY_BACK + late;
}

/* The question over the card, as the board's action sheet: the question
   and its answer in one card (Withdraw in red), the way out in its own card
   under it. `yes` '' draws only the way out. */
function sheetHtml(title = '', body = '', yes: string, no: string, danger: boolean, busy?: boolean): string {
  const held = busy ? 'disabled' : '';
  const answer = html`<button
    type="button"
    class="sp-btn sp-send-ask-yes${danger ? ' sp-send-ask-danger' : ''}"
    data-act="send-ask-yes"
    ${held}
  >
    ${yes}
  </button>`;
  return String(
    html`<button
        type="button"
        class="sp-sheet-back"
        data-act="send-ask-no"
        aria-label="Close"
        tabindex="-1"
      ></button>
      <div
        class="sp-sheet sp-send-ask"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="sp-send-ask-title"
        aria-describedby="sp-send-ask-body"
      >
        <div class="sp-send-ask-card">
          <h2 class="sp-sheet-title" id="sp-send-ask-title" tabindex="-1">${title}</h2>
          <p class="sp-send-ask-body" id="sp-send-ask-body">${body}</p>
          ${yes ? answer : ''}
        </div>
        <button type="button" class="sp-btn sp-send-ask-no" data-act="send-ask-no" ${held}>${no}</button>
      </div>`,
  );
}
