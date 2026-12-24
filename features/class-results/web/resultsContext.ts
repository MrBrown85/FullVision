import { createContext, use } from 'react';
import type { AssessmentId, ClassId, QuestionId, StudentId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';

/** What every part of the panel needs to know, and can ask for. */
export interface ResultsPage {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
  readonly students: ReadonlyMap<StudentId, Student>;
  readonly studentPage: (studentId: StudentId) => string;
  /** The quiz on this work, at a question. */
  readonly questionPage: (questionId: QuestionId) => string;
  readonly openGradebook: (classId: ClassId) => void;
  /** The class's observations, in full. */
  readonly observationsPage: string;
  /** Opens Add Observation on these students, about this work. */
  readonly observe: (students: readonly Student[], opener: HTMLElement) => void;
}

export const ResultsContext = createContext<ResultsPage | null>(null);

export function useResults(): ResultsPage {
  const page = use(ResultsContext);
  if (!page) throw new Error('Class Results draws its parts inside its own panel.');
  return page;
}
