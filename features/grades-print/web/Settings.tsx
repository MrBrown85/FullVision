import type { PrintedClass } from '../../../data-api/printGrades.ts';
import { Choose, OnOff, Part, Toggle } from '../../../ui/PrintBox.tsx';
import type { PrintChoices, ShownWork } from '../model/choices.ts';
import { PAPERS, SCORES, SHEETS, SIZES, SORTS, STUDENTS } from '../model/choices.ts';
import { takes, termChoices, workChoices, workToPick } from '../model/choices.ts';
import { LABELS } from '../model/labels.ts';
import { LegalPaper } from './LegalPaper.tsx';
import css from './Settings.module.css';

interface Props {
  readonly given: PrintedClass;
  readonly choices: PrintChoices;
  readonly choose: (change: Partial<PrintChoices>) => void;
}

/** What to print, in four parts. A choice the sheet doesn't take is dimmed, and keeps its place. */
export function Settings(props: Props & { readonly shown: ShownWork; readonly isPrinted: boolean }) {
  const { given, choices, choose } = props;
  const { sheet, term, work, students, sortBy, paper, size, scoresAs } = choices;
  const taken = takes(choices);
  const terms = termChoices(given.terms);
  const works = workChoices(props.shown);
  const onOff = (name: string, id: 'finalGrade' | 'average' | 'late', isTaken = taken.scores) => (
    <OnOff name={name} isOn={choices[id]} isOff={!isTaken} onChange={isOn => choose({ [id]: isOn })} />
  );
  return (
    <>
      <Part name={LABELS.whatToPrint}>
        <Toggle name={LABELS.sheet} of={SHEETS} chosen={sheet} onChoose={id => choose({ sheet: id })} />
        <Choose name={LABELS.term} of={terms} chosen={term} isOff={!taken.work} onChoose={id => choose({ term: id })} />
        {term === 'custom' && taken.work && <Dates {...props} />}
        <Choose
          name={LABELS.assessments}
          of={works}
          chosen={work}
          isOff={!taken.work}
          onChoose={id => choose({ work: id })}
        />
        {work === 'pick' && taken.work && <Picks {...props} />}
        <Choose
          name={LABELS.scores}
          of={SCORES}
          chosen={scoresAs}
          isOff={!taken.scores}
          onChoose={id => choose({ scoresAs: id })}
        />
      </Part>
      <Part name={LABELS.students}>
        <Choose name={LABELS.showAs} of={STUDENTS} chosen={students} onChoose={id => choose({ students: id })} />
        <Choose name={LABELS.sortBy} of={SORTS} chosen={sortBy} onChoose={id => choose({ sortBy: id })} />
      </Part>
      <Part name={LABELS.page}>
        <Toggle name={LABELS.paper} of={PAPERS} chosen={paper} onChoose={id => choose({ paper: id })} />
        {paper === 'legal' && <LegalPaper isPrinted={props.isPrinted} />}
        <Toggle name={LABELS.textSize} of={SIZES} chosen={size} onChoose={id => choose({ size: id })} />
      </Part>
      <Part name={LABELS.include}>
        {onOff(LABELS.finalGrade, 'finalGrade', taken.finalGrade)}
        {onOff(LABELS.classAverageRow, 'average')}
        {onOff(LABELS.lateMarks, 'late')}
      </Part>
    </>
  );
}

function Dates({ given, choices, choose }: Props) {
  const day = (name: string, end: 'from' | 'to') => (
    <label className={css['day']}>
      {name}
      <input
        type="date"
        className={css['date']}
        value={choices[end]}
        onChange={({ target }) => choose({ [end]: target.value })}
      />
    </label>
  );
  return (
    <>
      {day(LABELS.from, 'from')}
      {day(LABELS.to, 'to')}
      {given.work.some(({ assigned }) => !assigned) && (
        <OnOff name={LABELS.undated} isOn={choices.undated} onChange={undated => choose({ undated })} />
      )}
    </>
  );
}

function Picks({ given, choices, choose }: Props) {
  const { picked } = choices;
  return (
    <div className={css['picks']} role="group" aria-label={LABELS.pickAssessments}>
      {workToPick(given, choices).map(({ id, title, assignedShort }) => (
        <label key={id}>
          <input
            type="checkbox"
            checked={picked.includes(id)}
            onChange={({ target }) =>
              choose({ picked: target.checked ? [...picked, id] : picked.filter(other => other !== id) })
            }
          />
          {title} <small>{assignedShort}</small>
        </label>
      ))}
    </div>
  );
}
