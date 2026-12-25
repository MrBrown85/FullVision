import type { QuizLevel } from '../../../data-api/quizTries.ts';
import type { QuizStudent } from '../../../data-api/quizzes.ts';
import { stepRead } from '../../../data-api/quizConfirm.ts';
import { Icon } from '../../../ui/Icon.tsx';
import { LABELS as SHARED } from '../../../ui/labels.ts';
import type { OnlyStudents } from '../model/card.ts';
import { whyNone } from '../model/card.ts';
import { LABELS } from '../model/labels.ts';
import css from './ByCompetency.module.css';
import links from './Links.module.css';
import { Name } from './RowParts.tsx';
import { Only } from './Only.tsx';
import type { Grading } from './useGrading.ts';

/** Everyone's level on each competency, in one table. A name or a level opens that student. */
export function ByCompetency(props: {
  readonly grading: Grading;
  /** Null for the whole class. */
  readonly only: OnlyStudents | null;
  readonly onShowAll: () => void;
}) {
  const { grading, only } = props;
  const { quiz } = grading;
  const competencies = quiz.students[0]?.levels ?? [];
  return (
    <div className={css['page']}>
      {only && <Only words={only.words} onShowAll={props.onShowAll} />}
      <table className={css['table']}>
        <caption className={css['caption']}>Levels by competency</caption>
        <thead>
          <tr>
            <th scope="col">{LABELS.student}</th>
            {competencies.map(({ id, name }) => (
              <th key={id} scope="col">
                {name}
              </th>
            ))}
            <th scope="col">{LABELS.total}</th>
          </tr>
        </thead>
        <tbody>
          {(only?.students ?? quiz.students).map(student => (
            <Rows key={student.id} grading={grading} student={student} columns={competencies.length} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface Of {
  readonly grading: Grading;
  readonly student: QuizStudent;
}

/** A student's row, and with two or more tries one for each, under it. */
function Rows({ grading, student, columns }: Of & { readonly columns: number }) {
  const name = (
    <th scope="row">
      <Name grading={grading} id={student.id}>
        {student.name}
      </Name>
    </th>
  );
  const why = whyNone(student);
  if (why) {
    return (
      <tr>
        {name}
        <td colSpan={columns + 1}>{why}</td>
      </tr>
    );
  }
  return (
    <>
      <tr>
        {name}
        {student.levels.map(level => (
          <td key={level.id}>
            <Cell grading={grading} student={student} level={level} />
          </td>
        ))}
        <td className={css['figure']}>{student.total}</td>
      </tr>
      {student.tries.length > 1 &&
        student.tries.map(each => (
          <tr key={each.number} className={css['try']}>
            <th scope="row">
              Try {each.number}{' '}
              {each.number === student.countedTry && <span className={links['tag']}>{LABELS.counts}</span>}
            </th>
            {each.levels.map(level => (
              <td key={level.id}>
                <Cell grading={grading} student={student} level={level} isTry />
              </td>
            ))}
            <td className={css['figure']}>{each.points}</td>
          </tr>
        ))}
    </>
  );
}

/** The level, solid once saved and dashed while suggested, or what keeps it from one. */
function Cell({
  grading,
  student,
  level,
  isTry = false,
}: Of & { readonly level: QuizLevel; readonly isTry?: boolean }) {
  const { state, saved, suggested, waitsOn, evidence, id } = level;
  const open = () => grading.go({ view: 'student', student: student.id, ...(waitsOn && { question: waitsOn.id }) });
  if (state === 'tooFew' && !saved) return LABELS.tooFew;
  if (state === 'waiting')
    return (
      <button type="button" className={links['button']} onClick={open}>
        <Icon name="arrowDown" />
        {waitsOn ? `Assess Question ${waitsOn.number}` : LABELS.toAssess}
      </button>
    );
  const step = isTry
    ? undefined
    : grading.steps.find(each => each.studentId === student.id && each.competencyId === id);
  const shown = saved ?? (step ? stepRead(step.at) : suggested);
  if (!shown) return null;
  return (
    <span className={css['cell']}>
      <button
        type="button"
        className={css['level']}
        data-level={shown.level}
        data-suggested={!saved || undefined}
        title={saved ? undefined : SHARED.suggested}
        onClick={open}
      >
        {shown.words}
      </button>
      {evidence}
    </span>
  );
}
