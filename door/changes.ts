// The one signal that says something changed, as data-api/changes.ts has it, told by the new layer: this screen, another
// tab, or the server.
import { note } from '../data-api/news.ts';
import type { Changes } from '../layer/changes.ts';
import { FIELDS } from '../layer/fields.ts';

export { dataVersion, kept, keptAsked, keptForStudent, noteChoice, onChange, rowKeyOf } from '../data-api/news.ts';

/** The one student whose marks these all are, and nobody else's. */
function onlyStudentIn(marks: readonly string[]): string | undefined {
  const [first, ...others] = new Set(marks.map(key => key.split('/')[0] ?? ''));
  return !first || others.length || first in FIELDS ? undefined : first;
}

let ofReports = 0;
/** How many of the changes `dataVersion` counts were to what reports say, and to nothing else. */
export const reportChanges = (): number => ofReports;

/** Tells every page what this layer hears, until the function it answers with is called. */
export const tellPages = (changes: Changes): (() => void) =>
  changes.onNews(({ marks }) => {
    if (marks.length && marks.every(key => key.startsWith('report/'))) ofReports += 1;
    note({ saving: true, ...(marks.length && { data: true, onlyStudent: onlyStudentIn(marks) }) });
  });
