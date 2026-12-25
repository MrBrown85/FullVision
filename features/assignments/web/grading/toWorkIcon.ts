import type { Cell } from '../../../../data-api/marks.ts';

/** Once work is in, the + is See the Work. The keyboard goes there if it was on the +, unless the teacher has gone on. */
export const toWorkIcon = ({ studentId, assessmentId }: Cell) =>
  requestAnimationFrame(() => {
    if (document.activeElement !== document.body) return;
    const card = document.querySelector(`[data-work="${CSS.escape(assessmentId)}"]`);
    card?.querySelector<HTMLElement>(`[data-work-of="${CSS.escape(studentId)}"]`)?.focus({ preventScroll: true });
  });
