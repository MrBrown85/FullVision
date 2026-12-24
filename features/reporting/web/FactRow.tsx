import { useState } from 'react';
import { readOwedWork } from '../../../data-api/commentFacts.ts';
import { Switch } from '../../../ui/Switch.tsx';
import { say, switchHabit } from '../model/act.ts';
import { settledFact } from '../model/boxes.ts';
import type { Fact } from '../model/facts.ts';
import { LABELS } from '../model/labels.ts';
import { AttendanceFields } from './AttendanceFields.tsx';
import { Chip } from './Chip.tsx';
import { ClassLineFact } from './ClassLineFact.tsx';
import css from './FactRow.module.css';
import { HabitSlider } from './HabitSlider.tsx';
import { SentenceLine } from './SentenceLine.tsx';
import { useWriting } from './writing.ts';

/** A fact with its mark, and under it what the comment says of it. */
export function FactRow({ fact, onWrite }: { readonly fact: Fact; readonly onWrite: () => void }) {
  if (fact.classLine) return <ClassLineFact fact={fact} kind={fact.classLine} />;
  return (
    <div className={css['wrap']} data-list data-fact={fact.id}>
      {fact.name && <Row fact={fact} onWrite={onWrite} />}
      {fact.lines.map(line => (
        <SentenceLine key={line.key} line={line} />
      ))}
      {fact.id === 'missing' && <Owed />}
    </div>
  );
}

function Row({ fact, onWrite }: { readonly fact: Fact; readonly onWrite: () => void }) {
  const { sheet, desk, lit } = useWriting();
  const { habit, bar } = fact;
  const isLit = habit?.isIn.at.some(at => sheet.lines[at]?.key === lit);
  return (
    <div className={css['fact']} data-lit={isLit || undefined} data-habit={habit !== null || undefined}>
      <span className={css['name']}>
        <span className={css['title']} title={fact.tip || undefined}>
          {fact.name}
        </span>
        {fact.quote && <span>{fact.quote}</span>}
      </span>
      {fact.id === 'attendance' && <AttendanceFields />}
      {fact.chips.map(({ text, look }) => (
        <Chip key={text} look={look === 'said' ? 'own' : look}>
          {text}
        </Chip>
      ))}
      {bar !== null && (
        <span className={css['bar']} aria-hidden="true">
          <span style={{ width: `${bar * 100}%` }} />
        </span>
      )}
      {habit && <HabitSlider habit={habit.key} name={fact.name} rating={habit.rating} />}
      {fact.value && <span className={css['value']}>{fact.value}</span>}
      {habit && <HabitSwitch fact={fact} />}
      <SayButton fact={settledFact(sheet, fact)} desk={desk} onWrite={onWrite} />
    </div>
  );
}

function SayButton(props: {
  readonly fact: Fact;
  readonly desk: ReturnType<typeof useWriting>['desk'];
  readonly onWrite: () => void;
}) {
  const { fact, desk } = props;
  const { tell } = useWriting();
  const { say: asked } = fact;
  if (fact.isWanting) {
    return (
      <span className={css['wanting']}>
        <Chip>{LABELS.noSentenceYet}</Chip>
        <button
          type="button"
          className={css['button']}
          title={`Write your own sentence for ${fact.name}.`}
          onClick={props.onWrite}
        >
          {LABELS.writeOne}
        </button>
      </span>
    );
  }
  if (!asked) return null;
  return (
    <button type="button" className={css['say']} onClick={() => tell(say(desk, asked))}>
      {fact.sayName}
    </button>
  );
}

/** Whether the comment names the habit. */
function HabitSwitch({ fact }: { readonly fact: Fact }) {
  const { desk, tell } = useWriting();
  const { habit } = fact;
  if (!habit) return null;
  const { isOn, isLocked } = habit.isIn;
  return (
    <span className={css['switch']} title={LABELS.inTheComment}>
      <Switch
        label={`${LABELS.inTheComment}: ${fact.name}`}
        isOn={isOn}
        isOff={isLocked}
        onChange={to => tell(switchHabit(desk, habit.key, to))}
      />
    </span>
  );
}

/** The work labelled Missing, and the work handed in late. */
function Owed() {
  const { desk, openGrader } = useWriting();
  const [isOpen, setIsOpen] = useState(false);
  const { classId, studentId, report } = desk.place;
  const owed = readOwedWork(classId, studentId, String(report));
  if (!owed.length) return null;
  return (
    <>
      <button type="button" className={css['see']} aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}>
        {isOpen ? LABELS.hideThem : `See the ${owed.length}`}
      </button>
      {isOpen &&
        owed.map(({ id, title, isMissing }) => (
          <div key={id} className={css['piece']}>
            <span>{title || 'Untitled'}</span>
            {!isMissing && <Chip>{LABELS.late}</Chip>}
            <button
              type="button"
              className={css['button']}
              title={LABELS.openPieceTip}
              onClick={event => openGrader(id, event.currentTarget)}
            >
              {LABELS.openPiece}
            </button>
          </div>
        ))}
    </>
  );
}
