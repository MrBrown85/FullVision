// @ts-check
/* A Text answer assessed by level, in the quiz's card (Quiz Answers Board, slice T8; docs/decisions/
   2026-12-08-quiz-text-by-level.md): the four levels to pick from, By Student and By Question, with the descriptor of
   the one given under them; the level's name as a chip where a points figure would be; and on the results screen the
   level read only. A level picked saves at once (QuizTries.level, level_quiz_answer; call 3 of the board's calls);
   pressed again it is taken away and the answer waits again. What a level does to the competency's suggestion is
   shared/calc.js's (QUIZ_LEVEL_RULES); nothing here works out a grade. Every word through esc. */
import { esc } from '../shared/html.ts';

export const QuizCardLevel = (function () {
  'use strict';

  const G = window;

  /** The level an answer was given, 1 to 4, or 0.*/
  const given = (a: QzTryAnswer | null | undefined) =>
    a && (a.given_level as number) >= 1 && (a.given_level as number) <= 4 ? Number(a.given_level) : 0;

  /** A level's name as a coloured chip, or '' with none.*/
  const chip = (n: number) =>
    n >= 1 && n <= 4 ? '<span class="quiz-lv l' + n + '">' + esc(scoreLevelText(n, 0)) + '</span>' : '';

  /** The mark beside a level-assessed answer: a dot in its level's colour, named by it, or the mark for waiting or
   * blank.*/
  const mark = (r: CalcQuizMark) =>
    r.result === 'level'
      ? '<span class="quiz-mk is-level l' +
        r.level +
        '" role="img" aria-label="' +
        esc(scoreLevelText(r.level!, 0)) +
        '"></span>'
      : G.QuizResults.parts.mark(r.result);

  /** What a competency's suggestion is made of (calc.js quizCompetencyEvidence): "3 / 4", "3 / 4 · Developing", or
   * "Developing" alone where levels are its only evidence.*/
  function evidence(c: CalcQuizCompetency) {
    const e = G.quizCompetencyEvidence(c);
    const words = e.levels.map((n: number) => G.scoreLevelText(n, 0));
    const points = e.points ? [G.QuizCardGradeDraw.kit.outOf(e.points.earned, e.points.possible)] : [];
    return points.concat(words).join(' · ');
  }

  /** The four levels for one answer, the one given pressed, and that level's descriptor under them. `label` names the
   * group: "Level for Question 3, Ava Lee".*/
  function pick(attempt: string, q: QuizQuestion, a: QzTryAnswer, label: string) {
    const now = given(a);
    const at = ' data-attempt="' + esc(attempt) + '" data-q="' + esc(q.id) + '"';
    const desc = now ? ((q.body && q.body.levels) || [])[now - 1] : '';
    return (
      '<div class="quiz-assess quiz-level"><span class="quiz-assess-label">Level</span>' +
      '<div class="rsg-levels quiz-level-pick" role="group" aria-label="' +
      esc(label) +
      '">' +
      [1, 2, 3, 4]
        .map(
          n =>
            (n > 1 ? '<span class="rsg-level-sep" aria-hidden="true"></span>' : '') +
            '<button type="button" class="rsg-level l' +
            n +
            (now === n ? ' active' : '') +
            '" data-ql="level"' +
            at +
            ' data-level="' +
            n +
            '" aria-pressed="' +
            (now === n) +
            '">' +
            esc(scoreLevelText(n, 0)) +
            '</button>',
        )
        .join('') +
      '</div>' +
      (desc ? '<p class="quiz-level-desc">' + esc(desc) + '</p>' : '') +
      '</div>'
    );
  }

  /** A level pressed: given, or taken away when it was the one given; then the card drawn again with the focus on it.
   **/
  function _press(el: HTMLElement) {
    const mount = el.closest('.quiz-grade') as HTMLElement | null;
    if (!mount) return;
    const d = el.dataset;
    const level = Number(d.level);
    const again = el.getAttribute('aria-pressed') === 'true';
    const aid = mount.dataset.aid || '';
    // The same button after the redraw, by its data- attributes (QuizCardGrade.same escapes them).
    const focus = G.QuizCardGrade.same(el);
    G.QuizTries.level(mount.dataset.cid!, aid, d.attempt!, d.q!, again ? null : level).then(() =>
      G.QuizCardGrade.redraw(aid, focus),
    );
  }

  function _click(e: Event) {
    const t = e.target as HTMLElement;
    const el = t.closest ? (t.closest('[data-ql="level"]') as HTMLElement | null) : null;
    if (el) _press(el);
  }
  document.addEventListener('click', _click);

  return { given: given, chip: chip, mark: mark, pick: pick, evidence: evidence };
})();

window.QuizCardLevel = QuizCardLevel; // bridge until the classic files that read it import it
