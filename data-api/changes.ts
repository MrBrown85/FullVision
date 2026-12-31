// The one signal that says something changed. React and Swift both listen to it. Everything the data layer saves or loads
// passes here, whoever caused it: this screen, another tab, or the server.
import { note, noteChoice } from './news.ts';
import type { Changes } from '../layer/changes.ts';
import { FIELDS } from '../layer/fields.ts';
import { onceCalm } from '../shared/boxes-in-use.ts';

export { dataVersion, kept, keptAsked, keptForStudent, noteChoice, onChange } from './news.ts';

/** The one student whose marks these all are, and nobody else's. */
function onlyStudentIn(marks: readonly string[]): string | undefined {
  const [first, ...others] = new Set(marks.map(key => key.split('/')[0] ?? ''));
  return !first || others.length || first in FIELDS ? undefined : first;
}

let ofReports = 0;
/** How many of the changes `dataVersion` counts were to what reports say, and to nothing else. */
export const reportChanges = (): number => ofReports;

let hearElsewhere: (() => void) | null = null;

/** What is on screen was changed elsewhere: on another device, in another tab, or by the server. It waits until nobody is
    typing or pressing, so a screen that is drawn afresh loses neither. For the phone app, whose own presses change its
    screen in place. One screen hears it at a time. */
export const onElsewhere = (hear: () => void): void => void (hearElsewhere = hear);

/** For open.ts, which knows the class on screen. */
export function tellElsewhere(): void {
  if (hearElsewhere) onceCalm(hearElsewhere, noteChoice);
}

/** Tells every page what this layer hears, until the function it answers with is called. */
export const tellPages = (changes: Changes): (() => void) =>
  changes.onNews(({ marks }) => {
    if (marks.length && marks.every(key => key.startsWith('report/'))) ofReports += 1;
    note({ saving: true, ...(marks.length && { data: true, onlyStudent: onlyStudentIn(marks) }) });
  });
