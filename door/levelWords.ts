// What each of the four levels means for a competency: the teacher's own words, else the curriculum bank's, else BC's
// general ones. Printed rubrics use the same.
import { fieldsOf, textOf } from '../data-api/check.ts';
import { CompetencyWording } from '../shared/competency-wording.ts';
import { RubricDraft } from '../shared/rubric-draft.ts';
import { may } from './access.ts';
import type { ClassId, CompetencyId } from './ids.ts';
import { toLinkedTagId } from './ids.ts';
import { loadWording, ownAt, saveOwnWords, tagOf } from './levelWording.ts';
import { layer } from './parts.ts';

export interface LevelMeaning {
  readonly level: number;
  /** "Developing" */
  readonly name: string;
  readonly words: string;
  /** '' at Extending, and for a competency that isn't the curriculum's. */
  readonly next: string;
  /** What shows when the teacher has written nothing. */
  readonly without: string;
}

export interface LevelTyped {
  readonly level: number;
  readonly words: string;
}

const LEVELS = [1, 2, 3, 4];

const tagFor = (classId: ClassId, id: CompetencyId) => tagOf(classId, toLinkedTagId(id));

export function readLevelWords(classId: ClassId, id: CompetencyId): readonly LevelMeaning[] {
  const tag = tagFor(classId, id);
  const key = RubricDraft.competencyKey(tag);
  return LEVELS.map(level => {
    const { word, next } = fieldsOf(CompetencyWording.lines(tag, level));
    const without = CompetencyWording.sentence(CompetencyWording.levelWording(tag, level, true).text);
    const own = ownAt(key, level).trim();
    return {
      level,
      name: textOf(word),
      words: own ? CompetencyWording.sentence(own) : without,
      next: textOf(next),
      without,
    };
  });
}

/** The bank's words load the first time they are asked for. */
export const askForLevelWords = loadWording;

/** Saves the levels the teacher changed. Emptied, or typed as they would be without, a level goes back. */
export function saveLevelWords(classId: ClassId, id: CompetencyId, typed: readonly LevelTyped[]): boolean {
  if (!may(classId, 'manage') || !RubricDraft.competencyKey(tagFor(classId, id))) return false;
  const now = readLevelWords(classId, id);
  const changed = typed.flatMap(({ level, words }) => {
    const { words: was, without } = now.find(each => each.level === level) ?? { words: '', without: '' };
    const text = words.trim();
    return text === was ? [] : [{ tagId: toLinkedTagId(id), level, text: text === without ? '' : text }];
  });
  saveOwnWords(classId, changed);
  return true;
}

/** The teacher's words are filed under a competency's name and its I Can statements. A change to either takes them along. */
export function keepLevelWords(
  classId: ClassId,
  id: CompetencyId,
  to: { readonly name?: string; readonly iCan?: readonly string[] },
): void {
  const tag = tagFor(classId, id);
  if (!tag || (to.name === undefined && to.iCan === undefined)) return;
  const next = { ...tag, label: to.name ?? tag.label, i_can_statements: [...(to.iCan ?? tag.i_can_statements)] };
  const [was, now] = [RubricDraft.competencyKey(tag), RubricDraft.competencyKey(next)];
  if (!now || now === was) return;
  for (const level of LEVELS) {
    const own = ownAt(was, level);
    if (own) layer().own?.setWording(now, level, own);
  }
}
