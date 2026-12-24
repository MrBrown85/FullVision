import type { StudentId } from '../../../data-api/ids.ts';
import type { PageStudent } from '../../../data-api/pageStudents.ts';
import { Picker } from '../../../ui/Picker.tsx';
import type { Asked } from '../model/answers.ts';
import { answerLines } from '../model/answers.ts';
import { shortDay } from '../model/cards.ts';
import { REFLECT_LABELS } from '../model/reflectLabels.ts';
import { coreName } from './AnswerNames.tsx';
import { QuestionHead } from './AnswerSummary.tsx';
import parts from './Parts.module.css';
import type { AnswersGiven } from './SeeAnswers.tsx';
import css from './SeeAnswers.module.css';

/** One student's whole reflection, with the way to the one before and after. */
export function ByStudent(
  props: AnswersGiven & {
    readonly student: PageStudent | null;
    readonly onPick: (id: StudentId) => void;
    readonly onOpenStudent: (id: StudentId) => void;
  },
) {
  const { students, forms, answered, student, onPick, onOpenStudent } = props;
  if (!student) return <p>{REFLECT_LABELS.noStudents}</p>;
  const at = students.indexOf(student);
  const step = (name: string, to: PageStudent | undefined) => (
    <button type="button" className={parts['outline']} disabled={!to} onClick={() => to && onPick(to.id)}>
      {name}
    </button>
  );
  return (
    <>
      <div className={parts['row']}>
        {step(REFLECT_LABELS.previous, students[at - 1])}
        <Picker
          label={REFLECT_LABELS.student}
          isSmall
          choices={students.map(({ id, name }) => ({
            id,
            name: answered.includes(id) ? name : `${name} · ${REFLECT_LABELS.notAnswered}`,
          }))}
          chosen={student.id}
          onChoose={onPick}
        />
        {step(REFLECT_LABELS.next, students[at + 1])}
        <span className={parts['hint']}>
          {at + 1} of {students.length}
        </span>
        <button type="button" className={parts['link']} onClick={() => onOpenStudent(student.id)}>
          Open {student.name}’s Page
        </button>
      </div>
      <div className={css['sheet']}>
        <StudentSheet forms={forms} student={student} />
      </div>
    </>
  );
}

export function StudentSheet({ forms, student }: Pick<AnswersGiven, 'forms'> & { readonly student: PageStudent }) {
  const mine = ({ answers }: Asked) => answers.find(({ studentId }) => studentId === student.id);
  const removed = forms.flatMap(form => form.removed).filter(mine);
  const one = (asked: Asked) => {
    const answer = mine(asked);
    const lines = answer ? answerLines(asked.question, answer.given, coreName) : [REFLECT_LABELS.noAnswer];
    return (
      <div key={asked.question.id} className={css['one']}>
        <QuestionHead asked={asked} />
        {asked.question.kind !== 'section' &&
          lines.map((line, at) => (
            <p key={`${at}|${line}`} className={answer ? undefined : parts['hint']}>
              {line}
            </p>
          ))}
      </div>
    );
  };
  return (
    <>
      {forms.map(({ reflection, questions, sentAt }, at) => {
        const sent = sentAt.get(student.id);
        return (
          <section key={reflection.id} className={parts['stack']}>
            {at > 0 && <h3 className={parts['title']}>{reflection.title || REFLECT_LABELS.checkIn}</h3>}
            <p className={parts['hint']}>
              {sent === undefined ? `${student.firstName} hasn’t answered yet.` : `Sent ${shortDay(sent)}`}
            </p>
            {questions.map(one)}
          </section>
        );
      })}
      {removed.length > 0 && (
        <section className={parts['stack']}>
          <h3 className={parts['title']}>{REFLECT_LABELS.removedQuestions}</h3>
          {removed.map(one)}
        </section>
      )}
    </>
  );
}
