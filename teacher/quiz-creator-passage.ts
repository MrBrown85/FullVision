// @ts-check
/* A Passage in the Quiz Creator (Quiz Answers Board, Stage 4, slice T7; board Types2), behind the quizTypes build
   switch: a title and a text, and the questions under it. The builder's model (teacher/quiz-builder.js) keeps the
   passages in S.passages, each { k, id, title, text, left }, and a question under one names it in q.ps; the questions
   under a passage stay together in S.qs, where the first of them is. A passage scores nothing and is not numbered.

   Here: reading a saved quiz's passages and saving them (save_quiz's `passages` and each question's passage_id,
   shared/data-quiz-passages.js), what stops a save, Move Up and Move Down that keep a passage's questions together,
   and what the passage's buttons do (Add Passage, open, Done, Add a Question Under This Passage, Move Up, Move Down,
   Remove Passage, Hide Passage in the preview). One editor is open at a time: a passage (S.psOpen) or a question
   (S.open). The drawing is teacher/quiz-creator-passage-draw.js. */
import { quizKeepPassages } from '../shared/quiz-try-rules.ts';

export var QuizCreatorPassage = (function () {
  'use strict';

  const MAX = 50;

  let api: QzReaders = null!; // the builder's readers

  function psBind(readers: QzReaders) {
    api = readers;
  }
  const of = (S: QzForm, k: string | null | undefined) => (k && (S.passages || []).find(p => p.k === k)) || null;
  /**
   * The questions under a passage, each with its place.
   **/
  const kids = (S: QzForm, p: QzPassage): QzPlaced[] =>
    S.qs.map((q: QzQuestion, i: number) => [q, i] as [QzQuestion, number]).filter(x => x[0].ps === p.k);
  const named = (p: QzPassage) => quizTrim(p.title) || 'New Passage';

  /* ── Read and saved ──────────────────────────────────────────────────── */

  /**
   * A saved quiz's passages into the model (S.passages), and each question's passage_id into q.ps. The questions back,
   * a passage's together, where the first of them is.
   *@param reply list_quiz's shape @param qs the card's questions @param rows the
   *   saved ones, in the same order*/
  function fromReply(S: QzForm, reply: QzReplyIn | null, qs: QzQuestion[], rows: QzSavedQuestion[]): QzQuestion[] {
    const ks: Record<string, string> = {};
    S.passages = ((reply && reply.passages) || []).map(p => {
      S.seq += 1;
      ks[p.id as string] = 'p' + S.seq;
      return { k: ks[p.id as string], id: p.id, title: p.title || '', text: p.text || '', left: false };
    });
    qs.forEach((q, i) => (q.ps = (rows[i] && ks[rows[i].passage_id as string]) || null));
    return quizKeepPassages(qs.map(q => ({ q: q, passage: q.ps ? { id: q.ps } : null }))).map(x => x.q);
  }

  /** What Cancel and Save compare.*/
  function psState(S: QzForm) {
    return (S.passages || []).map(p => [p.k, p.id, p.title, p.text]);
  }

  /**
   * save_quiz's passages, and each question's passage_id; none when the quiz has none.
   **/
  function toPayload(S: QzForm, out: QzPayload) {
    if (!(S.passages || []).length) return out;
    out.passages = S.passages.map(p => ({
      id: p.id,
      title: quizTrim(p.title),
      text: quizTrim(p.text),
    }));
    S.qs.forEach((q: QzQuestion, i: number) => {
      const p = of(S, q.ps as string | null);
      if (p) out.questions[i].passage_id = p.id;
    });
    return out;
  }

  /** What is wrong with a passage, beside its field.*/
  function psProblems(S: QzForm, p: QzPassage): { field: string; text: string }[] {
    const out = [];
    if (!quizTrim(p.title)) out.push({ field: 'title', text: 'Write the passage’s title.' });
    if (!quizTrim(p.text)) out.push({ field: 'text', text: 'Write or paste the passage.' });
    if (!kids(S, p).length) out.push({ field: 'qs', text: 'Add a question under this passage.' });
    return out;
  }
  /** The sentence above the questions while a passage is not finished, or ''.*/
  function psProblem(S: QzForm) {
    return (S.passages || []).some(p => psProblems(S, p).length)
      ? 'Finish each passage: its title, the passage, and a question under it.'
      : '';
  }

  /* ── Moving: a passage's questions stay together ─────────────────────── */

  /** The list as it reads: each question under no passage on its own, each passage's questions as one.
   **/
  function units(S: QzForm): { ps: string | null; at: number[] }[] {
    const out: { ps: string | null; at: number[] }[] = [];
    S.qs.forEach((q: QzQuestion, i: number) => {
      const last = out[out.length - 1];
      if (q.ps && last && last.ps === q.ps) last.at.push(i);
      else out.push({ ps: q.ps || null, at: [i] });
    });
    return out;
  }
  /**
   * Where Move Up (d -1) or Move Down (d 1) takes the question at i, or -1: under a passage, among that passage's
   * questions; under none, past the next question or the whole of the next passage. With `go`, it moves.
   * */
  function moveQ(S: QzForm, i: number, d: number, go?: boolean) {
    const q = S.qs[i];
    if (!q) return -1;
    if (q.ps) {
      const j = i + d;
      if (!S.qs[j] || S.qs[j].ps !== q.ps) return -1;
      if (go) S.qs.splice(j, 0, S.qs.splice(i, 1)[0]);
      return j;
    }
    return _moveUnit(
      S,
      units(S).findIndex(u => u.at[0] === i),
      d,
      go,
      q,
    );
  }
  function _moveUnit(S: QzForm, at: number, d: number, go: boolean | undefined, q: QzQuestion) {
    const all = units(S);
    const to = at + d;
    if (at < 0 || to < 0 || to >= all.length) return -1;
    if (!go) return to;
    all.splice(to, 0, all.splice(at, 1)[0]);
    S.qs = all.flatMap(u => u.at.map(i => S.qs[i]));
    return S.qs.indexOf(q);
  }

  /* ── Acting ──────────────────────────────────────────────────────────── */

  /** The open passage closes; its problems show from now on.*/
  function psClose(S: QzForm) {
    const p = of(S, S.psOpen);
    if (p) p.left = true;
    S.psOpen = null;
  }

  /** Add Passage: a new passage, open, at the end of the list until a question is under it.*/
  function _new(C: QzCreatorActions) {
    const S = C.state();
    if ((S.passages || []).length >= MAX) return C.draw();
    C.commit();
    psClose(S);
    S.seq += 1;
    const p = { k: 'p' + S.seq, id: window.QuizData.newId(), title: '', text: '', left: false };
    S.passages = (S.passages || []).concat([p]);
    S.psOpen = p.k;
    Object.assign(C.ui(), { undo: null, ev: '' });
    return C.draw('.qz-ps-edit[data-ps="' + p.k + '"] .qz-ps-title');
  }

  /**
   * A press on a passage's control (data-qc starting ps).
   *@param C the creator
   */
  function psAct(qc: string, k: string, C: QzCreatorActions) {
    if (qc === 'psNew') return _new(C);
    const S = C.state();
    const U = C.ui();
    const p = of(S, k);
    if (!p) return;
    if (qc === 'psPv') {
      U.psHide = Object.assign({}, U.psHide, { [k]: !(U.psHide || {})[k] });
      return C.draw('[data-qc="psPv"][data-k="' + k + '"]');
    }
    C.commit();
    if (qc === 'psOpen') {
      psClose(S);
      S.psOpen = k;
      U.undo = null;
      return C.draw('.qz-ps-edit[data-ps="' + k + '"] .qz-ps-title');
    }
    if (qc === 'psDone') {
      psClose(S);
      return C.draw('.qz-ps-row[data-k="' + k + '"]');
    }
    if (qc === 'psAdd') return _addUnder(S, p, C);
    const prev = { qs: structuredClone(S.qs), ps: structuredClone(S.passages) };
    if (qc === 'psUp' || qc === 'psDown') {
      const d = qc === 'psUp' ? -1 : 1;
      const at = units(S).findIndex(u => u.ps === k);
      if (_moveUnit(S, at, d, true, (kids(S, p)[0] || [])[0]) < 0) return C.draw();
      U.undo = Object.assign(prev, { text: 'Passage moved ' + (d < 0 ? 'up.' : 'down.'), k: '' });
      return C.draw('.qz-item[data-k="' + k + '"] .qz-more');
    }
    if (qc === 'psRemove') {
      // Its questions stay, under no passage.
      S.qs.forEach((q: QzQuestion) => q.ps === k && (q.ps = null));
      S.passages = S.passages.filter(x => x !== p);
      if (S.psOpen === k) S.psOpen = null;
      U.undo = Object.assign(prev, { text: 'Passage removed. Its questions stay.', k: '' });
      return C.draw('.qz-undo button');
    }
  }

  /** Add a Question Under This Passage: a new question after the last under it, open.*/
  function _addUnder(S: QzForm, p: QzPassage, C: QzCreatorActions) {
    if (S.qs.length >= api.limits().questions) return C.draw();
    psClose(S);
    const q = api.newQ();
    q.ps = p.k;
    const under = kids(S, p);
    S.qs.splice(under.length ? under[under.length - 1][1] + 1 : S.qs.length, 0, q);
    S.open = q.k;
    C.ui().undo = null;
    return C.draw('.quiz-edit[data-k="' + q.k + '"] .quiz-prompt');
  }

  /* Typing in the open passage: kept as typed (trimmed when saved). */
  let wired: Document | null = null;
  function psWire() {
    if (wired === document) return;
    wired = document;
    document.addEventListener('input', e => {
      const t = e.target as HTMLInputElement;
      const f = t && t.dataset && t.dataset.psF;
      const S = api && api.state();
      const p = f && S ? of(S, t.dataset.k || '') : null;
      if (p && (f === 'title' || f === 'text')) p[f] = t.value;
    });
  }

  return {
    MAX: MAX,
    bind: psBind,
    wire: psWire,
    of: of,
    kids: kids,
    named: named,
    fromReply: fromReply,
    state: psState,
    toPayload: toPayload,
    problems: psProblems,
    problem: psProblem,
    units: units,
    moveQ: moveQ,
    close: psClose,
    act: psAct,
  };
})();

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { QuizCreatorPassage });
