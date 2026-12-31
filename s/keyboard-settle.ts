// @ts-check
/* The page after the on-screen keyboard closes. An iPhone page opened from
   the Home Screen can keep the height it had while the keyboard was up; the
   tab bar, pinned to the bottom of that height (position: sticky,
   s/page-view.css), is then drawn where the top of the keyboard was, over
   the page (a Philosophy 12 student's iPhone, Nov 27 2026). When a typing
   field lets go of the focus and no other field takes it, the page moves
   one pixel and back, which makes iOS measure the screen again. Where
   nothing is wrong it changes nothing. Not yet seen on a real iPhone: this
   Mac has no iPhone keyboard to test with (Colin chose to ship it and
   check on his phone). */
(function () {
  'use strict';
  const TYPED = /^(INPUT|TEXTAREA|SELECT)$/;
  const SETTLE_MS = 120;

  function typing(el: (Element & { isContentEditable?: boolean }) | null | undefined) {
    return !!el && (TYPED.test(el.tagName || '') || el.isContentEditable === true);
  }

  function settle() {
    // Focus went to another field: the keyboard is still up.
    if (typing(document.activeElement)) return;
    const x = window.scrollX || window.pageXOffset || 0;
    const y = window.scrollY || window.pageYOffset || 0;
    window.scrollTo(x, y > 0 ? y - 1 : y + 1);
    window.scrollTo(x, y);
  }

  /* A tap that takes the focus from a field lands on what was under the finger (the quiz-student browser test,
     Dec 7 2026). On a phone the bars pinned to the bottom sit after the page's last line while a field has the
     focus (s/student.css, its last rule), and are pinned again the moment it lets go, which is the press. Chromium
     finds the release's target again after the press, so a bar pinned back under the finger took the release and
     the tap was lost: an answer tapped near the bottom of the screen just after typing went unpicked.
     html.sp-bars-held keeps the bars where they are from a press that starts while a field has the focus until
     that tap's click has run. */
  const FIELD =
    'input:not([type="checkbox"],[type="radio"],[type="range"],[type="button"],[type="submit"],[type="reset"],[type="file"],[type="color"],[type="image"]),textarea,[contenteditable]:not([contenteditable="false"])';
  const HOLD_MS = 1500;
  let held = 0;
  const root = document.documentElement;

  function letGo() {
    clearTimeout(held);
    held = 0;
    root.classList.remove('sp-bars-held');
  }

  document.addEventListener(
    'pointerdown',
    function () {
      const el = document.activeElement;
      if (!el || !el.matches || !el.matches(FIELD)) return;
      root.classList.add('sp-bars-held');
      clearTimeout(held);
      // A press that never becomes a tap (a scroll, a long hold) lets go on its own.
      held = setTimeout(letGo, HOLD_MS);
    },
    true,
  );
  document.addEventListener(
    'click',
    function () {
      // After the tap's own handlers.
      if (held) setTimeout(letGo, 0);
    },
    true,
  );
  document.addEventListener('pointercancel', letGo, true);

  document.addEventListener(
    'focusout',
    function (e) {
      if (typing(e.target as Element | null)) setTimeout(settle, SETTLE_MS);
    },
    true,
  );
})();

// A module that offers nothing: what it sets on window it sets from inside, as before (rules.mjs, OFFERS_NOTHING).
export {};
