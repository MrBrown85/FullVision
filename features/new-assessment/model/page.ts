// The form the Mac has open. It stays in the app's engine, where a rubric being written and the files picked are: the Mac
// says what was typed or pressed, and is given all it shows (mac/form.ts). The web keeps its form in the page's memory.
import type { Moved } from '../../../data-api/changes.ts';
import { onChange } from '../../../data-api/changes.ts';
import type { AssessmentDraft, Stop } from './draft.ts';
import { stopOf } from './draft.ts';
import type { AssessmentForm } from './form.ts';
import { withDraft, withNews } from './form.ts';

interface HeldForm {
  readonly form: AssessmentForm;
  /** What stopped the last save, until that part is put right. */
  readonly stopped: Stop | null;
  /** "Created Lab 1.", until the next change. */
  readonly said: string;
}

let held: HeldForm | null = null;
let isHearing = false;

function hear(): void {
  if (isHearing) return;
  isHearing = true;
  onChange(({ data, moved }) => {
    if (data) heard(moved);
  });
}

/** The class has changed, here or on another device. */
export function heard(moved: readonly Moved[]): void {
  if (held) held = { ...held, form: withNews(held.form, moved) };
}

export function holdForm(form: AssessmentForm, said = ''): void {
  hear();
  held = { form, stopped: null, said };
}

export const heldForm = (): HeldForm | null => held;

export const dropForm = (): void => {
  held = null;
};

export function stopHeld(stopped: Stop | null): void {
  if (held) held = { ...held, stopped };
}

/** Puts a form in its place, as a save leaves it. */
export function replaceHeld(form: AssessmentForm): void {
  if (held) held = { ...held, form };
}

/** What the teacher typed or picked. What stopped a save stays said until that part is put right. */
export function changeHeld(change: (draft: AssessmentDraft) => Partial<AssessmentDraft>): void {
  if (!held) return;
  const form = withDraft(held.form, { ...held.form.draft, ...change(held.form.draft) });
  const now = held.stopped && stopOf(form.classId, form.draft, form.editing && form.first);
  held = { form, said: '', stopped: now?.at === held.stopped?.at ? held.stopped : null };
}
