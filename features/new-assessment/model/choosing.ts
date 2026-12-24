// Choose Competencies: which show for a search, in their folders.
import type { FolderId } from '../../../data-api/ids.ts';
import type { ClassCompetencies } from '../../../data-api/competencies.ts';
import type { Choosable } from '../../../data-api/newAssessment.ts';
import { LABELS } from './labels.ts';

export interface ChoosingFolder {
  /** Null for those in no folder. */
  readonly id: FolderId | null;
  readonly name: string;
  /** Those the search finds. */
  readonly competencies: readonly Choosable[];
}

/** The folders with something to show. A search looks in the code, the name and the wording. */
export function foldersShown(
  inClass: ClassCompetencies,
  choosable: readonly Choosable[],
  search: string,
): readonly ChoosingFolder[] {
  const { folders, loose } = inClass;
  const wanted = search.trim().toLowerCase();
  const rest = { id: null, name: folders.length ? LABELS.otherCompetencies : LABELS.competencies, competencies: loose };
  return [...folders, rest]
    .map(({ id, name, competencies: held }) => {
      const competencies = choosable
        .filter(one => held.some(competency => competency.id === one.id))
        .filter(one => `${one.code}\n${one.name}\n${one.wording}`.toLowerCase().includes(wanted));
      return { id, name, competencies };
    })
    .filter(({ competencies }) => competencies.length);
}

export const chosenWords = (count: number): string => (count ? `${count} chosen` : 'None chosen');
