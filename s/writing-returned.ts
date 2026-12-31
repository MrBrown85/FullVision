// @ts-check
/* writing-returned.js — returned writing with the teacher's comments, on the student's page (Write Your Work, W7;
   the artboard "Pinned Comments on Student Writing", rows 5 and 6). Behind the build flag studentWriting.

   View Work shows the writing first (s/page-work.js asks html here), its passages tinted and numbered
   (shared/writing-marks.ts, the grader's own); on a phone each comment sits under its paragraph, on a
   Chromebook in a column beside the sheet. The comments are the ones the teacher gave, by Mark Up's rule: none
   before Return, none on a piece set not to show Mark Up, or Missing or Excused (student_submit.writing decides).

   The writing comes from the `writing` route (supabase/functions/student-submit/writing-routes.ts): the newest
   version sent, with its comments. Demo Mode (#demo-card-send): Cece's Cell Microscope Lab came back with typed
   writing beside its photo, and two comments in the Lab Investigation Rubric's bank words. Held on the page's
   state, so a sign-out takes it. */
import { BuildFlags } from '../shared/build-flags.ts';
import { FbRubric } from './fb-rubric.ts';
import type { StudentPageState, StudentWorkWriting } from './student.ts';

/** The newest version sent of a piece, with the comments given on it. */
interface ReturnedWriting {
  body: import('../types/strict/L0-04').WritingDoc;
  comments: NonNullable<StudentWorkWriting['comments']>;
}

export const WritingReturned = (function () {
  'use strict';
  const StudentPage = window.StudentPage;
  const WIDE = 900; // the student page's Chromebook width (s/page-view.css)

  let S = null as AssignmentsUiState | null;

  // Demo Mode's sample: the writing Cece sent with her lab photo, and the comments given on it.
  const DEMO: Record<string, { body: WmDoc; comments: [string, string][] }> = {
    'demo-lab': {
      body: {
        v: 1,
        blocks: [
          { t: 'h1', c: [{ x: 'Looking at Onion Cells' }] },
          { t: 'h2', c: [{ x: 'Question' }] },
          { t: 'p', c: [{ x: 'What do plant cells look like under a microscope?' }] },
          { t: 'h2', c: [{ x: 'Observations' }] },
          {
            t: 'table',
            rows: [
              [{ c: [{ x: 'Magnification', b: true }] }, { c: [{ x: 'What I saw', b: true }] }],
              [{ c: [{ x: '40×' }] }, { c: [{ x: 'Rows of small boxes' }] }],
              [{ c: [{ x: '100×' }] }, { c: [{ x: 'Each box has a dark dot' }] }],
              [{ c: [{ x: '400×' }] }, { c: [{ x: 'Cell wall, nucleus and cytoplasm' }] }],
            ],
          },
          { t: 'h2', c: [{ x: 'Conclusion' }] },
          {
            t: 'p',
            c: [
              { x: 'Onion cells are shaped like bricks and fit together in rows. Each cell has a ' },
              { x: 'cell wall', b: true },
              { x: ' and a ' },
              { x: 'nucleus', b: true },
              { x: '. I could not see chloroplasts because onions grow underground.' },
            ],
          },
        ],
      },
      // Where each comment sits is found by its words, so the sample stays right if its text is edited.
      comments: [
        ['Magnification', 'Your table is clear. Describe the main pattern in a sentence.'],
        [
          'Onion cells are shaped like bricks and fit together in rows.',
          'You stated your result clearly and used the science words correctly.',
        ],
      ],
    },
  };

  function on() {
    return typeof BuildFlags !== 'undefined' && BuildFlags.on('studentWriting');
  }

  /** Demo Mode's sample as the route answers it: { body, comments: [{ id, start, end, text }] }.*/
  function demoOf(id: string) {
    const d = DEMO[id];
    if (!d) return null;
    const plain = Array.from(window.WritingModel.plainText(d.body)).join('');
    return {
      body: d.body,
      comments: d.comments.map(function (c, i: number) {
        const at = window.WritingModel.toCodePoints(plain, plain.indexOf(c[0]));
        return { id: 'c' + (i + 1), start: at, end: at + window.WritingModel.cpLength(c[0]), text: c[1] };
      }),
    };
  }

  /**
   * The newest version sent of piece `id`, with the comments given: a promise of { body, comments } or null.
   **/
  function ask(id: string, student: string): Promise<ReturnedWriting | null> {
    if (S!.demo) return Promise.resolve(demoOf(id));
    return StudentPage.askClass('writing', { assessment_id: id }, student).then(function (res: StudentRouteReply) {
      const sent = res && res.ok === true && Array.isArray(res.sent) ? res.sent[0] : null;
      if (!sent || !sent.body) return null;
      return {
        body: sent.body,
        comments: (Array.isArray(sent.comments) ? sent.comments : []).map(function (c, i: number) {
          return { id: 'c' + (i + 1), start: c.start, end: c.end, text: String(c.text || '') };
        }),
      };
    });
  }

  /** View Work opened on piece `id`: its writing asked for, once.*/
  function load(id: string) {
    if (!on() || !S || !S.page || !id) return;
    if (S.workWriting && S.workWriting.id === id && S.workWriting.state !== 'failed') return;
    const student = S.page.student.id;
    const mine = (S.workWriting = { id: id, state: 'loading' });
    StudentPage.whileCurrent(ask(id, student)).then(
      function (got) {
        if (!S || S.workWriting !== mine) return;
        S.workWriting = got
          ? { id: id, state: 'ready', body: got.body, comments: got.comments }
          : { id: id, state: 'none' };
        FbRubric.paintWork(id, true);
      },
      function () {
        if (S && S.workWriting === mine) S.workWriting = { id: id, state: 'failed' };
      },
    );
  }

  /**
   * The writing's place on View Work, filled once it is drawn (drawn); '' when the piece has none.
   **/
  function html(ui: (SvUi & { workWriting?: StudentWorkWriting | null }) | null | undefined, p: SvPiece) {
    // The page's own state: app.js hands the view a fixed list of its fields, and this file keeps its own.
    const w = (ui && ui.workWriting) || (S && S.workWriting);
    if (!on() || !w || !p || w.id !== p.id || w.state !== 'ready') return '';
    return (
      '<div class="sp-wr-returned" data-piece="' +
      window.WritingHtml.esc(p.id) +
      '"><div class="sp-wr-sheet sp-wr-returned-sheet" role="article" aria-label="Your writing, with your teacher’s comments"></div></div>'
    );
  }

  function cardHtml(n: number, text: string) {
    return (
      '<span class="sp-wr-c-num" aria-hidden="true">' +
      n +
      '</span><span class="sp-wr-c-text">' +
      window.WritingHtml.esc(text) +
      '</span>'
    );
  }

  /**
   * The writing drawn into its place, its comments beside it (Chromebook) or under each paragraph (phone).
   **/
  function drawn(el: HTMLElement, state: StudentPageState | null) {
    const box = el.querySelector('.sp-wr-returned') as HTMLElement | null;
    const w = state && state.workWriting;
    if (!box || !w || w.state !== 'ready') return;
    const sheet = box.querySelector('.sp-wr-returned-sheet') as HTMLElement & { _writingBody?: WmDoc };
    sheet._writingBody = w.body as WmDoc | undefined;
    const comments = w.comments!.slice().sort(function (a, b) {
      return a.start - b.start || a.end - b.end;
    });
    window.WritingMarks.draw(sheet, comments, null);
    const wide = (el.ownerDocument.defaultView || window).innerWidth >= WIDE;
    box.classList.toggle('is-wide', wide && comments.length > 0);
    const col = wide ? el.ownerDocument.createElement('div') : null;
    if (col) {
      col.className = 'sp-wr-c-col';
      box.appendChild(col);
    }
    let y = 0;
    comments.forEach(function (c, i: number) {
      const m = window.WritingMarks.firstMark(sheet, c.id);
      const card = el.ownerDocument.createElement('div');
      card.className = 'sp-wr-c';
      card.setAttribute('role', 'note');
      card.setAttribute('aria-label', 'Comment ' + (i + 1));
      // html-safe: cardHtml escapes the comment's words; the number is ours
      card.innerHTML = cardHtml(i + 1, c.text);
      if (col) {
        col.appendChild(card);
        const top = Math.max(y, m ? m.getBoundingClientRect().top - box!.getBoundingClientRect().top - 10 : y);
        card.style.top = Math.round(top) + 'px';
        y = top + card.offsetHeight + 8;
        return;
      }
      // Under its paragraph (or its table or list), after any comment already there.
      let block = m && m.closest('p, h1, h2, table, ul, ol');
      while (block && block.parentElement !== sheet) block = block.parentElement;
      let after = block || sheet.lastElementChild;
      while (after && after.nextElementSibling && after.nextElementSibling.classList.contains('sp-wr-c'))
        after = after.nextElementSibling;
      if (after) after.after(card);
      else sheet.appendChild(card);
    });
  }

  if (StudentPage && StudentPage.addScreens) {
    StudentPage.addScreens({
      file: 'writing-returned',
      render: {},
      click: function (act: string, el: HTMLElement) {
        if (!S) return;
        if (act === 'card-done' || act === 'class-open' || act === 'card-add') S.workWriting = null;
        else if (/^(work|work-retry|feedback)$/.test(act) && S.work) load(S.work); // feedback: it may open on Your Work
        void el;
      },
      drawn: drawn,
      share: function (state: StudentPageState) {
        S = state;
      },
    });
  }

  return { html: html, load: load, demoOf: demoOf };
})();

window.WritingReturned = WritingReturned; // bridge until the classic files that read it import it
