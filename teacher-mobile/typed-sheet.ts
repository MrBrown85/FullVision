// @ts-check
/* typed-sheet.ts — a comment being typed in a sheet, saved as it stands when the teacher leaves the app. The sheet stays
   open for one who comes back. */

/** `keep` is given what is in the box `id` as the app is left. Call what it answers with each time its sheet opens. */
export function keepOnLeaving(id: string, keep: (text: string) => void): () => void {
  /** Its first frame is drawn: from then on a sheet that isn't showing has been cancelled. */
  let isUp = false;
  const leave = () => {
    const box = document.getElementById(id) as HTMLTextAreaElement | null;
    if (!box || (isUp && !box.closest('.m-sheet-visible'))) return;
    const text = box.value.trim();
    if (text) keep(text);
  };
  // Before the outbox stops listening for this page's saves (shared/offline-queue.ts).
  window.addEventListener('pagehide', leave, { capture: true });
  document.addEventListener('visibilitychange', () => document.hidden && leave());
  return () => {
    isUp = false;
    requestAnimationFrame(() => {
      isUp = true;
    });
  };
}
