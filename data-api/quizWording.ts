// What each level means on a competency, to start a question assessed by level from: the teacher's own wording, then the
// BC bank's, then general words. The bank is a file of its own, read when it is first wanted.
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, textOf } from './check.ts';
import type { ClassId, CompetencyId } from './ids.ts';
import './layer.ts';
import { CompetencyWording } from '../shared/competency-wording.ts';
import { getTagById } from '../shared/data-learning-map.ts';

export interface LevelWording {
  /** Emerging first. */
  readonly descriptors: readonly string[];
  /** False until the bank has been read. */
  readonly isReady: boolean;
}

/** The most a descriptor holds. */
export const LONGEST_DESCRIPTOR = 300;

const wordingFor = kept((classId: ClassId, competencyId: string): LevelWording => {
  const tag: unknown = competencyId ? getTagById(classId, competencyId) : null;
  const levels = [1, 2, 3, 4].map(level => fieldsOf(CompetencyWording.levelWording(tag, level)));
  const cut = (text: unknown) => textOf(CompetencyWording.sentence(text)).slice(0, LONGEST_DESCRIPTOR);
  return { descriptors: levels.map(({ text }) => cut(text)), isReady: levels.every(({ ready }) => ready === true) };
});

export const readLevelWording = (classId: ClassId, competencyId: CompetencyId | null): LevelWording =>
  wordingFor(classId, competencyId ?? '');

export async function loadLevelWording(): Promise<void> {
  await CompetencyWording.loadBank();
  noteChoice();
}
