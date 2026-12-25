// What each delete asks first. Only what can't be brought back says so.
import type { ClassMap } from '../../../data-api/classMap.ts';
import type { ClassState } from '../../../data-api/classes.ts';
import type { ClassId, SubjectId } from '../../../data-api/ids.ts';
import type { MapChange } from '../../../data-api/mapChanges.ts';
import { mapMoves } from './competencies.ts';
import { LABELS } from './labels.ts';
import type { SettingsQuestion } from './moves.ts';

export function askDeleteClass(name: string, hasPhotos: boolean): SettingsQuestion {
  const what = hasPhotos ? 'assessments, scores and photos of student work' : 'assessments, and scores';
  const words = `Permanently delete ${name} with all its students, ${what}? It disappears now and is erased for good after 30 days.`;
  return {
    title: LABELS.deleteClass,
    words: [hasPhotos ? `${words} Deleted photos can’t come back.` : words],
    yes: LABELS.deleteClass,
  };
}

/** Its box also offers Download Records: `keep` is what is said beside it. */
export function askDeleteStudent(name: string, className: string, hasPhotos: boolean) {
  const what = hasPhotos ? 'reflections, reports and photos of their work' : 'reflections and reports';
  return {
    title: `Delete ${name} Permanently?`,
    words: `Their scores, observations, goals, ${what} in this class are deleted. This cannot be undone.`,
    keep: [
      `A CSV of ${name}’s scores and observations in ${className}.`,
      hasPhotos && 'Photos of their work are not in this file.',
    ]
      .filter(Boolean)
      .join(' '),
    yes: 'Delete Permanently',
  };
}

/** Its competencies leave the class and keep their scores (Colin, Dec 23 2026). Null when none are in it. */
export function askDeleteSubject(
  classId: ClassId,
  state: ClassState,
  map: ClassMap,
  subject: SubjectId,
): { readonly question: SettingsQuestion; readonly change: MapChange } | null {
  const ids = map.competencies.filter(each => each.subject === subject).map(({ id }) => id);
  if (!ids.length) return null;
  const change = { kind: 'remove' as const, ids };
  const name = map.subjects.find(({ id }) => id === subject)?.name ?? '';
  const count = ids.length === 1 ? 'competency' : `${ids.length} competencies`;
  return {
    change,
    question: {
      title: LABELS.deleteSubject,
      words: [
        `This deletes ${name} and its ${count}.`,
        ...mapMoves(classId, state, [change]),
        'Their scores are kept, so Re-link can put them back.',
      ],
      yes: LABELS.deleteSubject,
    },
  };
}
