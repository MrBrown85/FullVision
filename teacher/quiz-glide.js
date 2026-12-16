// @ts-check
/* The Quiz Creator's glide (docs/design.md, "Motion"): the card is drawn again whole on every change (a row opened
   or closed, a question added, moved or removed, Undo, an Ordering item moved), and what changed place glides from
   where it was on screen to where it lands, all together.

   What glides: each question and passage (by its key), the Add Question bar, the Undo bar, Evidence by Competency
   and Quiz Settings where they sit under the questions, and anything else marked data-glide (an Ordering item, by its
   id). Drawn again, the page is laid out and the focus moved (which may scroll)
   before anything is measured, so a row glides from where the eye last saw it and lands where it stays; one inside
   another that glides (a question under a passage) moves only by its own part of the way. The glide is a Web
   Animation, from the first frame, on --motion-base and --motion-ease. A part that was not there before (the Undo bar)
   fades in where it is. Under Reduce Motion nothing slides: what moved fades up in its new place
   (MotionSafety.fade). No grade is read or written here. */
export var QuizGlide = (function () {
  'use strict';

  const SEL = '.quiz-item, .qz-ps-item, .qz-add, .qz-undo, .qz-side, [data-glide]';

  /** What a part is called across a drawing. @param {HTMLElement} el */
  function key(el) {
    if (el.dataset.glide) return 'g:' + el.dataset.glide;
    if (el.classList.contains('qz-add')) return 'add';
    if (el.classList.contains('qz-undo')) return 'undo';
    if (el.classList.contains('qz-side')) return 'side';
    return (el.classList.contains('qz-ps-item') ? 'p:' : 'q:') + (el.dataset.k || '');
  }

  /** Where each part is on screen now. @param {Element} mount */
  function tops(mount) {
    /** @type {Map<string, number>} */
    const at = new Map();
    mount
      .querySelectorAll(SEL)
      .forEach(el => at.set(key(/** @type {HTMLElement} */ (el)), el.getBoundingClientRect().top));
    return at;
  }

  /** A duration token's text in ms. A built stylesheet writes 220ms as .22s. @param {string} text */
  function msOf(text) {
    return parseFloat(text) * (/ms$/i.test(text) ? 1 : 1000);
  }

  /** A token's value in ms or its curve, with what it is in shared/tokens.css when it can't be read. */
  function timing() {
    const cs = getComputedStyle(document.documentElement);
    /** @param {string} name */
    const read = name => (cs && typeof cs.getPropertyValue === 'function' ? cs.getPropertyValue(name).trim() : '');
    const ms = msOf(read('--motion-base'));
    return { duration: ms > 0 ? ms : 220, easing: read('--motion-ease') || 'cubic-bezier(0.2, 0.7, 0.2, 1)' };
  }

  function reduced() {
    const MS = /** @type {any} */ (window).MotionSafety;
    return !!MS && MS.reduced();
  }

  /**
   * Draw the card again (paint), move the focus (focus, which may scroll), then glide what moved.
   * @param {Element} mount @param {() => void} paint @param {() => void} focus
   */
  function draw(mount, paint, focus) {
    const was = tops(mount);
    const hadUndo = was.has('undo');
    paint();
    focus();
    /** @type {Map<Element, number>} */
    const dys = new Map();
    const parts = /** @type {HTMLElement[]} */ (Array.from(mount.querySelectorAll(SEL)));
    parts.forEach(el => {
      const t = was.get(key(el));
      if (t != null) dys.set(el, t - el.getBoundingClientRect().top);
    });
    const T = timing();
    const MS = /** @type {any} */ (window).MotionSafety;
    parts.forEach(el => {
      let dy = dys.get(el);
      if (dy == null) {
        // New since the last drawing: the Undo bar fades in where it is.
        if (key(el) === 'undo' && !hadUndo) appear(el);
        return;
      }
      // Inside a part that glides too, it moves only by its own part of the way.
      const up = el.parentElement && el.parentElement.closest(SEL);
      if (up && mount.contains(up)) dy -= dys.get(up) || 0;
      if (Math.abs(dy) < 0.5 || typeof el.animate !== 'function') return;
      if (reduced()) return void (MS && MS.fade(el));
      el.animate([{ transform: 'translateY(' + dy + 'px)' }, { transform: 'none' }], T);
    });
  }

  /** A part new on the card: a short fade, rising 4 px (none under Reduce Motion). @param {HTMLElement} el */
  function appear(el) {
    if (typeof el.animate !== 'function') return;
    const lift = reduced() ? 'none' : 'translateY(4px)';
    el.animate(
      [
        { opacity: 0, transform: lift },
        { opacity: 1, transform: 'none' },
      ],
      {
        duration: 150,
        easing: timing().easing,
      },
    );
  }

  return { draw: draw, msOf: msOf };
})();

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { QuizGlide });
