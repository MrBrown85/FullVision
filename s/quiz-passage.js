// @ts-check
/* A quiz's Passage on the student page (Quiz Answers Board, Stage 4, slice T7; board Types2): a passage and the
   questions under it, kept together (quizKeepPassages, shared/quiz-try-rules.js). The passage is drawn once, above
   its questions, with Hide Passage and Show Passage; the passage and its questions are one group named by the
   passage's title, so a screen reader says which passage a question belongs to. A passage scores nothing.

   s/quiz-model.js reads a question's passage through from; s/quiz-view.js draws a run of questions through group,
   when answering and when the quiz comes back, on the student page and in Preview as a Student. Hidden passages are
   kept here, by id, while the page is open, so a redraw keeps them hidden. Text reaches the HTML only through esc. */
window.StudentQuizPassage = (function () {
  'use strict';

  const TITLE_MAX = 200;
  const TEXT_MAX = 10000;
  /** @param {string} d */
  const svg = d =>
    '<svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16" fill="none" ' +
    'stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
    d +
    '</svg>';
  const BOOK = svg(
    '<path d="M8 4c-1.5-1.2-3.5-1.5-6.5-1.5v10c3 0 5 .3 6.5 1.5 1.5-1.2 3.5-1.5 6.5-1.5v-10c-3 0-5 .3-6.5 1.5z"/><path d="M8 4v10"/>',
  );
  const HIDE = svg(
    '<path d="M1.5 8S4 3.5 8 3.5c1.2 0 2.3.4 3.2.9M14.5 8S12 12.5 8 12.5c-1.2 0-2.3-.4-3.2-.9"/><path d="M2.5 13.5l11-11"/>',
  );
  const SHOW = svg(
    '<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/>',
  );

  /** @type {Record<string, boolean>} */
  const shut = {}; // passages the student hid, by id

  /** A question's passage as a reply sends it: { id, title, text }, or null under none. @param {unknown} raw */
  function passageFrom(raw) {
    const p = /** @type {any} */ (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {});
    if (typeof p.id !== 'string' || !p.id || typeof p.title !== 'string' || typeof p.text !== 'string') return null;
    const title = p.title.trim().slice(0, TITLE_MAX);
    const text = p.text.trim().slice(0, TEXT_MAX);
    return title && text ? { id: p.id, title: title, text: text } : null;
  }

  /** An id safe in an attribute and a selector. @param {string} id */
  const slug = id => String(id).replace(/[^A-Za-z0-9-]/g, '');

  /** The passage's title, its Hide Passage or Show Passage, and its text.
   * @param {{ id: string, title: string, text: string }} p */
  // html-safe: the title and text through esc; the ids through slug
  function passageHead(p) {
    const id = slug(p.id);
    const hid = !!shut[id];
    return (
      '<div class="sp-quiz-card sp-quiz-ps"><div class="sp-quiz-ps-top">' +
      BOOK +
      '<h2 class="sp-quiz-ps-title" id="sp-quiz-ps-' +
      id +
      '">' +
      esc(p.title) +
      '</h2><button type="button" class="sp-quiz-link sp-quiz-ps-btn" data-act="quiz-passage" data-ps="' +
      id +
      '" aria-expanded="' +
      !hid +
      '" aria-controls="sp-quiz-ps-t-' +
      id +
      '"><span class="sp-quiz-ps-hide"' +
      (hid ? ' hidden' : '') +
      '>' +
      HIDE +
      'Hide Passage</span><span class="sp-quiz-ps-show"' +
      (hid ? '' : ' hidden') +
      '>' +
      SHOW +
      'Show Passage</span></button></div><div class="sp-quiz-ps-text" id="sp-quiz-ps-t-' +
      id +
      '"' +
      (hid ? ' hidden' : '') +
      '>' +
      esc(p.text) +
      '</div></div>'
    );
  }

  /**
   * The questions, each run under one passage drawn as one group with the passage at its top; a question under none
   * as it is. `tag` is the group's element: 'div' among the cards, 'li' in a list of answers (then the run is a list
   * of its own inside it).
   * @param {any[]} qs in the order shown @param {(q: any, i: number) => string} draw @param {'div' | 'li'} tag
   */
  function passageRuns(qs, draw, tag) {
    let out = '';
    for (let i = 0; i < qs.length;) {
      const p = qs[i].passage;
      if (!p) {
        out += draw(qs[i], i);
        i += 1;
        continue;
      }
      let run = '';
      for (; i < qs.length && qs[i].passage && qs[i].passage.id === p.id; i++) run += draw(qs[i], i);
      out +=
        '<' +
        tag +
        ' class="sp-quiz-ps-group" role="group" aria-labelledby="sp-quiz-ps-' +
        slug(p.id) +
        '">' +
        passageHead(p) +
        (tag === 'li' ? '<ol class="sp-quiz-answers sp-quiz-ras">' + run + '</ol>' : run) +
        '</' +
        tag +
        '>';
    }
    return out;
  }

  /** Hide Passage or Show Passage pressed: drawn in place, the press keeping its focus. @param {Element} el */
  function passageToggle(el) {
    const id = slug(el.getAttribute('data-ps') || '');
    const text = el.ownerDocument.getElementById('sp-quiz-ps-t-' + id);
    const hide = /** @type {HTMLElement | null} */ (el.querySelector('.sp-quiz-ps-hide'));
    const show = /** @type {HTMLElement | null} */ (el.querySelector('.sp-quiz-ps-show'));
    if (!id || !text || !hide || !show) return;
    const hid = !text.hidden;
    text.hidden = hide.hidden = hid;
    show.hidden = !hid;
    if (hid) shut[id] = true;
    else delete shut[id];
    el.setAttribute('aria-expanded', String(!hid));
  }

  /* Demo Mode's sample quiz asks these two last when the quizTypes switch is on (s/quiz.js): a passage and the two
     questions under it as the `quiz` route sends them, their keys, the answers its returned try holds (one right, one
     not) and how they were marked. */
  const PASSAGE = {
    id: 'dps1',
    title: 'The Bean Plant Trial',
    text:
      'A class grew bean plants in two trays for three weeks. Tray A sat by the window and Tray B sat in a dark ' +
      'corner. Both trays got the same water each day.\n\nAfter three weeks, the plants in Tray A were about 12 cm ' +
      'tall and green. The plants in Tray B were about 7 cm tall, thin and pale.',
  };
  const SAMPLE = {
    questions: [
      {
        id: 'dq11',
        kind: 'true_false',
        prompt: 'Both trays got the same amount of water.',
        points: 1,
        multiple: false,
        choices: null,
        passage: PASSAGE,
      },
      {
        id: 'dq12',
        kind: 'choice',
        prompt: 'What was different between the two trays?',
        picture: StudentQuizPicture.SAMPLE.id, // a picture under its words (T6)
        points: 1,
        multiple: false,
        choices: ['The light they got', 'The water they got', 'The seeds they used'].map((t, i) => ({
          id: 'dq12-' + 'abc'[i],
          text: t,
        })),
        passage: PASSAGE,
      },
    ],
    keys: {
      dq11: { answer: true, tolerance: null, why: 'Both trays got the same water each day.' },
      dq12: { answer: ['dq12-a'], tolerance: null, why: 'One tray sat by the window and one in a dark corner.' },
    },
    answers: { dq11: true, dq12: ['dq12-b'] },
    marks: { dq11: { earned: 1, result: 'right' }, dq12: { earned: 0, result: 'wrong' } },
  };

  // The passage's icons, drawn the same in the Quiz Creator and the card (teacher/quiz-creator-passage-draw.js,
  // teacher/quiz-card-question-draw.js).
  const ICONS = { book: BOOK, hide: HIDE, show: SHOW };

  return { SAMPLE: SAMPLE, ICONS: ICONS, from: passageFrom, group: passageRuns, toggle: passageToggle };
})();
