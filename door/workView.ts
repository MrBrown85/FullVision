// How the Grader shows a student's work on this device: the fit, the zoom, and the rubric's place and width.
import type { WorkView } from '../data-api/workView.ts';
import { oneOf, orNull } from '../layer/reads.ts';
import { kept, noteChoice } from './changes.ts';
import { keepHere, readHere } from './device.ts';

export type { RubricPlace, WorkFit, WorkView } from '../data-api/workView.ts';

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
