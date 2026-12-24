// An id for each kind of thing, so a class's id can't be handed over as a student's. A new item has a local id until the
// server names it; changes.ts says when an id moves.
import { _resolveKnownId } from './layer.ts';

declare const kind: unique symbol;
type Id<K extends string> = string & { readonly [kind]: K };

export type ClassId = Id<'class'>;
export type StudentId = Id<'student'>;
export type AssessmentId = Id<'assessment'>;
export type CategoryId = Id<'category'>;
export type CompetencyId = Id<'competency'>;
/** A folder of competencies. */
export type FolderId = Id<'folder'>;
export type ModuleId = Id<'module'>;
/** What a level is given on: a competency, or a row of a rubric. */
export type RowId = Id<'row'>;
/** What an observation is tagged with: a disposition, a Core Competency or a tag the class made. */
export type TagId = Id<'tag'>;
/** A sentence starter. */
export type StarterId = Id<'starter'>;
export type ObservationId = Id<'observation'>;
/** Something done to the scores that can be taken back. */
export type ChangeId = Id<'change'>;

const isId = <K extends string>(value: unknown): value is Id<K> => typeof value === 'string' && value !== '';

function idOf<K extends string>(value: unknown, what: K): Id<K> {
  if (isId<K>(value)) return value;
  throw new Error(`A ${what} came without its id.`);
}

export const toClassId = (value: unknown): ClassId => idOf(value, 'class');
export const toStudentId = (value: unknown): StudentId => idOf(value, 'student');
export const toAssessmentId = (value: unknown): AssessmentId => idOf(value, 'assessment');
export const toCategoryId = (value: unknown): CategoryId => idOf(value, 'category');
export const toCompetencyId = (value: unknown): CompetencyId => idOf(value, 'competency');
export const toFolderId = (value: unknown): FolderId => idOf(value, 'folder');
export const toModuleId = (value: unknown): ModuleId => idOf(value, 'module');
export const toRowId = (value: unknown): RowId => idOf(value, 'row');
export const toTagId = (value: unknown): TagId => idOf(value, 'tag');
export const toStarterId = (value: unknown): StarterId => idOf(value, 'starter');
export const toObservationId = (value: unknown): ObservationId => idOf(value, 'observation');
export const toChangeId = (value: unknown): ChangeId => idOf(value, 'change');

/** The id a thing goes by now, for a screen that took it before the server named it. */
export const studentIdNow = (id: StudentId): StudentId => toStudentId(_resolveKnownId('student', id));
export const assessmentIdNow = (id: AssessmentId): AssessmentId => toAssessmentId(_resolveKnownId('assessment', id));
export const categoryIdNow = (id: CategoryId): CategoryId => toCategoryId(_resolveKnownId('category', id));
export const competencyIdNow = (id: CompetencyId): CompetencyId => toCompetencyId(_resolveKnownId('section', id));
export const moduleIdNow = (id: ModuleId): ModuleId => toModuleId(_resolveKnownId('module', id));
