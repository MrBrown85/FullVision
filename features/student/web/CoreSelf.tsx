import { useState } from 'react';
import { setSelfAssessment } from '../../../data-api/selfAssessments.ts';
import { useCalm } from '../../../data-api/useCalm.ts';
import { useUnsaved } from '../../../data-api/useDoor.ts';
import { Field } from '../../../ui/Field.tsx';
import { LABELS as SHARED } from '../../../ui/labels.ts';
import { Segments } from '../../../ui/Segments.tsx';
import type { CoreSelfRow, CoreSelfShown } from '../model/coreSelf.ts';
import { readCoreSelf } from '../model/coreSelf.ts';
import { STEPS, stepName } from '../model/goals.ts';
import { LABELS } from '../model/labels.ts';
import { Bubble, Whose } from './Bubble.tsx';
import css from './CoreSelf.module.css';
import type { ProfileView } from './useProfileView.ts';
import { useWays } from './ways.ts';

/** The student's step on each Core Competency, term by term. Theirs, and never a grade. */
export function CoreSelf({ view, hasAnswers }: { readonly view: ProfileView; readonly hasAnswers: boolean }) {
  const { classId, studentId, shortName } = useWays();
  const [editing, setEditing] = useState<string | null>(null);
  const term = view.term === null ? '' : String(view.term);
  const core = useCalm(() => readCoreSelf(classId, studentId, term, hasAnswers ? 'here' : ''));
  return (
    <section className={css['core']}>
      <header className={css['head']}>
        <div>
          <h3>{LABELS.coreCompetencies}</h3>
          <p>
            {shortName}’s self-assessment, as BC reporting asks each term. {core.status}
          </p>
        </div>
        {core.terms.length > 0 && (
          <Segments
            label={LABELS.term}
            kind="toggles"
            segments={core.terms.map(({ number, name }) => ({ id: String(number), name }))}
            chosen={String(core.term)}
            onChoose={number => {
              setEditing(null);
              view.setTerm(Number(number));
            }}
          />
        )}
      </header>
      <div className={css['scroll']}>
        <table>
          <thead>
            <tr>
              <th scope="col">{LABELS.coreCompetency}</th>
              {STEPS.map(step => (
                <th key={step} scope="col">
                  {step}
                </th>
              ))}
              <th scope="col">{LABELS.workToPointTo}</th>
            </tr>
          </thead>
          {core.rows.map(row => (
            <Row key={row.id} row={row} core={core} isOpen={editing === row.id} onEdit={setEditing} />
          ))}
        </table>
      </div>
    </section>
  );
}

function Row(props: {
  readonly row: CoreSelfRow;
  readonly core: CoreSelfShown;
  readonly isOpen: boolean;
  readonly onEdit: (id: string | null) => void;
}) {
  const { row, isOpen, onEdit } = props;
  const { answers } = row;
  const across = STEPS.length + 2;
  return (
    <tbody>
      <tr>
        <th scope="row">
          {row.name}
          <small>{row.group}</small>
        </th>
        {STEPS.map((step, at) => (
          <td key={step}>
            <Chosen answers={answers} step={at + 1} />
          </td>
        ))}
        <td>
          {row.tagged} {!isOpen && <EditButton row={row} onPress={() => onEdit(row.id)} />}
        </td>
      </tr>
      {answers.some(({ words, goal, by }) => words || goal || by === 'student') && (
        <tr>
          <td colSpan={across}>
            <Words answers={answers} />
          </td>
        </tr>
      )}
      {isOpen && (
        <tr>
          <td colSpan={across}>
            <Edit row={row} term={props.core.term} onClose={() => onEdit(null)} />
          </td>
        </tr>
      )}
    </tbody>
  );
}

function EditButton({ row, onPress }: { readonly row: CoreSelfRow; readonly onPress: () => void }) {
  const words = row.answers.length ? LABELS.edit : LABELS.newSelfAssessment;
  return (
    <button type="button" className={css['chip']} aria-label={`${words}: ${row.name}`} onClick={onPress}>
      {words}
    </button>
  );
}

/** The student's step, under their name. Where the teacher entered another beside what they sent, that one says Set by you. */
function Chosen({ answers, step }: { readonly answers: CoreSelfRow['answers']; readonly step: number }) {
  const { shortName } = useWays();
  const those = answers.filter(answer => answer.step === step);
  if (!those.length) return <span className={css['dot']} aria-hidden />;
  const isYours = (by: CoreSelfRow['answers'][number]['by']) => by === 'teacher' && answers.length > 1;
  return those.map(({ by }) => (
    <span
      key={by}
      className={css['chosen']}
      data-yours={isYours(by) || undefined}
      role="img"
      aria-label={isYours(by) ? `${stepName(step)}, ${LABELS.setByYou}` : `${shortName} chose ${stepName(step)}`}
    >
      {isYours(by) ? LABELS.setByYou : shortName}
    </span>
  ));
}

function Words({ answers }: { readonly answers: CoreSelfRow['answers'] }) {
  const { shortName } = useWays();
  return answers.map(({ by, words, goal, day }) => (
    <div key={by} className={css['words']}>
      {by === 'student' ? <Whose>{`From ${shortName}`}</Whose> : <Whose isYou>{LABELS.setByYou}</Whose>}{' '}
      <small>{day}</small>
      {words && (
        <div>
          <Bubble>{words}</Bubble>
        </div>
      )}
      {goal && (
        <p>
          <b>{LABELS.goal}:</b> {goal}
        </p>
      )}
    </div>
  ));
}

function Edit(props: { readonly row: CoreSelfRow; readonly term: number | null; readonly onClose: () => void }) {
  const { row, term, onClose } = props;
  const { classId, studentId, shortName } = useWays();
  // As it was when the box opened: a newer one may have come since.
  const [was] = useState(row.start);
  const [said, setSaid] = useState(was);
  const { step, words, goal } = said;
  const change = (more: Partial<typeof said>) => setSaid({ ...said, ...more });
  const isChanged = step !== was.step || words !== was.words || goal !== was.goal;
  useUnsaved(`self-assessment ${row.id}`, isChanged);
  const save = (entered: typeof said | null) => {
    setSelfAssessment(classId, studentId, { term, core: row.id }, entered);
    onClose();
  };
  return (
    <div className={css['edit']}>
      <StepPick label={`${shortName}’s step on ${row.name}`} step={step} onPick={next => change({ step: next })} />
      <Field
        label={`In ${shortName}’s words`}
        lines={3}
        isFirst
        isOptional
        placeholder={`What ${shortName} says about this`}
        text={words}
        onType={text => change({ words: text })}
      />
      <Field
        label={`${shortName}’s goal`}
        isOptional
        placeholder={`What ${shortName} will work on`}
        text={goal}
        onType={text => change({ goal: text })}
      />
      <footer>
        {/* With nothing changed there is nothing of the teacher's to save. */}
        <button type="button" className={css['save']} onClick={() => (isChanged ? save(said) : onClose())}>
          {LABELS.save}
        </button>
        <button type="button" className={css['cancel']} onClick={onClose}>
          {SHARED.cancel}
        </button>
        {row.canClear && (
          <button type="button" className={css['cancel']} onClick={() => save(null)}>
            {LABELS.clear}
          </button>
        )}
      </footer>
    </div>
  );
}

const StepPick = (props: {
  readonly label: string;
  readonly step: number;
  readonly onPick: (step: number) => void;
}) => (
  <fieldset>
    <legend>{props.label}</legend>
    {STEPS.map((name, at) => (
      <button key={name} type="button" aria-pressed={props.step === at + 1} onClick={() => props.onPick(at + 1)}>
        {name}
      </button>
    ))}
  </fieldset>
);
