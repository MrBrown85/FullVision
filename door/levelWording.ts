// What each level of a competency means, in words: the teacher's own, else the curriculum bank's, else the BC scale's.
// The teacher's own is kept for them, in every class.
import { textOf } from '../data-api/check.ts';
import type { LevelMeaning } from './competencyScores.ts';
import { CompetencyWording } from '../shared/competency-wording.ts';
import { RubricDraft } from '../shared/rubric-draft.ts';
import { noteChoice } from './changes.ts';
import type { ClassId, LinkedTagId } from './ids.ts';
import { toCompetencyId, toLinkedTagId } from './ids.ts';
import { layer } from './parts.ts';
import type { WholeRubric, WordsByLevel } from './wholeRubric.ts';
import { toStored } from './wholeRubric.ts';

export interface OwnWords {
  readonly level: number;
  /** The teacher's own. '' for none. */
  readonly own: string;
  /** What is used without them. */
  readonly bank: string;
}

/** What one level of a competency looks like. */
export interface LevelExplained {
  /** The competency's name. */
  readonly title: string;
  readonly words: string;
  /** The competency's I Can statements: what Proficient means. */
  readonly means: readonly string[];
  /** The bank's. '' for none. */
  readonly next: string;
}

const LEVELS = [4, 3, 2, 1] as const;

/** A competency as the shared rules for wording read one. */
export function tagOf(classId: ClassId, tagId: LinkedTagId) {
  const own = layer().things.read(classId, 'competency', toCompetencyId(tagId));
  if (!own) return null;
  const { id, name, code, words, iCan, bankId } = own;
  return {
    id: String(id),
    label: name,
    code: code ?? '',
    text: words ?? '',
    i_can_statements: [...iCan],
    ...(bankId && { bank_id: bankId }),
  };
}

export const ownAt = (key: string, level: number): string => (key && layer().own?.wording(key, level)) || '';

const ownFor = (key: string) => Object.fromEntries(LEVELS.map(level => [level, ownAt(key, level)]));

/** `tagId` is what the competency is stored as. */
export function readOwnWords(classId: ClassId, tagId: LinkedTagId): readonly OwnWords[] {
  const tag = tagOf(classId, tagId);
  const key = RubricDraft.competencyKey(tag);
  return LEVELS.map(level => ({
    level,
    own: ownAt(key, level),
    bank: textOf(CompetencyWording.levelWording(tag, level, true).text),
  }));
}

/** Its words at each of the four levels. */
export const wordsFor = (classId: ClassId, tagId: LinkedTagId): WordsByLevel =>
  Object.fromEntries(readOwnWords(classId, tagId).map(({ level, own, bank }) => [level, own.trim() || bank]));

/** Null once the competency is gone. The bank is read first. */
export async function findLevelMeaning(
  classId: ClassId,
  tagId: LinkedTagId,
  level: number,
): Promise<LevelExplained | null> {
  await CompetencyWording.loadBank();
  return readLevelMeaning(classId, tagId, level);
}

export function readLevelMeaning(classId: ClassId, tagId: LinkedTagId, level: number): LevelMeaning | null {
  const tag = tagOf(classId, tagId);
  const lines = CompetencyWording.lines(tag, level);
  if (!tag || !lines) return null;
  const own = textOf(CompetencyWording.sentence(ownAt(RubricDraft.competencyKey(tag), level)));
  return {
    title: tag.label || tag.code,
    words: own || lines.descriptor,
    means: tag.i_can_statements.map(each => each.trim()).filter(Boolean),
    next: CompetencyWording.nextStep(tag, level),
    isAll: lines.ready,
  };
}

/** Empty words go back to the bank's. */
export function saveOwnWords(
  classId: ClassId,
  written: readonly { readonly tagId: LinkedTagId; readonly level: number; readonly text: string }[],
): void {
  for (const { tagId, level, text } of written) {
    const key = RubricDraft.competencyKey(tagOf(classId, tagId));
    if (key) layer().own?.setWording(key, level, text);
  }
  noteChoice();
}

/** A rubric teaches the next one: the teacher's own words in a row with one competency are kept for it. */
export function learnFrom(classId: ClassId, rubric: WholeRubric): void {
  const learnt = RubricDraft.savedEntries(toStored(rubric), id => tagOf(classId, toLinkedTagId(id)), ownFor);
  for (const { key, level, text } of learnt) layer().own?.setWording(key, level, text);
}

/** Fetches the bank's words, once. The words change when they come. */
export async function loadWording(): Promise<void> {
  await CompetencyWording.loadBank().catch(() => false);
  noteChoice();
}
