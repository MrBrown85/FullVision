// The ids, as data-api/ids.ts has them. Here a new item is made with the id it keeps, so an id is always the one it has now.
import type { AssessmentId, CategoryId, CompetencyId, ModuleId, ObservationId, StudentId } from '../data-api/ids.ts';

export * from '../data-api/ids.ts';

export const assessmentIdNow = (id: AssessmentId): AssessmentId => id;
export const categoryIdNow = (id: CategoryId): CategoryId => id;
export const competencyIdNow = (id: CompetencyId): CompetencyId => id;
export const moduleIdNow = (id: ModuleId): ModuleId => id;
export const observationIdNow = (id: ObservationId): ObservationId => id;
export const studentIdNow = (id: StudentId): StudentId => id;
