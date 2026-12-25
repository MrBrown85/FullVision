import type { ReactNode } from 'react';
import { useState } from 'react';
import { todayFor } from '../../../data-api/termDates.ts';
import { Card } from '../../../ui/Card.tsx';
import { Field } from '../../../ui/Field.tsx';
import { Picker } from '../../../ui/Picker.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import { METHODS, methodAbout, methodName, styleAbout, STYLES } from '../model/grading.ts';
import { LABELS } from '../model/labels.ts';
import type { NewClassDraft } from '../model/newClass.ts';
import { competenciesSaid, gradeOf, hasBands, nameOf, pickPart, styleOf, typeName } from '../model/newClass.ts';
import { PARTS, termsSummary } from '../model/termsTab.ts';
import { BlockPicker } from './BlockPicker.tsx';
import css from './NewClass.module.css';
import parts from './Parts.module.css';
import { PickCompetencies } from './PickCompetencies.tsx';
import { NewTerms } from './TermsTab.tsx';

interface Props {
  readonly draft: NewClassDraft;
  readonly onChange: (draft: NewClassDraft) => void;
}

/** Step two: the class's name and how it runs, and what is already set, each to change in place. */
export function NameClass({ draft, onChange }: Props) {
  const [today] = useState(() => todayFor(null));
  const isOwn = !draft.courses.length;
  const name = nameOf(draft);
  return (
    <>
      <Card title={LABELS.nameYourClass}>
        <Field
          label={LABELS.className}
          placeholder={LABELS.nameExample}
          text={name}
          isFirst
          hint={name.trim() ? undefined : LABELS.enterName}
          onType={text => onChange(typeName(draft, text))}
        />
        <span className={parts['label']}>{LABELS.block}</span>
        <BlockPicker label={LABELS.block} block={draft.block} onChange={block => onChange({ ...draft, block })} />
        <span className={parts['label']}>{LABELS.thisClassRuns}</span>
        <div>
          <Segments
            label={LABELS.thisClassRuns}
            kind="toggles"
            segments={PARTS}
            chosen={draft.part}
            onChoose={part => onChange(pickPart(draft, part, today))}
          />
        </div>
        {isOwn && (
          <Field
            label={LABELS.gradeLevel}
            placeholder={LABELS.gradeExample}
            text={draft.typedGrade || gradeOf(draft)}
            isOptional
            onType={typedGrade => onChange({ ...draft, typedGrade, ...(!typedGrade && { grade: '' }) })}
          />
        )}
      </Card>
      <ShowsAs draft={draft} onChange={onChange} />
      <AlreadySet draft={draft} onChange={onChange} today={today} />
    </>
  );
}

const ShowsAs = ({ draft, onChange }: Props) => (
  <Card title={LABELS.showsAs}>
    <div>
      <Segments
        label={LABELS.showsAs}
        kind="toggles"
        segments={STYLES}
        chosen={styleOf(draft)}
        onChoose={style => onChange({ ...draft, style })}
      />
    </div>
    <p className={parts['hint']}>{styleAbout(styleOf(draft))}</p>
  </Card>
);

type Row = 'competencies' | 'calculation' | 'terms' | 'bands';

/** What Create Class sets by itself. Change opens one; Done closes it. */
function AlreadySet({ draft, onChange, today }: Props & { readonly today: string }) {
  const [open, setOpen] = useState<Row | null>(null);
  const row = (id: Row, name: string, value: string, inside: ReactNode) => (
    <SetRow name={name} value={value} isOpen={open === id} onOpen={isOpen => setOpen(isOpen ? id : null)}>
      {inside}
    </SetRow>
  );
  const { method, newer, terms } = draft;
  const calculation = `${methodName(method)}${method === 'decayingAvg' ? ` · ${newer}%` : ''}`;
  return (
    <Card title={LABELS.alreadySet}>
      <div>
        {row(
          'competencies',
          LABELS.competencies,
          competenciesSaid(draft),
          draft.courses.length > 0 && <PickCompetencies draft={draft} onChange={onChange} />,
        )}
        {row('calculation', LABELS.calculation, calculation, <Calculation draft={draft} onChange={onChange} />)}
        {row(
          'terms',
          LABELS.reportingTerms,
          termsSummary(terms),
          <NewTerms draft={terms} today={today} change={to => onChange({ ...draft, terms: to })} />,
        )}
        {hasBands(draft) && row('bands', LABELS.countsAs, LABELS.bcBands, <p>{LABELS.aboutBands}</p>)}
      </div>
    </Card>
  );
}

const SetRow = (props: {
  readonly name: string;
  readonly value: string;
  readonly isOpen: boolean;
  readonly onOpen: (isOpen: boolean) => void;
  /** False when there is nothing to change. */
  readonly children: ReactNode;
}) => (
  <div className={css['set']}>
    <div className={parts['row']}>
      <span className={parts['label']}>{props.name}</span>
      <span className={css['value']}>{props.value}</span>
      {props.children && (
        <button
          type="button"
          className={parts['link']}
          aria-expanded={props.isOpen}
          aria-label={`${props.isOpen ? LABELS.done : LABELS.change}: ${props.name}`}
          onClick={() => props.onOpen(!props.isOpen)}
        >
          {props.isOpen ? LABELS.done : LABELS.change}
        </button>
      )}
    </div>
    {props.isOpen && <div className={css['open']}>{props.children}</div>}
  </div>
);

const Calculation = ({ draft, onChange }: Props) => (
  <div className={parts['stack']}>
    <Picker
      label={LABELS.calculationMethod}
      isSmall
      choices={METHODS}
      chosen={draft.method}
      onChoose={method => onChange({ ...draft, method })}
    />
    <p className={parts['hint']}>{methodAbout(draft.method)}</p>
    {draft.method === 'decayingAvg' && (
      <label className={parts['row']}>
        {LABELS.newerCounts}
        <input
          type="range"
          min={10}
          max={95}
          value={draft.newer}
          onChange={event => onChange({ ...draft, newer: Number(event.target.value) })}
        />
        {draft.newer}%<span className={parts['hint']}>{LABELS.higherValues}</span>
      </label>
    )}
  </div>
);
