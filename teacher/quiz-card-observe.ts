// @ts-check
/* Record an Observation for These N, on an answer several students gave (Quiz Answers Board, slice G5; Overrides of the
   board). A small dialog with the words filled in ("Question 3 of Plant Growth: answered “Roots.”") for the teacher
   to keep or change; Record for N Students writes one observation on each, linked to the quiz and the question's
   competency, through the app's addQuickOb. It is a private note: no report or comment offers it. Focus goes to the
   words, stays in the dialog, and returns to the link on close. Text reaches the HTML only through esc. */
import { esc } from '../shared/html.ts';

export const QuizCardObserve = (function () {
  'use strict';

  const G = window;

  /** Record one observation for each student. Answers how many were kept.*/
  function record(cid: string, a: FvAssessment, q: QuizQuestion, sids: string[], text: string) {
    const link = q.tag_id ? { competencyId: q.tag_id, level: null } : null;
    const ac = { assessmentId: a.id, assessmentTitle: a.title || '' };
    return sids.filter(sid => G.addQuickOb(cid, sid, text, [], 'note', null, Object.assign({}, ac), link) !== false)
      .length;
  }

  /**
   * The dialog's markup: every text goes through esc.
   **/
  function _html(n: number, text: string) {
    return (
      '<div class="confirm-card quiz-obs-card"><div class="confirm-title" id="quiz-obs-title">Record an Observation</div>' +
      '<div class="confirm-message">' +
      esc('For the ' + G.QuizCardGradeDraw.kit.plural(n, 'student', 'students') + ' who gave this answer.') +
      '</div><textarea class="confirm-input quiz-obs-text" rows="3" aria-label="Observation">' +
      esc(text) +
      '</textarea><div class="confirm-actions"><button type="button" class="confirm-cancel" data-obs="cancel">Cancel</button>' +
      '<button type="button" class="confirm-ok primary" data-obs="ok">Record for ' +
      esc(G.QuizCardGradeDraw.kit.plural(n, 'Student', 'Students')) +
      '</button></div></div>'
    );
  }

  /** Open the dialog. The focus goes back to `link` as it closes: Safari gives a clicked button no focus to go back
   * to.*/
  function open(
    cid: string,
    a: FvAssessment,
    q: QuizQuestion,
    sids: string[],
    text: string,
    done: (n: number) => void,
    link: Element,
  ) {
    const back = FocusBack.from(link);
    const n = sids.length;
    const overlay = document.createElement('div');
    overlay.className = 'confirm-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'quiz-obs-title');
    G.QuizCardGrade.put(overlay, _html(n, text));
    document.body.appendChild(overlay);
    const field = overlay.querySelector('textarea') as HTMLTextAreaElement;
    const ok = overlay.querySelector('[data-obs="ok"]') as HTMLButtonElement;
    const close = () => {
      overlay.remove();
      document.removeEventListener('keydown', keys);
      back();
    };
    const keys = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return close();
      if (e.key !== 'Tab') return;
      const all = Array.from(overlay.querySelectorAll('textarea, button')) as HTMLElement[];
      const at = all.indexOf(document.activeElement as HTMLElement);
      const to = all[(at + (e.shiftKey ? -1 : 1) + all.length) % all.length];
      e.preventDefault();
      to.focus();
    };
    const sync = () => void (ok.disabled = !field.value.trim());
    field.addEventListener('input', sync);
    overlay.addEventListener('click', e => {
      const t = e.target as HTMLElement;
      if (t === overlay || t.dataset.obs === 'cancel') return close();
      if (t.dataset.obs !== 'ok' || ok.disabled) return;
      const kept = record(cid, a, q, sids, field.value);
      close();
      done(kept);
    });
    document.addEventListener('keydown', keys);
    sync();
    field.focus();
    field.setSelectionRange(field.value.length, field.value.length);
  }

  return { open: open, record: record };
})();

window.QuizCardObserve = QuizCardObserve; // bridge until the classic files that read it import it
