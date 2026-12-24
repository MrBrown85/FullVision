import type { SheetRow } from '../../../data-api/rubricShown.ts';
import type { Sheet } from '../../../data-api/rubricSheets.ts';
import type { Part, SheetSize } from '../model/choices.ts';
import { LABELS } from '../model/labels.ts';
import css from './RubricSheet.module.css';

type Include = Readonly<Record<Part, boolean>>;

interface Props {
  readonly sheet: Sheet;
  readonly include: Include;
}

/** A page of paper: one sheet, or two or four to cut apart. `text` is in points. */
export function SheetPaper(props: {
  readonly sheets: readonly Sheet[];
  readonly size: SheetSize;
  readonly text: number;
  readonly include: Include;
}) {
  return (
    <section className={css['page']} data-size={props.size} style={{ fontSize: `${props.text}pt` }}>
      {props.sheets.map((sheet, at) => (
        <div key={at} className={css['sheet']} data-sheet>
          <div className={css['inside']}>
            <RubricSheet sheet={sheet} include={props.include} />
          </div>
        </div>
      ))}
    </section>
  );
}

function RubricSheet({ sheet, include }: Props) {
  const { rubric, description, feedback } = sheet;
  const isBlank = !sheet.student;
  return (
    <>
      <Head sheet={sheet} include={include} />
      {include.description && description && <p className={css['description']}>{description}</p>}
      {rubric?.isSinglePoint && <SinglePoint sheet={sheet} include={include} />}
      {rubric && !rubric.isSinglePoint && <Grid sheet={sheet} include={include} />}
      {include.feedback &&
        !isBlank &&
        (feedback ? (
          <div className={css['feedback']}>
            <span className={css['label']}>{LABELS.feedback}</span>
            {feedback}
          </div>
        ) : (
          <div className={css['lines']}>
            <span className={css['label']}>{LABELS.feedback}</span>
            <Ruled />
          </div>
        ))}
      {include.nextSteps && rubric && (
        <div className={css['lines']}>
          <span className={css['label']}>{LABELS.nextSteps}</span>
          <span className={css['ask']}>{LABELS.nextStepsAsk}</span>
          <Ruled />
        </div>
      )}
    </>
  );
}

/** More lines than a page holds: those past the end are cut off whole. */
const MOST_LINES = 36;
const Ruled = () => (
  <div>
    {Array.from({ length: MOST_LINES }, (_, at) => (
      <hr key={at} />
    ))}
  </div>
);

/** Whose, of what, and the mark. Missing and Excused stand where the mark would be, whatever is left out. */
function Head({ sheet, include }: Props) {
  const { student, about, rubric, mark, status } = sheet;
  const isComplete = mark?.text === 'Complete' || mark?.text === 'Incomplete';
  const name = rubric ? LABELS.overall : isComplete ? LABELS.mark : LABELS.score;
  return (
    <header className={css['head']}>
      <div>
        {student ? (
          <p className={css['student']}>{student}</p>
        ) : (
          <p className={css['nameLine']}>
            {LABELS.nameLine}
            <span />
          </p>
        )}
        <p className={css['about']}>{about}</p>
      </div>
      {include.overall && mark ? (
        <div className={css['mark']}>
          <span className={css['label']}>{name}</span>
          <b>{mark.text}</b>
          {mark.word && <span className={css['word']}>{mark.word}</span>}
        </div>
      ) : (
        status && status !== 'Late' && <div className={css['mark']}>{status}</div>
      )}
    </header>
  );
}

const RowName = ({ row, hasCodes }: { readonly row: SheetRow; readonly hasCodes: boolean }) => (
  <th scope="row">
    {row.name}
    {hasCodes && row.codes.length > 0 && <span className={css['codes']}>{row.codes.join(' · ')}</span>}
  </th>
);

function Grid({ sheet: { rubric, rows }, include }: Props) {
  if (!rubric) return null;
  return (
    <table className={css['table']} data-own={rubric.hasOwnLevels || undefined}>
      <thead>
        <tr>
          <th>{rubric.name}</th>
          {rubric.levels.map(({ key, name, number }) => (
            <th key={key}>
              {number && <span className={css['number']}>{number}</span>}
              {name}
            </th>
          ))}
        </tr>
      </thead>
      {rows.map(row => (
        <tbody key={row.id}>
          <tr>
            <RowName row={row} hasCodes={include.codes} />
            {row.cells.map(({ key, words, ticks }) => (
              <td key={key} data-given={key === row.key || undefined}>
                {key === row.key && <span className={css['tick']}>{row.mark}</span>}
                {words}
                {include.checks &&
                  ticks.map((tick, at) => (
                    <span key={at} className={css['check']} data-on={tick.isOn || undefined}>
                      <i>{tick.isOn && '✓'}</i>
                      {tick.words}
                    </span>
                  ))}
              </td>
            ))}
          </tr>
          {include.criterionComments && row.comment && (
            <tr>
              <td className={css['comment']} colSpan={rubric.levels.length + 1}>
                <span className={css['label']}>{LABELS.comment}</span>
                {row.comment}
              </td>
            </tr>
          )}
        </tbody>
      ))}
    </table>
  );
}

const STANDARD = 3;

/** Work On, the standard with the level named, and Went Beyond. A side nobody wrote in is left off, unless it is blank to
    write in. */
function SinglePoint({ sheet: { rubric, rows, student }, include }: Props) {
  if (!rubric) return null;
  const shows = (side: 'comment' | 'beyond') =>
    !student || (include.criterionComments && rows.some(row => row[side] !== ''));
  const [hasWorkOn, hasBeyond] = [shows('comment'), shows('beyond')];
  return (
    <table className={css['table']}>
      <thead>
        <tr>
          <th>{rubric.name}</th>
          {hasWorkOn && <th>{LABELS.workOn}</th>}
          <th data-standard>{LABELS.standard}</th>
          {hasBeyond && <th>{LABELS.wentBeyond}</th>}
        </tr>
      </thead>
      <tbody>
        {rows.map(row => (
          <tr key={row.id}>
            <RowName row={row} hasCodes={include.codes} />
            {hasWorkOn && <td>{row.comment}</td>}
            <td data-given={row.key > 0 || undefined}>
              {row.given && <span className={css['given']}>{row.given}</span>}
              {row.cells.find(({ key }) => key === STANDARD)?.words}
            </td>
            {hasBeyond && <td>{row.beyond}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
