// The ids, as data-api/ids.ts has them. Here a new item is made with the id it keeps, so an id is always the one it has now.
import type {
  AssessmentId,
  CategoryId,
  CompetencyId,
  ModuleId,
  ObservationId,
  RowId,
  StudentId,
} from '../data-api/ids.ts';
import type { CriterionId } from '../layer/ids.ts';

export * from '../data-api/ids.ts';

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
