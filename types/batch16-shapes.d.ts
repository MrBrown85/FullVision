// Shapes for One Report. The shared client shapes (FvCourse, FvStudent, FvSection and the rest) are in
// data-shapes.d.ts. Types only: nothing here runs.

// ── the wording edited where it prints ──

/** The marks report-one-words.js leaves on page elements, to find its controls again. */
interface HTMLElement {
  /** On a row: its ⋯ button. */
  _oneMore?: HTMLElement;
  /** On a rated row: its ⠿ grip. */
  _oneGrip?: HTMLElement;
  /** On a ⋯ button or grip: its row. */
  _oneRow?: HTMLElement;
  /** On words showing {name}: what showed before the raw words were put in. */
  _oneShown?: string | null;
  /** On a sheet: the rows it holds, to find the one a pointer is beside. */
  _oneWRows?: HTMLElement[];
  /** On the preview: its listeners are bound. */
  _oneWords?: boolean;
  /** On the preview (report-one-comment.js): its listeners are bound. */
  _oneComment?: boolean;
}
