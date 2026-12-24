import type { ClassId } from '../../../data-api/ids.ts';
import type { StudentQuestion } from '../../../data-api/asking.ts';
import { StudentPicture } from '../../../ui/StudentPicture.tsx';
import { colourOf } from '../../../data-api/students.ts';
import { LABELS } from '../model/labels.ts';
import { moreQuestions } from '../model/questions.ts';
import css from './Questions.module.css';

/** Opens the grader on the student and the assessment asked about, and nobody else. */
export type OnAnswer = (question: StudentQuestion, from: HTMLElement) => void;

const keyOf = ({ classId, studentId, assessmentId }: StudentQuestion): string =>
  `${classId}${studentId}${assessmentId}`;

/** What students ask, a line each, over the stacks: as many as there is room for, then how many more. */
export function QuestionLines(props: {
  readonly classId: ClassId;
  readonly questions: readonly StudentQuestion[];
  readonly lines: number;
  readonly onAnswer: OnAnswer;
}) {
  const { classId, questions, lines, onAnswer } = props;
  const next = questions[lines];
  const more = moreQuestions(questions.length, lines);
  if (!questions.length) return null;
  return (
    <div className={css['lines']}>
      {questions.slice(0, lines).map(question => (
        <button
          key={keyOf(question)}
          type="button"
          className={css['line']}
          onClick={event => onAnswer(question, event.currentTarget)}
        >
          <span className={css['asked']}>
            <b>{question.student}</b> asked on {question.title}
            {question.classId !== classId && ` · ${question.className}`}: “{question.words}”
          </span>
          <span className={css['answer']}>{LABELS.answer}</span>
        </button>
      ))}
      {next && more && (
        <button type="button" className={css['more']} onClick={event => onAnswer(next, event.currentTarget)}>
          {more}
        </button>
      )}
    </div>
  );
}

/** The same questions in full, for a class with no Inbox. */
export function QuestionsCard(props: { readonly questions: readonly StudentQuestion[]; readonly onAnswer: OnAnswer }) {
  const { questions, onAnswer } = props;
  if (!questions.length) return null;
  return (
    <section className={css['card']} aria-labelledby="dashboard-questions">
      <h2 id="dashboard-questions">
        {LABELS.questions} <span>{questions.length}</span>
      </h2>
      <p className={css['hint']}>{LABELS.questionsHint}</p>
      <ul>
        {questions.map(question => (
          <li key={keyOf(question)}>
            <StudentPicture initials={question.initials} colour={colourOf(question.studentId)} />
            <div>
              <p>
                <b>{question.student}</b>{' '}
                <span className={css['hint']}>
                  {[question.title, question.className, question.day].filter(Boolean).join(' · ')}
                </span>
              </p>
              <blockquote>{question.words}</blockquote>
              <button
                type="button"
                className={css['answer']}
                aria-label={`Answer ${question.student} in the grader`}
                onClick={event => onAnswer(question, event.currentTarget)}
              >
                {LABELS.answerInGrader}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
