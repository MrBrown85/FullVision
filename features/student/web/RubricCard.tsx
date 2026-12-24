import type { AssessmentId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { LABELS } from '../model/labels.ts';
import type { RubricCard as Card } from '../model/rubricCard.ts';
import { readRubricCard } from '../model/rubricCard.ts';
import css from './RubricCard.module.css';
import { useWays } from './ways.ts';

/** How a piece was scored: each criterion with the student's level filled in, and the comments. */
export function RubricCard({ id }: { readonly id: AssessmentId }) {
  const { classId, studentId } = useWays();
  const card = useDoor(() => readRubricCard(classId, studentId, id));
  if (!card) return null;
  return (
    <div className={css['card']}>
      <header className={css['head']}>
        <div>
          <b>{card.title}</b>
          <p>{card.about}</p>
        </div>
        {card.mark && (
          <span className={css['mark']} data-level={card.level}>
            {card.mark}
            {card.percent && ` · ${card.percent}`}
          </span>
        )}
        {card.isDraft && <span className={css['draft']}>{LABELS.draftNotReturned}</span>}
      </header>
      {card.notGraded && <p>{card.notGraded}</p>}
      {card.rows.length > 0 && <Rubric card={card} />}
      {card.feedback && (
        <div className={css['feedback']}>
          <b>{LABELS.feedback}</b>
          <p>{card.feedback}</p>
        </div>
      )}
    </div>
  );
}

function Rubric({ card }: { readonly card: Card }) {
  const { levels, rows, rubric, isSinglePoint } = card;
  return (
    <table className={css['rubric']}>
      <thead>
        <tr>
          <th scope="col">{rubric || LABELS.criterion}</th>
          {levels.map(({ key, name }) => (
            <th key={key} scope="col">
              {name}
            </th>
          ))}
        </tr>
      </thead>
      {rows.map(row => (
        <tbody key={row.id}>
          <tr>
            <th scope="row">{row.name}</th>
            {row.cells.map(({ key, words, isOn, checks }) => (
              <td key={key} data-level={isOn ? levels.find(level => level.key === key)?.level : undefined}>
                {isOn && <b>✓</b>} {words}
                {checks.map(check => (
                  <span key={check.id} className={css['check']} data-on={check.isTicked || undefined}>
                    {check.isTicked ? '☑' : '☐'} {check.words}
                  </span>
                ))}
              </td>
            ))}
          </tr>
          <Said label={LABELS.wentBeyond} words={row.beyond} across={levels.length + 1} />
          <Said label={isSinglePoint ? LABELS.workOn : LABELS.comment} words={row.comment} across={levels.length + 1} />
        </tbody>
      ))}
    </table>
  );
}

const Said = (props: { readonly label: string; readonly words: string; readonly across: number }) =>
  props.words && (
    <tr>
      <td colSpan={props.across} className={css['said']}>
        <b>{props.label}</b> {props.words}
      </td>
    </tr>
  );
