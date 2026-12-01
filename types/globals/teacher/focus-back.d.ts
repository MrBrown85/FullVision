// What teacher/focus-back.js sets for other files to use, as the type check sees it.
interface Window {
  FocusBack: { from(el: Element | null): () => void };
}
// A dialog gives the focus back to what opened it (teacher/focus-back.js).
declare var FocusBack: { from(el: Element | null): () => void };
