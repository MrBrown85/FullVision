// Everything the Gradebook asks before its grid can show, in one answer, for the Mac: each question crosses to the engine
// and back.
import { readNamesWidth, readTitlesHeight } from '../../../data-api/gradebook.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import type { Filters } from '../model/filters.ts';
import type { Choices, Sheet } from '../model/sheet.ts';
import { firstChoices, readSheet } from '../model/sheet.ts';

export interface GradebookRead {
  /** What was asked for, or on a first visit what the page opens on. */
  readonly choices: Choices;
  readonly sheet: Sheet;
  readonly namesWidth: number | null;
  readonly titlesHeight: number | null;
}

/** `narrowed`: the filters another page sent the teacher here with. */
export function readGradebook(classId: ClassId, asked: Choices | null, narrowed: Filters | null): GradebookRead {
  const first = asked ?? firstChoices();
  const choices = asked || !narrowed ? first : { ...first, filters: narrowed };
  return {
    choices,
    sheet: readSheet(classId, choices),
    namesWidth: readNamesWidth(),
    titlesHeight: readTitlesHeight(),
  };
}
