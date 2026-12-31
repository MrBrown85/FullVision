// The one signal that says something changed. React and Swift both listen to it. Everything the data layer saves, loads or
// renames passes here, whoever caused it: this screen, another tab, or the server.
import { note } from './news.ts';
import type { Changes } from '../layer/changes.ts';
import { FIELDS } from '../layer/fields.ts';
import { _invalidateAndRerender, GB } from '../shared/data.ts';

export { dataVersion, kept, keptAsked, keptForStudent, noteChoice, onChange, rowKeyOf } from './news.ts';
export type { Moved, News } from './news.ts';

/** The one student whose marks these all are, and nobody else's. */
function onlyStudentIn(marks: readonly string[]): string | undefined {
  const [first, ...others] = new Set(marks.map(key => key.split('/')[0] ?? ''));
  return !first || others.length || first in FIELDS ? undefined : first;
}

let ofReports = 0;
/** How many of the changes `dataVersion` counts were to what reports say, and to nothing else. */
export const reportChanges = (): number => ofReports;

let isElsewhereHeard = false;

/** As data-api/changes.ts has it. The wait for a teacher who is typing or pressing is today's own. */
export function onElsewhere(hear: () => void): void {
  isElsewhereHeard = true;
  GB.registerMobileRerender(hear);
}
/** For open.ts, which knows the class on screen. */
export function tellElsewhere(): void {
  if (isElsewhereHeard) _invalidateAndRerender();
}

/** Tells every page what this layer hears, until the function it answers with is called. */
export const tellPages = (changes: Changes): (() => void) =>
  changes.onNews(({ marks }) => {
    if (marks.length && marks.every(key => key.startsWith('report/'))) ofReports += 1;
    note({ saving: true, ...(marks.length && { data: true, onlyStudent: onlyStudentIn(marks) }) });
  });
