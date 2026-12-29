// What each level means on a competency, to start a question assessed by level from: the teacher's own wording, then the
// BC bank's, then general words.
import { textOf } from '../data-api/check.ts';
import type { LevelWording } from '../data-api/quizWording.ts';
import { LONGEST_DESCRIPTOR } from '../data-api/quizWording.ts';
import { CompetencyWording } from '../shared/competency-wording.ts';
import { RubricDraft } from '../shared/rubric-draft.ts';
import { kept } from './changes.ts';
import type { ClassId, CompetencyId } from './ids.ts';
import { toLinkedTagId } from './ids.ts';
import { loadWording, ownAt, tagOf } from './levelWording.ts';

export { LONGEST_DESCRIPTOR };
export type { LevelWording } from '../data-api/quizWording.ts';

const wordingFor = kept((classId: ClassId, competencyId: string): LevelWording => {
  const tag = competencyId ? tagOf(classId, toLinkedTagId(competencyId)) : null;
  const key = tag ? RubricDraft.competencyKey(tag) : '';
  const levels = [1, 2, 3, 4].map(level => ({
    own: ownAt(key, level).trim(),
    bank: CompetencyWording.levelWording(tag, level, true),
  }));
  return {
    descriptors: levels.map(({ own, bank }) =>
      textOf(CompetencyWording.sentence(own || bank.text)).slice(0, LONGEST_DESCRIPTOR),
    ),
    isReady: levels.every(({ bank }) => bank.ready),
  };
});

export const readLevelWording = (classId: ClassId, competencyId: CompetencyId | null): LevelWording =>
  wordingFor(classId, competencyId ?? '');

export const loadLevelWording = loadWording;
