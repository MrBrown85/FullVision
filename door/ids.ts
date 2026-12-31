// The ids, as data-api/ids.ts has them. Here a new item is made with the id it keeps, so an id is always the one it has now.
import type { CriterionId, Id } from '../layer/ids.ts';

export type AssessmentId = Id<'assessment'>;

/** One student's try at a quiz. */
export type AttemptId = Id<'try'>;

export type BulletinId = Id<'bulletin'>;

/** A photo or a PDF on a bulletin. */
export type BulletinFileId = Id<'bulletin file'>;

export type CategoryId = Id<'category'>;

/** Something done to the scores that can be taken back. */
export type ChangeId = Id<'change'>;

/** A checkbox under one level of a rubric's row. */
export type CheckId = Id<'checkbox'>;

export type ClassId = Id<'class'>;

export type CompetencyId = Id<'competency'>;

/** A folder of competencies. */
export type FolderId = Id<'folder'>;

/** An entry under an observation. */
export type FollowUpId = Id<'followup'>;

/** One time work was handed in. */
export type HandInId = Id<'handin'>;

/** The tag a competency is stored as on work and rubrics, which is not always its own id. */
export type LinkedTagId = Id<'linked-tag'>;

export type ModuleId = Id<'unit'>;

export type ObservationId = Id<'observation'>;

/** A page of what was handed in. */
export type PageId = Id<'page'>;

/** A part of a recording. */
export type SoundPartId = Id<'part'>;

/** A comment at a moment of a recording, or the moment a level was picked. */
export type MomentId = Id<'moment'>;

/** A comment pinned to a student's writing. */
export type PinId = Id<'pin'>;

/** A mark the teacher drew on a page. */
export type MarkId = Id<'mark'>;

/** A picture on a quiz's question. */
export type PictureId = Id<'picture'>;

/** A question of a quiz. */
export type QuestionId = Id<'question'>;

/** What a level is given on: a competency, or a row of a rubric. */
export type RowId = Id<'row'>;

export type RubricId = Id<'rubric'>;

/** A sentence starter. */
export type StarterId = Id<'starter'>;

export type StudentId = Id<'student'>;

/** One of a class's courses: its competencies are under it. */
export type SubjectId = Id<'course'>;

/** What an observation is tagged with: a disposition, a Core Competency or a tag the class made. */
export type TagId = Id<'tag'>;

const isId = <K extends string>(value: unknown): value is Id<K> => typeof value === 'string' && value !== '';

function idOf<K extends string>(value: unknown, what: K): Id<K> {
  if (isId<K>(value)) return value;
  throw new Error(`A ${what} came without its id.`);
}

export const toAssessmentId = (value: unknown): AssessmentId => idOf(value, 'assessment');

export const toAttemptId = (value: unknown): AttemptId => idOf(value, 'try');

export const toBulletinFileId = (value: unknown): BulletinFileId => idOf(value, 'bulletin file');

export const toBulletinId = (value: unknown): BulletinId => idOf(value, 'bulletin');

export const toCategoryId = (value: unknown): CategoryId => idOf(value, 'category');

export const toChangeId = (value: unknown): ChangeId => idOf(value, 'change');

export const toCheckId = (value: unknown): CheckId => idOf(value, 'checkbox');

export const toClassId = (value: unknown): ClassId => idOf(value, 'class');

export const toCompetencyId = (value: unknown): CompetencyId => idOf(value, 'competency');

export const toFolderId = (value: unknown): FolderId => idOf(value, 'folder');

export const toFollowUpId = (value: unknown): FollowUpId => idOf(value, 'followup');

export const toHandInId = (value: unknown): HandInId => idOf(value, 'handin');

export const toLinkedTagId = (value: unknown): LinkedTagId => idOf(value, 'linked-tag');

export const toModuleId = (value: unknown): ModuleId => idOf(value, 'unit');

export const toObservationId = (value: unknown): ObservationId => idOf(value, 'observation');

export const toQuestionId = (value: unknown): QuestionId => idOf(value, 'question');

export const toPageId = (value: unknown): PageId => idOf(value, 'page');

export const toPartId = (value: unknown): SoundPartId => idOf(value, 'part');

export const toMomentId = (value: unknown): MomentId => idOf(value, 'moment');

export const toPinId = (value: unknown): PinId => idOf(value, 'pin');

export const toMarkId = (value: unknown): MarkId => idOf(value, 'mark');

export const toPictureId = (value: unknown): PictureId => idOf(value, 'picture');

export const toRowId = (value: unknown): RowId => idOf(value, 'row');

export const toRubricId = (value: unknown): RubricId => idOf(value, 'rubric');

export const toStarterId = (value: unknown): StarterId => idOf(value, 'starter');

export const toStudentId = (value: unknown): StudentId => idOf(value, 'student');

export const toSubjectId = (value: unknown): SubjectId => idOf(value, 'course');

export const toTagId = (value: unknown): TagId => idOf(value, 'tag');

export const assessmentIdNow = (id: AssessmentId): AssessmentId => id;

export const categoryIdNow = (id: CategoryId): CategoryId => id;

export const competencyIdNow = (id: CompetencyId): CompetencyId => id;

export const moduleIdNow = (id: ModuleId): ModuleId => id;

export const observationIdNow = (id: ObservationId): ObservationId => id;

export const studentIdNow = (id: StudentId): StudentId => id;

/** A rubric's row, as the layer keeps one. */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the same id, said of a row that is a rubric's
export const toCriterionId = (row: RowId): CriterionId => row as string as CriterionId;

/** Another id for the same kind of thing. */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a new id, for what the old one was for
export const anotherId = <T extends string>(_old: T): T => crypto.randomUUID() as string as T;
