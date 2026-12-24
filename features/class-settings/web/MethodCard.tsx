import { useState } from 'react';
import type { SetupChange } from '../../../data-api/gradingSetup.ts';
import { Card } from '../../../ui/Card.tsx';
import { Picker } from '../../../ui/Picker.tsx';
import { Switch } from '../../../ui/Switch.tsx';
import type { GradingTab } from '../model/grading.ts';
import { methodRule } from '../model/grading.ts';
import { LABELS } from '../model/labels.ts';
import css from './Grading.module.css';
import parts from './Parts.module.css';

interface Props {
  readonly tab: GradingTab;
  readonly onChange: (change: SetupChange) => void;
}

/** How each competency's proficiency comes from a student's scores. */
export function MethodCard({ tab, onChange }: Props) {
  // The words follow the slider; letting it go saves.
  const [sliding, setSliding] = useState<number | null>(null);
  const newer = sliding ?? tab.newer;
  const settle = () => {
    if (sliding !== null && sliding !== tab.newer) onChange({ newer: sliding });
    setSliding(null);
  };
  return (
    <Card title={LABELS.competencyProficiency}>
      <p className={parts['hint']}>{LABELS.aboutCompetencyProficiency}</p>
      {tab.methodNote && <p className={parts['hint']}>{tab.methodNote}</p>}
      <Methods tab={tab} onChange={onChange} />
      {tab.method === 'decayingAvg' && (
        <label className={css['slider']}>
          <span className={parts['label']}>{LABELS.newerCounts}</span>
          <input
            type="range"
            min={10}
            max={95}
            value={newer}
            disabled={!tab.canChange}
            onChange={event => setSliding(Number(event.target.value))}
            onPointerUp={settle}
            onKeyUp={settle}
            onBlur={settle}
          />
          {newer}%
        </label>
      )}
      <div className={css['rule']}>
        <strong>{tab.ruleTitle}</strong>
        <p>{methodRule(tab.method, newer)}</p>
        {tab.limitNote && <p>{tab.limitNote}</p>}
        <p className={parts['hint']}>{LABELS.everyMethod}</p>
      </div>
      <RecentLimit tab={tab} onChange={onChange} />
      {tab.courses.length > 1 && <CoursesEqual tab={tab} onChange={onChange} />}
    </Card>
  );
}

const Methods = ({ tab, onChange }: Props) => (
  <fieldset className={css['methods']} disabled={!tab.canChange} aria-label={LABELS.calculationMethod}>
    <div className={parts['between']}>
      <span className={parts['label']}>{LABELS.calculationMethod}</span>
      <span className={parts['hint']}>{tab.examples}</span>
    </div>
    {tab.methods.map(({ id, name, about, makes }) => (
      <label key={id} className={css['method']}>
        <input
          type="radio"
          name="class-settings-method"
          checked={tab.method === id}
          onChange={() => onChange({ method: id })}
        />
        <span className={css['words']}>
          <span className={css['name']}>{name}</span>
          <span>{about}</span>
        </span>
        <span className={css['makes']}>{makes}</span>
      </label>
    ))}
  </fieldset>
);

const RecentLimit = ({ tab, onChange }: Props) => (
  <div className={css['choice']} data-off={tab.method === 'mostRecent' || undefined}>
    <span>
      <span className={parts['label']}>{LABELS.recentLimit}</span>
      <span className={parts['hint']}>{tab.limitHint}</span>
    </span>
    <Picker
      label={LABELS.recentLimit}
      isSmall
      isOff={tab.method === 'mostRecent' || !tab.canChange}
      choices={tab.limits}
      chosen={String(tab.recent ?? 'all')}
      onChoose={id => onChange({ recent: id === 'all' ? null : Number(id) })}
    />
  </div>
);

const CoursesEqual = ({ tab, onChange }: Props) => (
  <div className={css['choice']}>
    <span>
      <span className={parts['label']}>{LABELS.coursesEqual}</span>
      <span className={parts['hint']}>{tab.coursesHint}</span>
    </span>
    <Switch
      label={LABELS.coursesEqual}
      isOn={tab.areCoursesEqual}
      isOff={!tab.canChange}
      onChange={areCoursesEqual => onChange({ areCoursesEqual })}
    />
  </div>
);
