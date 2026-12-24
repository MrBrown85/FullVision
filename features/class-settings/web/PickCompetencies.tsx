import type { BankCompetency } from '../../../data-api/curriculum.ts';
import { readCourse } from '../../../data-api/curriculum.ts';
import { LABELS } from '../model/labels.ts';
import type { NewClassDraft } from '../model/newClass.ts';
import { groupsOf, setSkipped } from '../model/newClass.ts';
import css from './NewClass.module.css';
import parts from './Parts.module.css';

/** Every competency of the courses, ticked. One unticked is left out of the class. */
export function PickCompetencies(props: {
  readonly draft: NewClassDraft;
  readonly onChange: (draft: NewClassDraft) => void;
}) {
  const { draft, onChange } = props;
  const set = (keys: readonly string[], isOn: boolean) => onChange(setSkipped(draft, keys, !isOn));
  const folder = (name: string, keys: readonly string[]) => (
    <div className={parts['row']}>
      <strong>{name}</strong>
      <span className={parts['hint']}>
        {keys.filter(key => !draft.skipped.includes(key)).length} of {keys.length}
      </span>
      <button type="button" className={parts['link']} onClick={() => set(keys, true)}>
        {LABELS.selectAll}
      </button>
      <button type="button" className={parts['link']} onClick={() => set(keys, false)}>
        {LABELS.clearAll}
      </button>
    </div>
  );
  return (
    <div>
      <p className={parts['hint']}>{LABELS.untickOnly}</p>
      {draft.courses.map(course => (
        <div key={course}>
          {draft.courses.length > 1 && <h3>{readCourse(course)?.name}</h3>}
          {groupsOf(course).map(({ folder: name, competencies }) => (
            <div key={competencies[0]?.key} className={css['folder']} role="group" aria-label={name || undefined}>
              {name &&
                folder(
                  name,
                  competencies.map(({ key }) => key),
                )}
              {competencies.map(each => (
                <Tick
                  key={each.key}
                  competency={each}
                  isOn={!draft.skipped.includes(each.key)}
                  onTick={isOn => set([each.key], isOn)}
                />
              ))}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

const Tick = (props: {
  readonly competency: BankCompetency;
  readonly isOn: boolean;
  readonly onTick: (isOn: boolean) => void;
}) => (
  <label className={css['competency']}>
    <input type="checkbox" checked={props.isOn} onChange={event => props.onTick(event.target.checked)} />
    <strong>{props.competency.code}</strong>
    <span>
      {props.competency.name}
      <small>{props.competency.words}</small>
    </span>
  </label>
);
