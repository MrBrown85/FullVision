/* A photo or file is taken from its button even when the page was drawn again while the chooser was open. The page draws
   itself again as answers come from the server, and the button the chooser was opened from is then no longer on it: the
   choice went there, the page never heard, and nothing was said. */
import type { StudentPageState } from './student.ts';

let now: StudentPageState | null = null; // another one, once this student is signed out
let opened: HTMLInputElement | null = null; // held here: Safari may let go of a button that is on no page

/** The buttons just drawn: each remembers whose page it is on, and which work it hands in. */
function drawn(root: HTMLElement, state: StudentPageState) {
  const work = state.send?.id;
  root.querySelectorAll<HTMLInputElement>('input[type="file"]').forEach(button => {
    button.onclick = () => {
      opened = button;
    };
    button.onchange = () => {
      if (button === opened) opened = null;
      if (root.contains(button) || state !== now || state.send?.id !== work) return;
      // Put back unseen for a moment, so the page hears it as it hears any other.
      button.hidden = true;
      root.append(button);
      button.dispatchEvent(new Event('change', { bubbles: true }));
      button.remove();
    };
  });
}

StudentPage.addScreens({
  file: 'chosen-file',
  drawn,
  share: (state: StudentPageState) => {
    now = state;
  },
});

// A module that offers nothing: it gives StudentPage what it does (rules.mjs, OFFERS_NOTHING).
export {};
