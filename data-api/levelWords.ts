// What each of the four levels means for a competency: the teacher's own words, else the curriculum bank's, else BC's
// general ones. Printed rubrics use the same (shared/competency-wording.ts).
import { may } from './access.ts';
import { noteChoice } from './changes.ts';
import type { Fields } from './check.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import { mapOf, rowsIn, tagOf } from './classMap.ts';
import type { ClassId, CompetencyId } from './ids.ts';
import './layer.ts';
import { getCompetencyDescriptor, saveCompetencyDescriptors } from '../shared/data-rubrics.ts';
import { CompetencyWording } from '../shared/competency-wording.ts';
import { RubricDraft } from '../shared/rubric-draft.ts';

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
const tagFor = (classId: ClassId, id: CompetencyId): Fields =>
  tagOf(fieldsOf(rowsIn(mapOf(classId), 'sections').find(section => section['id'] === id)));

export function readLevelWords(classId: ClassId, id: CompetencyId): readonly LevelMeaning[] {
  const tag = tagFor(classId, id);
  return LEVELS.map(level => {
    const { word, descriptor, next } = fieldsOf(CompetencyWording.lines(tag, level));
    const base = textOf(fieldsOf(CompetencyWording.levelWording(tag, level, true))['text']);
    const without = CompetencyWording.sentence(base);
    return { level, name: textOf(word), words: textOf(descriptor), next: textOf(next), without };
  });
}

/** The bank's words load the first time they are asked for. */
export async function askForLevelWords(): Promise<void> {
  if (await CompetencyWording.loadBank()) noteChoice();
}

/** Saves the levels the teacher changed. Emptied, or typed as they would be without, a level goes back. */
export function saveLevelWords(classId: ClassId, id: CompetencyId, typed: readonly LevelTyped[]): boolean {
  const key = textOf(RubricDraft.competencyKey(tagFor(classId, id)));
  if (!may(classId, 'manage') || !key) return false;
  const now = readLevelWords(classId, id);
  const entries = typed.flatMap(({ level, words }) => {
    const { words: was, without } = now.find(each => each.level === level) ?? { words: '', without: '' };
    const text = words.trim();
    return text === was ? [] : [{ key, level, text: text === without ? '' : text }];
  });
  Promise.resolve(saveCompetencyDescriptors(entries)).catch(() => {}); // the outbox sends it, and the sync dot says if it can't
  noteChoice();
  return true;
}

/** The teacher's words are filed under a competency's name and its I Can statements. A change to either takes them along. */
export function keepLevelWords(
  classId: ClassId,
  id: CompetencyId,
  to: { readonly name?: string; readonly iCan?: readonly string[] },
): void {
  if (to.name === undefined && to.iCan === undefined) return;
  const tag = tagFor(classId, id);
  const own = fieldsOf(getCompetencyDescriptor(RubricDraft.competencyKey(tag)));
  const next = {
    ...tag,
    ...(to.name !== undefined && { label: to.name }),
    i_can_statements: [...(to.iCan ?? listOf(tag['i_can_statements']).map(textOf))],
  };
  const key = textOf(RubricDraft.competencyKey(next));
  const entries = LEVELS.flatMap(level => (own[level] ? [{ key, level, text: textOf(own[level]) }] : []));
  if (key && entries.length) Promise.resolve(saveCompetencyDescriptors(entries)).catch(() => {});
}
