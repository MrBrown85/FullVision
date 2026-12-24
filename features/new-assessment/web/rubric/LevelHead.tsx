import type { RubricLevel } from '../../../../data-api/rubricLevels.ts';
import {
  LEAST_LEVELS,
  MOST_LEVELS,
  stepOf,
  stepsFor,
  withLevel,
  withLevelNamed,
  withoutLevel,
  withStep,
} from '../../../../data-api/rubricLevels.ts';
import { Icon } from '../../../../ui/Icon.tsx';
import { Picker } from '../../../../ui/Picker.tsx';
import { LABELS } from '../../model/labels.ts';
import css from './Editor.module.css';
import { useEditing } from './editing.ts';
import grid from './Grid.module.css';
import { Over } from './Over.tsx';

const LONGEST_NAME = 40;

/** A level's name, typed in place, with a menu for what it counts as and for adding or taking levels away. */
export function LevelHead({ level }: { readonly level: RubricLevel }) {
  const { k, name, tone, countsAs } = level;
  const { rubric, change, open, setOpen } = useEditing();
  const isOpen = open?.what === 'level' && open.k === k;
  return (
    <th scope="col" className={grid['level']} data-tone={tone}>
      <span className={css['levelTop']}>
        <input
          type="text"
          data-level-name
          className={css['levelName']}
          aria-label={LABELS.levelName}
          maxLength={LONGEST_NAME}
          // An emptied name reads "Level 5" once it is left.
          value={rubric.levels?.find(own => own.k === k)?.name ?? name}
          placeholder={name}
          onChange={event => change(now => withLevelNamed(now, k, event.target.value))}
        />
        <span>{k}</span>
        <button
          type="button"
          aria-expanded={isOpen}
          aria-label={`${name} Options`}
          onClick={() => setOpen(isOpen ? null : { what: 'level', k })}
        >
          <Icon name="chevron" />
        </button>
      </span>
      {countsAs && <span className={css['counts']}>Counts as {countsAs}</span>}
      {isOpen && <LevelMenu level={level} />}
    </th>
  );
}

function LevelMenu({ level: { k, name } }: { readonly level: RubricLevel }) {
  const { classId, rubric, change, setOpen } = useEditing();
  const count = rubric.levels?.length ?? 4;
  const act = (words: string, go: Parameters<typeof change>[0]) => (
    <button
      type="button"
      onClick={() => {
        change(go);
        setOpen(null);
      }}
    >
      {words}
    </button>
  );
  return (
    <Over label={`${name} Settings`}>
      {rubric.levels ? (
        <label>
          {LABELS.countsAs}
          <Picker
            label={LABELS.countsAs}
            isSmall
            choices={stepsFor(rubric, k)}
            chosen={stepOf(rubric, k)}
            onChoose={step => change(now => withStep(now, k, step))}
          />
        </label>
      ) : (
        <p>Counts as {name}. Add or rename a level to choose.</p>
      )}
      {count < MOST_LEVELS && act(LABELS.insertBefore, now => withLevel(classId, now, { k, isAfter: false }))}
      {count < MOST_LEVELS && act(LABELS.insertAfter, now => withLevel(classId, now, { k, isAfter: true }))}
      {count > LEAST_LEVELS && act(LABELS.removeLevel, now => withoutLevel(now, k))}
    </Over>
  );
}
