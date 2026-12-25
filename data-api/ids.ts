// An id for each kind of thing, so a class's id can't be handed over as a student's. A new item has a local id until the
// server names it; changes.ts says when an id moves.
import './layer.ts';
import { _resolveKnownId } from '../shared/data-pending-ids.ts';

declare const kind: unique symbol;
type Id<K extends string> = string & { readonly [kind]: K };
/** A checkbox under one level of a rubric's row. */

export type AssessmentId = Id<'assessment'>;
/** One student's try at a quiz. */
export type AttemptId = Id<'attempt'>;
export type BulletinId = Id<'bulletin'>;
/** A photo or a PDF on a bulletin. */
export type BulletinFileId = Id<'bulletin file'>;
export type CategoryId = Id<'category'>;
/** Something done to the scores that can be taken back. */
export type ChangeId = Id<'change'>;
/** A checkbox under one level of a rubric's row. */
export type CheckId = Id<'check'>;
export type ClassId = Id<'class'>;
export type CompetencyId = Id<'competency'>;
/** A folder of competencies. */
export type FolderId = Id<'folder'>;
/** An entry under an observation. */
export type FollowUpId = Id<'follow-up'>;
/** One time work was handed in. */
export type HandInId = Id<'hand-in'>;
/** The tag a competency is stored as on work and rubrics, which is not always its own id. */
export type LinkedTagId = Id<'linked-tag'>;
export type ModuleId = Id<'module'>;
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
export type SubjectId = Id<'subject'>;
/** What an observation is tagged with: a disposition, a Core Competency or a tag the class made. */
export type TagId = Id<'tag'>;

const isId = <K extends string>(value: unknown): value is Id<K> => typeof value === 'string' && value !== '';

function idOf<K extends string>(value: unknown, what: K): Id<K> {
  if (isId<K>(value)) return value;
  throw new Error(`A ${what} came without its id.`);
}

export const assessmentIdNow = (id: AssessmentId): AssessmentId => toAssessmentId(_resolveKnownId('assessment', id));
export const categoryIdNow = (id: CategoryId): CategoryId => toCategoryId(_resolveKnownId('category', id));
export const competencyIdNow = (id: CompetencyId): CompetencyId => toCompetencyId(_resolveKnownId('section', id));
export const moduleIdNow = (id: ModuleId): ModuleId => toModuleId(_resolveKnownId('module', id));

export const observationIdNow = (id: ObservationId): ObservationId =>
  toObservationId(_resolveKnownId('observation', id));

/** The id a student or a piece of work goes by now, for a screen that took it before the server named it. */
export const studentIdNow = (id: StudentId): StudentId => toStudentId(_resolveKnownId('student', id));
export const toAssessmentId = (value: unknown): AssessmentId => idOf(value, 'assessment');
export const toAttemptId = (value: unknown): AttemptId => idOf(value, 'attempt');
export const toBulletinFileId = (value: unknown): BulletinFileId => idOf(value, 'bulletin file');
export const toBulletinId = (value: unknown): BulletinId => idOf(value, 'bulletin');
export const toCategoryId = (value: unknown): CategoryId => idOf(value, 'category');
export const toChangeId = (value: unknown): ChangeId => idOf(value, 'change');
export const toCheckId = (value: unknown): CheckId => idOf(value, 'check');
export const toClassId = (value: unknown): ClassId => idOf(value, 'class');
export const toCompetencyId = (value: unknown): CompetencyId => idOf(value, 'competency');
export const toFolderId = (value: unknown): FolderId => idOf(value, 'folder');
export const toFollowUpId = (value: unknown): FollowUpId => idOf(value, 'follow-up');
export const toHandInId = (value: unknown): HandInId => idOf(value, 'hand-in');
export const toLinkedTagId = (value: unknown): LinkedTagId => idOf(value, 'linked-tag');
export const toModuleId = (value: unknown): ModuleId => idOf(value, 'module');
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
export const toSubjectId = (value: unknown): SubjectId => idOf(value, 'subject');
export const toTagId = (value: unknown): TagId => idOf(value, 'tag');
