// What each level of a competency means, in words: the teacher's own, else the curriculum bank's, else the BC scale's.
// The teacher's own is kept for them, in every class.
import { noteChoice } from './changes.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import type { ClassId, LinkedTagId } from './ids.ts';
import { toLinkedTagId } from './ids.ts';
import './layer.ts';
import { CompetencyWording } from '../shared/competency-wording.ts';
import { getTagById } from '../shared/data-learning-map.ts';
import {
  getCompetencyDescriptor,
  loadCompetencyDescriptors,
  saveCompetencyDescriptors,
} from '../shared/data-rubrics.ts';
import { RubricDraft } from '../shared/rubric-draft.ts';
import type { WholeRubric, WordsByLevel } from './wholeRubric.ts';
import { toStored } from './wholeRubric.ts';

const LEVELS = [4, 3, 2, 1] as const;

const tagOf = (classId: ClassId, tagId: LinkedTagId) => fieldsOf(getTagById(classId, tagId));

/** A save that fails shows on the sync dot. */
const send = (entries: Parameters<typeof saveCompetencyDescriptors>[0]): void =>
  void Promise.resolve<unknown>(saveCompetencyDescriptors(entries)).catch(() => {});

/** Its words at each of the four levels. `tagId` is what the competency is stored as. */
export function wordsFor(classId: ClassId, tagId: LinkedTagId): WordsByLevel {
  const tag = tagOf(classId, tagId);
  return Object.fromEntries(LEVELS.map(level => [level, textOf(CompetencyWording.levelWording(tag, level).text)]));
}

export interface OwnWords {
  readonly level: number;
  /** The teacher's own. '' for none. */
  readonly own: string;
  /** What is used without them. */
  readonly bank: string;
}

export function readOwnWords(classId: ClassId, tagId: LinkedTagId): readonly OwnWords[] {
  const tag = tagOf(classId, tagId);
  const own = fieldsOf(getCompetencyDescriptor(RubricDraft.competencyKey(tag)));
  return LEVELS.map(level => ({
    level,
    own: textOf(own[level]),
    bank: textOf(CompetencyWording.levelWording(tag, level, true).text),
  }));
}

/** Empty words go back to the bank's. */
export function saveOwnWords(
  classId: ClassId,
  written: readonly { readonly tagId: LinkedTagId; readonly level: number; readonly text: string }[],
): void {
  const entries = written.map(({ tagId, level, text }) => ({
    key: RubricDraft.competencyKey(tagOf(classId, tagId)),
    level,
    text,
  }));
  send(entries);
  noteChoice();
}

/** A rubric teaches the next one: the teacher's own words in a row with one competency are kept for it. */
export function learnFrom(classId: ClassId, rubric: WholeRubric): void {
  send(RubricDraft.savedEntries(toStored(rubric), id => tagOf(classId, toLinkedTagId(id)), getCompetencyDescriptor));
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

/** Null once the competency is gone. The bank is read first. */
export async function findLevelMeaning(
  classId: ClassId,
  tagId: LinkedTagId,
  level: number,
): Promise<LevelExplained | null> {
  await CompetencyWording.loadBank();
  const tag = tagOf(classId, tagId);
  const { descriptor, iCans, next } = fieldsOf(CompetencyWording.lines(tag, level));
  if (!tag['id']) return null;
  const title = textOf(tag['label']) || textOf(tag['code']);
  return { title, words: textOf(descriptor), means: listOf(iCans).map(textOf), next: textOf(next) };
}

/** Fetches the bank's words and the teacher's own, once each. The words change when they come. */
export async function loadWording(): Promise<void> {
  await Promise.all([CompetencyWording.loadBank(), loadCompetencyDescriptors()]).catch(() => {});
  noteChoice();
}
