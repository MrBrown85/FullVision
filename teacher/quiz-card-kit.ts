// @ts-check
/* What a quiz's card shares between By Student, By Question and By Competency (Quiz Answers Board, batch C of the
   card fixes): the points box and how it is read, the comment box with its For the Student / Only Me switch, and which
   try and order a student's answers are read in. One of each, so the views draw and read them the same way. It builds
   markup and reads the page; it writes nothing and works out no grade (a box's points are kept to the question's by
   calc.js's quizGivenPoints). Every text goes through esc. Loads after teacher/quiz-card-grade-draw.js, whose icons
   and figures it uses. */
import { esc } from '../shared/html.ts';

export const QuizCardKit = (function () {
  'use strict';

  const G = window;

  /** The points box: −, the box, / max and +; typed, or by half a point; dashed while it has no points. `ns` names
   * the data attribute the card's handlers read (qg or qq), `step` and `typed` the action of the buttons and of the box,
   * `attrs` which answer or row it is, and `n` the question's number, which names the − and +.
   **/
  function ptsBox(
    o: { ns: string; step: string; typed: string; attrs: string; n: number },
    value: number | null,
    max: number,
    label: string,
  ) {
    const pts = G.QuizCardGradeDraw.kit.pts;
    const has = value != null;
    const at = o.attrs + ' data-max="' + max + '"';
    const step = (by: number, word: string, off: boolean) =>
      '<button type="button" class="quiz-grade-pts-btn" data-' +
      o.ns +
      '="' +
      o.step +
      '" data-by="' +
      by +
      '"' +
      at +
      ' aria-label="' +
      word +
      ' for Question ' +
      o.n +
      '"' +
      (off ? ' disabled' : '') +
      '>' +
      (by < 0 ? '−' : '+') +
      '</button>';
    return (
      '<span class="quiz-grade-pts" role="group" aria-label="' +
      esc(label) +
      '">' +
      step(-0.5, 'Half a Point Less', has && Number(value) <= 0) +
      '<input class="quiz-grade-pts-box" type="text" inputmode="decimal" placeholder="–" data-' +
      o.ns +
      '="' +
      o.typed +
      '"' +
      at +
      ' value="' +
      (has ? esc(pts(Number(value))) : '') +
      '" aria-label="' +
      esc(label) +
      '"><span class="quiz-grade-pts-max">/ ' +
      esc(pts(max)) +
      '</span>' +
      step(0.5, 'Half a Point More', has && Number(value) >= max) +
      '</span>'
    );
  }

  /** What a points box holds: a number kept to the question's points (data-max), null when it is blank, undefined when
   * it is not a number.*/
  function typedPoints(box: HTMLInputElement) {
    const text = box.value.trim().replace(',', '.');
    if (text !== '' && !isFinite(Number(text))) return undefined;
    return text === '' ? null : G.quizGivenPoints(Number(text), box.dataset.max);
  }

  /** The points a − or + beside a box asks for: half a point from what the box holds (+ on a blank box gives half a
   * point, − gives none), kept to the question's points. @param el the − or + */
  function steppedPoints(el: HTMLElement) {
    const box = el.parentElement?.querySelector('.quiz-grade-pts-box') as HTMLInputElement;
    const now = typedPoints(box);
    const by = Number(el.dataset.by);
    return G.quizGivenPoints(now == null ? (by > 0 ? 0.5 : 0) : now + by, el.dataset.max);
  }

  /** A comment and its For the Student / Only Me switch: on one student's answer, or on everyone in a By Question row.
   **/
  function noteBox(o: {
    ns: string;
    note: string;
    who: string;
    attrs: string;
    onlyMe: boolean;
    label: string;
    text: string;
    cls?: string;
  }) {
    const icons = G.QuizCardGradeDraw.kit.icons;
    const side = (me: boolean, icon: string, word: string) =>
      '<button type="button" class="seg-btn" data-' +
      o.ns +
      '="' +
      o.who +
      '"' +
      o.attrs +
      ' data-only="' +
      me +
      '" aria-pressed="' +
      (o.onlyMe === me) +
      '">' +
      icons[icon] +
      word +
      '</button>';
    return (
      '<div class="quiz-grade-note' +
      (o.cls ? ' ' + o.cls : '') +
      '"><textarea class="rsg-overall-comment" rows="2" data-' +
      o.ns +
      '="' +
      o.note +
      '"' +
      o.attrs +
      ' data-only="' +
      o.onlyMe +
      '" placeholder="' +
      esc(o.label) +
      '" aria-label="' +
      esc(o.label) +
      '">' +
      esc(o.text) +
      '</textarea><div class="seg seg-sm" role="group" aria-label="Who sees this comment">' +
      side(false, 'person', 'For the Student') +
      side(true, 'lock', 'Only Me') +
      '</div></div>'
    );
  }

  /** A bar with what was just done and its Undo. @param cls more classes, each after a space
   *@param data the Undo's data attribute */
  function undoBar(cls: string, said: string, data: string) {
    const icon = G.QuizCardGradeDraw.kit.icons.reopen;
    return (
      '<div class="quiz-undo' +
      cls +
      '" role="status"><span>' +
      esc(said) +
      '</span><button type="button" ' +
      data +
      '>' +
      icon +
      'Undo</button></div>'
    );
  }

  /** The try a student's answers are read from and its row, or nulls: the one that counts; under Best of N while an
   * answer waits, the latest try with one waiting, as that is the try the best waits on; else the last sent.
   * @param s a QuizResults.model student */
  function shownTry(s: QzResultsStudent) {
    const tries = s.sug.tries as any[];
    const t =
      s.sug.counted ||
      tries
        .slice()
        .reverse()
        .find(x => x.waiting > 0) ||
      tries[tries.length - 1] ||
      null;
    const raw = (t && s.row.tries.find((x: any) => x.attempt_id === t.attempt_id)) || null;
    return { t: t, raw: raw };
  }

  /** A quiz's questions in the key's order, as every view numbers them, whatever order a student saw.*/
  const keyOrder = (m: QzResultsModel) => m.questions.filter((q: any) => !q.archived_at);

  /** The students the card lists: under Assignments' To Grade, Submitted or Not In (teacher/assign-show.js) only the
   * ones it counts or has shown, as every other card lists them; else, or when that leaves none, the class.
   * @param m a QuizResults model */
  function listed(m: QzResultsModel) {
    const show = G.AssignShow;
    if (!show || !show.on()) return m.students;
    const keep: Record<string, boolean> = {};
    const ids = m.students.map((s: QzResultsStudent) => ({ id: s.sid }));
    show.students(m.cid, m.a, ids).forEach((st: { id: string }) => (keep[st.id] = true));
    const out = m.students.filter((s: QzResultsStudent) => keep[s.sid]);
    return out.length ? out : m.students;
  }

  return {
    ptsBox: ptsBox,
    typedPoints: typedPoints,
    steppedPoints: steppedPoints,
    noteBox: noteBox,
    undoBar: undoBar,
    shownTry: shownTry,
    keyOrder: keyOrder,
    listed: listed,
  };
})();

window.QuizCardKit = QuizCardKit; // bridge until the classic files that read it import it
