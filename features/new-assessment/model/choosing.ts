// Choose Competencies: which show for a search, in their folders, and what a tick does.
import type { CompetencyId, FolderId } from '../../../data-api/ids.ts';
import type { ClassCompetencies } from '../../../data-api/competencies.ts';
import type { Choosable } from '../../../data-api/newAssessment.ts';
import { LABELS } from './labels.ts';

export interface ChoosingFolder {
  /** Null for those in no folder. */
  readonly id: FolderId | null;
  readonly name: string;
  readonly shown: readonly Choosable[];
}

/** The folders with something to show. A search looks in the code, the name and the wording. */
export function foldersShown(
  competencies: ClassCompetencies,
  choosable: readonly Choosable[],
  search: string,
): readonly ChoosingFolder[] {
  const { folders, loose } = competencies;
  const wanted = search.trim().toLowerCase();
  const rest = { id: null, name: folders.length ? LABELS.otherCompetencies : LABELS.competencies, competencies: loose };
  return [...folders, rest]
    .map(({ id, name, competencies: held }) => {
      const shown = choosable
        .filter(one => held.some(competency => competency.id === one.id))
        .filter(one => `${one.code}\n${one.name}\n${one.wording}`.toLowerCase().includes(wanted));
      return { id, name, shown };
    })
    .filter(({ shown }) => shown.length);
}

/** Turns these on, or off when every one of them is on already. */
export const withTicked = (chosen: readonly CompetencyId[], ids: readonly CompetencyId[]): readonly CompetencyId[] =>
  ids.every(id => chosen.includes(id)) ? chosen.filter(id => !ids.includes(id)) : [...new Set([...chosen, ...ids])];

export const chosenWords = (count: number): string => (count ? `${count} chosen` : 'None chosen');
