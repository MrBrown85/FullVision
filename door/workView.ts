// How the Grader shows a student's work on this device: the fit, the zoom, and the rubric's place and width.
import { oneOf, orNull } from '../layer/reads.ts';
import { kept, noteChoice } from './changes.ts';
import { keepHere, readHere } from './device.ts';

/** all: Side by Side. */
export type WorkFit = 'width' | 'page' | 'all';

/** beside: the work is as wide as the rubric leaves. over: the rubric floats over it. */
export type RubricPlace = 'beside' | 'over';

export interface WorkView {
  readonly fit: WorkFit;
  /** In percent of the fit. */
  readonly zoom: number;
  /** Null until the teacher has chosen. */
  readonly place: RubricPlace | null;
  /** The small rubric, in place of the large. */
  readonly isSmall: boolean;
  /** The width it was dragged to in each place, in pixels. Null for the large or the small. */
  readonly beside: number | null;
  readonly over: number | null;
}

const KEYS: Readonly<Record<keyof WorkView, string>> = {
  fit: 'fv-grader-work-fit',
  zoom: 'fv-grader-work-zoom',
  place: 'fv-grader-rubric-place',
  isSmall: 'fv-grader-narrow',
  beside: 'fv-grader-rubric-w-beside',
  over: 'fv-grader-rubric-w-over',
};

const sizeAt = (key: string): number | null => Number(readHere(key)) || null;

export const readWorkView = kept((): WorkView => ({
  fit: oneOf('width', 'page', 'all')(readHere(KEYS.fit)),
  zoom: sizeAt(KEYS.zoom) ?? 100,
  place: orNull('beside', 'over')(readHere(KEYS.place)),
  isSmall: readHere(KEYS.isSmall) === '1',
  beside: sizeAt(KEYS.beside),
  over: sizeAt(KEYS.over),
}));

const says = (value: WorkView[keyof WorkView]): string =>
  typeof value === 'boolean' ? (value ? '1' : '') : String(value ?? '');

/** Keeps these for the next work opened on this device. */
export function keepWorkView(changed: Partial<WorkView>): void {
  for (const [part, key] of Object.entries(KEYS)) {
    const value = Object.entries(changed).find(([name]) => name === part);
    if (value) keepHere(key, says(value[1]));
  }
  noteChoice();
}
