import type { ReactNode } from 'react';
import { useId, useMemo, useState } from 'react';
import type { Assessment } from '../../../data-api/assessments.ts';
import { readAssessment } from '../../../data-api/assessments.ts';
import type { AssessmentId, ClassId, QuestionId, StudentId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import { readStudents } from '../../../data-api/students.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { SidePanel } from '../../../ui/SidePanel.tsx';
import type { ResultsLook } from '../model/look.ts';
import { BenchmarkResults } from './BenchmarkResults.tsx';
import type { BodyProps } from './body.ts';
import css from './ClassResults.module.css';
import { CompleteResults } from './CompleteResults.tsx';
import { Header } from './Header.tsx';
import { LevelResults } from './LevelResults.tsx';
import { PointsResults } from './PointsResults.tsx';
import { ResultsContext } from './resultsContext.ts';

/** The pages it leads to. */
export interface Ways {
  readonly studentPage: (studentId: StudentId) => string;
  readonly editPage: (assessmentId: AssessmentId) => string;
  readonly printPage: (assessmentId: AssessmentId) => string;
  readonly observationsPage: string;
  /** Opens another class's Gradebook. */
  readonly openGradebook: (classId: ClassId) => void;
  /** A quiz, at one of its questions. */
  readonly questionPage: (assessmentId: AssessmentId, questionId: QuestionId) => string;
}

export type Observe = (students: readonly Student[], work: Assessment, opener: HTMLElement) => void;

/** Opens the Grader on this work. Then the keyboard goes back to `opener`. */
export type Grade = (work: AssessmentId, opener: HTMLElement) => void;

interface Props extends Pick<BodyProps, 'onLook' | 'onMarked'> {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
  readonly look: ResultsLook;
  readonly isOpen: boolean;
  readonly opening: number;
  readonly opener: HTMLElement | null;
  readonly ways: Ways;
  /** Opens Add Observation on these students, about this work. Then the keyboard goes back to `opener`. */
  readonly observe: Observe;
  readonly grade: Grade;
  readonly onClose: () => void;
  readonly onGone: () => void;
}

/** Class Results: how the class did on one piece of work, and whom to follow up with. */
export function ClassResults(props: Props): ReactNode {
  const { classId, assessmentId, ways, observe } = props;
  const id = useId();
  const now = useDoor(() => readAssessment(classId, assessmentId));
  const everyone = useDoor(() => readStudents(classId, 'lastName'));
  const students = useMemo(() => new Map<StudentId, Student>(everyone.map(one => [one.id, one])), [everyone]);
  // Deleted while its results are open: the title stays while they slide away.
  const [last, setLast] = useState(now);
  if (now && now !== last) setLast(now);
  if (!last) return null;
  const { studentPage, observationsPage, openGradebook } = ways;
  const page = {
    classId,
    assessmentId,
    students,
    studentPage,
    observationsPage,
    openGradebook,
    questionPage: (questionId: QuestionId) => ways.questionPage(assessmentId, questionId),
    observe: (whom: readonly Student[], opener: HTMLElement) => observe(whom, last, opener),
  };
  return (
    <SidePanel
      isOpen={props.isOpen && now !== null}
      labelledBy={id}
      opener={props.opener}
      onClose={props.onClose}
      onGone={props.onGone}
    >
      <ResultsContext value={page}>
        {/* Each opening starts from the title, with nothing picked. */}
        <div key={props.opening} className={css['results']}>
          <Header
            id={id}
            assessment={last}
            editPage={ways.editPage(assessmentId)}
            printPage={ways.printPage(assessmentId)}
            onGrade={opener => props.grade(assessmentId, opener)}
            onClose={props.onClose}
          />
          <Body {...props} assessment={last} />
        </div>
      </ResultsContext>
    </SidePanel>
  );
}

const BODIES = {
  levels: LevelResults,
  points: PointsResults,
  complete: CompleteResults,
  dibels: BenchmarkResults,
} as const satisfies Record<Assessment['scoring'], (props: BodyProps) => ReactNode>;

function Body({ assessment, look, onLook, onMarked }: BodyProps) {
  const Results = BODIES[assessment.scoring];
  return <Results assessment={assessment} look={look} onLook={onLook} onMarked={onMarked} />;
}
