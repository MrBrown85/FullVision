import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import type { StudentId } from '../../../data-api/ids.ts';
import type { PageStudent } from '../../../data-api/pageStudents.ts';
import { readPageStudents } from '../../../data-api/pageStudents.ts';
import { areAnswersRead, askForAnswers, readSent } from '../../../data-api/reflectAnswers.ts';
import type { Reflection } from '../../../data-api/reflections.ts';
import { readReflections } from '../../../data-api/reflections.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Segments } from '../../../ui/Segments.tsx';
import type { Asked } from '../model/answers.ts';
import { asked } from '../model/answers.ts';
import { REFLECT_LABELS } from '../model/reflectLabels.ts';
import { AnswerSummary } from './AnswerSummary.tsx';
import { ByStudent, StudentSheet } from './ByStudent.tsx';
import { Paper } from './Paper.tsx';
import parts from './Parts.module.css';
import { printPage } from './printPage.ts';
import css from './SeeAnswers.module.css';
import type { TabProps } from './TabProps.ts';
import { useRead } from './useRead.ts';

/** The reflection, or its Goal Check-In after it, with every answer. */
interface AnsweredForm {
  readonly reflection: Reflection;
  readonly questions: readonly Asked[];
  readonly removed: readonly Asked[];
  /** Who sent it, and when. */
  readonly sentAt: ReadonlyMap<StudentId, string>;
}

function formsOf(classId: TabProps['of']['id'], reflection: Reflection): readonly AnsweredForm[] {
  let after = 0;
  return [reflection, ...(reflection.checkIn ? [reflection.checkIn] : [])].map(each => {
    const sent = readSent(classId, each.id);
    const { live, removed, last } = asked(each.questions, sent, after);
    after = last;
    return {
      reflection: each,
      questions: live,
      removed,
      sentAt: new Map(sent.map(({ studentId, at }) => [studentId, at])),
    };
  });
}

const VIEWS = [
  { id: 'summary', name: REFLECT_LABELS.summary },
  { id: 'student', name: REFLECT_LABELS.byStudent },
] as const;
type View = (typeof VIEWS)[number]['id'];

interface Props extends TabProps {
  readonly id: string;
  readonly onBack: () => void;
}

/** See Answers: a reflection counted for the class, or one student's whole. */
export function SeeAnswers(props: Props) {
  const { of, id, onBack } = props;
  const isRead = useDoor(() => areAnswersRead(of.id));
  const reflection = useDoor(() => readReflections(of.id)?.find(each => each.id === id) ?? null);
  useEffect(() => askForAnswers(of.id), [of.id]);
  return (
    <div className={parts['stack']}>
      <div>
        <button type="button" className={parts['link']} onClick={onBack}>
          {REFLECT_LABELS.back}
        </button>
      </div>
      {isRead && reflection ? (
        <Answers {...props} reflection={reflection} />
      ) : (
        <p role="status">{isRead ? REFLECT_LABELS.noLongerHere : REFLECT_LABELS.reading}</p>
      )}
    </div>
  );
}

function Answers({ of, onOpenStudent, reflection }: Props & { readonly reflection: Reflection }) {
  const students = useDoor(() => readPageStudents(of.id));
  const forms = useRead(() => formsOf(of.id, reflection));
  const [view, setView] = useState<View>('summary');
  const [picked, setPicked] = useState<StudentId | null>(null);
  const { answered } = reflection;
  // The first in the list who answered, until one is picked.
  const student = students.find(({ id }) => (picked ? id === picked : answered.includes(id))) ?? students[0] ?? null;
  const count = `${answered.length} of ${students.length} answered`;
  const title = reflection.title || REFLECT_LABELS.reflection;
  const paper = [title, view === 'student' && student ? student.name : REFLECT_LABELS.summary, of.name];
  return (
    <>
      <div className={parts['between']}>
        <div>
          <h2 className={parts['title']}>{title}</h2>
          <p className={parts['hint']}>
            {[count, reflection.stateWords, reflection.untilWords].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className={parts['row']}>
          <Segments label={title} kind="tabs" segments={VIEWS} chosen={view} onChoose={setView} />
          <button type="button" className={parts['outline']} onClick={() => printPage(paper.join(' – '))}>
            {REFLECT_LABELS.print}
          </button>
        </div>
      </div>
      {view === 'summary' ? (
        <AnswerSummary {...{ students, forms }} {...{ answered, onOpenStudent }} />
      ) : (
        <ByStudent {...{ students, forms }} {...{ answered, student, onOpenStudent }} onPick={setPicked} />
      )}
      <Printed title={title} className={[of.name, of.block].filter(Boolean).join(' · ')}>
        {view === 'student' ? (
          student && (
            <>
              <strong>{student.name}</strong>
              <StudentSheet forms={forms} student={student} />
            </>
          )
        ) : (
          <>
            {count}
            <AnswerSummary {...{ students, forms }} answered={answered} onOpenStudent={null} />
          </>
        )}
      </Printed>
    </>
  );
}

const Printed = (props: { readonly title: string; readonly className: string; readonly children: ReactNode }) => (
  <Paper>
    <div className={css['paper']}>
      <header>
        <h1>{props.title}</h1>
        {props.className}
      </header>
      {props.children}
    </div>
  </Paper>
);

export interface AnswersGiven {
  readonly students: readonly PageStudent[];
  readonly forms: readonly AnsweredForm[];
  readonly answered: readonly StudentId[];
}
