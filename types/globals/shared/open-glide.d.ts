// What shared/open-glide.js sets for other files to use, as the type check sees it.
interface Window {
  // The grader grows out of what was pressed to open it (shared/open-glide.js).
  OpenGlide: {
    run(el: Element | null, rect: DOMRect | null): Animation | null;
    boxOf(el: any): DOMRect | null;
    MS: number;
  };
}
