import type { CheckedStudent, LetterChange } from '../../../data-api/checkStudent.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import { Card } from '../../../ui/Card.tsx';
import { Picker } from '../../../ui/Picker.tsx';
import { firstOf, overallSaid, scoresSaid } from '../model/checkWords.ts';
import type { GradingTab } from '../model/grading.ts';
import { methodName } from '../model/grading.ts';
import { LABELS } from '../model/labels.ts';
import css from './Grading.module.css';
import parts from './Parts.module.css';

interface Props {
  readonly tab: GradingTab;
  readonly students: readonly Student[];
  readonly chosen: StudentId;
  readonly onChoose: (id: StudentId) => void;
  readonly checked: CheckedStudent;
  /** What the overall was, when the draft changes it. '' when it doesn't. */
  readonly was: string;
  readonly changes: readonly LetterChange[];
}

/** One real student's grade with the settings as they stand. */
export function CheckCard({ tab, students, chosen, onChoose, checked, was, changes }: Props) {
  const limit = tab.method === 'mostRecent' ? null : tab.recent;
  return (
    <Card title={LABELS.checkStudent}>
      <div className={css['check']}>
        <p className={parts['hint']}>{LABELS.aboutCheck}</p>
        <Picker
          label={LABELS.student}
          choices={students.map(({ id, firstName, lastName }) => ({ id, name: `${firstName} ${lastName}`.trim() }))}
          chosen={chosen}
          onChoose={onChoose}
        />
        <div className={css['overall']}>
          <span className={parts['label']}>{LABELS.overallGrade}</span>
          <strong>{overallSaid(checked)}</strong>
          {was && <span className={parts['hint']}>{was}</span>}
        </div>
        {changes.length > 0 && <Letters changes={changes} of={students.length} />}
        <div className={css['group']}>
          <Head name={LABELS.competencies} more={methodName(tab.method)} />
          {tab.style === 'letter' && <p className={parts['hint']}>{LABELS.notInPercent}</p>}
          {!checked.competencies.length && <p className={parts['hint']}>{LABELS.noCompetencies}</p>}
          <div className={css['scores']}>
            {checked.competencies.flatMap(({ key, code, scores, level }) => [
              <span key={key}>{code}</span>,
              <span key={`${key}-scores`}>{scoresSaid(scores, limit)}</span>,
              <strong key={`${key}-level`}>{level}</strong>,
            ])}
          </div>
        </div>
        {tab.style === 'proficiency' ? (
          <p className={parts['hint']}>{LABELS.noPercent}</p>
        ) : (
          <Course checked={checked} />
        )}
      </div>
    </Card>
  );
}

function Letters({ changes, of }: Pick<Props, 'changes'> & { readonly of: number }) {
  const { shown, more } = firstOf(changes);
  return (
    <div className={css['group']}>
      <Head name={LABELS.lettersChange} more={`${changes.length} of ${of}`} />
      {shown.map(({ id, name, from, to }) => (
        <div key={id} className={css['total']}>
          <span>{name}</span>
          <strong>
            {from} → {to}
          </strong>
        </div>
      ))}
      {more && <span className={parts['hint']}>{more}</span>}
    </div>
  );
}

const Head = ({ name, more }: { readonly name: string; readonly more: string }) => (
  <span className={parts['label']}>
    {name} <span className={parts['hint']}>· {more}</span>
  </span>
);

function Course({ checked: { categories, course } }: Pick<Props, 'checked'>) {
  return (
    <div className={css['group']}>
      <Head name={LABELS.courseMark} more={categories.length ? LABELS.weightedCategories : LABELS.pointsOfPossible} />
      {categories.length > 0 && (
        <div className={css['earned']}>
          <span className={parts['hint']}>{LABELS.category}</span>
          <span className={parts['hint']}>{LABELS.earned}</span>
          <span className={parts['hint']}>{LABELS.weight}</span>
          {categories.flatMap(({ key, name, earned, weight }) => [
            <span key={key}>{name}</span>,
            <span key={`${key}-earned`}>{earned || '—'}</span>,
            <span key={`${key}-weight`}>{weight}%</span>,
          ])}
        </div>
      )}
      <div className={css['total']}>
        <strong>{LABELS.courseMark}</strong>
        <strong>{course || '—'}</strong>
      </div>
    </div>
  );
}
