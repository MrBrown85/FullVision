// The page's tabs, in order. `id` is in the address, and is the one today's FullVision uses.
export const TABS = [
  { id: 'details', name: 'Details' },
  { id: 'students', name: 'Students' },
  { id: 'questionnaires', name: 'Reflect' },
  { id: 'student-page', name: 'Student Page' },
  { id: 'grading', name: 'Grading' },
  { id: 'terms', name: 'Reporting Terms' },
  { id: 'competencies', name: 'Competencies' },
] as const;

export type TabId = (typeof TABS)[number]['id'];

export interface ClassTab {
  readonly id: string;
  readonly name: string;
}

export function classTabs(): readonly ClassTab[] {
  return TABS;
}

/** The tab an address names. Details when it names none of them. */
export const tabOf = (asked: unknown): TabId => TABS.find(({ id }) => id === asked)?.id ?? 'details';
