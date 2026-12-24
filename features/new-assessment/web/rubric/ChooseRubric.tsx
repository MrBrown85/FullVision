import { useEffect, useRef, useState } from 'react';
import type { RubricId } from '../../../../data-api/ids.ts';
import { readRubrics } from '../../../../data-api/newAssessment.ts';
import { useDoor } from '../../../../data-api/useDoor.ts';
import { readWholeRubric } from '../../../../data-api/wholeRubric.ts';
import button from '../../../../ui/Button.module.css';
import { countOf, LABELS } from '../../model/labels.ts';
import { codesOf, pickGroups, usedWords } from '../../model/rubricPick.ts';
import type { Form } from '../useNewAssessment.tsx';
import css from './ChooseRubric.module.css';
import { PickButtons } from './PickButtons.tsx';
import { PickPane } from './PickPane.tsx';
import { RubricCard } from './RubricCard.tsx';

function useChoice({ classId, draft }: Form) {
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<RubricId | null>(draft.rubricId);
  const rubrics = useDoor(() => readRubrics(classId));
  const groups = pickGroups(classId, search, draft.competencyIds);
  const rows = groups.flatMap(group => group.rows);
  const chosen = rows.find(({ id }) => id === picked)?.id ?? rows[0]?.id ?? null;
  const shown = useDoor(() => chosen && readWholeRubric(classId, chosen));
  const codes = codesOf(classId, rubrics.find(({ id }) => id === chosen)?.competencyIds ?? null);
  const meta = shown ? [countOf(shown.rows.length, 'criterion', 'criteria'), codes].filter(Boolean).join(' · ') : '';
  return { search, setSearch, groups, chosen, shown, meta, hasAny: rubrics.length > 0, choose: setPicked };
}

/** One of the class's rubrics, with a search. */
export function ChooseRubric(props: {
  readonly form: Form;
  readonly onUse: (id: RubricId | null) => void;
  readonly onClose: () => void;
}) {
  const { form, onUse, onClose } = props;
  const { classId, draft } = form;
  const { search, setSearch, groups, chosen, shown, meta, hasAny, choose } = useChoice(form);
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => box.current?.focus({ preventScroll: true }), []);
  const use = () => chosen && onUse(chosen);
  return (
    <RubricCard
      label={LABELS.chooseRubric}
      name={shown?.name ?? LABELS.chooseRubric}
      meta={meta}
      buttons={
        <PickButtons use={LABELS.useRubric} canUse={chosen !== null} onUse={use} onClose={onClose}>
          {draft.rubricId && (
            <button type="button" className={button['outline']} onClick={() => onUse(null)}>
              {LABELS.useNone}
            </button>
          )}
        </PickButtons>
      }
      foot={`${chosen ? usedWords(classId, chosen) : ''} ${LABELS.pickKeys}`}
    >
      <PickPane
        {...{ classId, groups, chosen, shown, onClose }}
        none={hasAny ? LABELS.noMatchRubric : LABELS.noRubrics}
        onChoose={choose}
        onUse={use}
      >
        {said => (
          <input
            {...said}
            ref={box}
            type="text"
            autoComplete="off"
            className={css['find']}
            aria-label={LABELS.findRubric}
            placeholder={LABELS.findRubric}
            value={search}
            onChange={event => setSearch(event.target.value)}
          />
        )}
      </PickPane>
    </RubricCard>
  );
}
