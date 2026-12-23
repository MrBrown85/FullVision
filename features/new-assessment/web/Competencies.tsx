import { useId, useRef, useState } from 'react';
import type { CompetencyId } from '../../../data-api/ids.ts';
import { readChoosable, readRubrics } from '../../../data-api/newAssessment.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { PickedChip } from '../../../ui/PickedChip.tsx';
import { countsTowardNone, isFromRubric } from '../model/draft.ts';
import { LABELS } from '../model/labels.ts';
import { ChooseCompetencies } from './ChooseCompetencies.tsx';
import own from './Competencies.module.css';
import css from './NewAssessment.module.css';
import { Note } from './Part.tsx';
import type { Form } from './useNewAssessment.tsx';

/** The competencies it is linked to. A rubric that scores some decides them. */
export function Competencies({ form }: { readonly form: Form }) {
  const { classId, draft, change } = form;
  const all = useDoor(() => readChoosable(classId));
  const rubrics = useDoor(() => readRubrics(classId));
  const isFixed = isFromRubric(draft, rubrics);
  const [isChoosing, setIsChoosing] = useState(false);
  const note = useId();
  const choose = useRef<HTMLButtonElement>(null);
  const isNone = useDoor(() => countsTowardNone(classId, draft));
  const open = () => {
    choose.current?.focus(); // Safari's click doesn't, and the window gives the keyboard back to what had it
    setIsChoosing(true);
  };
  const remove = (id: CompetencyId) => {
    change({ competencyIds: draft.competencyIds.filter(chosen => chosen !== id) });
    choose.current?.focus();
  };
  if (!all.length) return null;
  return (
    <div className={css['card']} data-part="competencies">
      <h2 className={css['name']}>{LABELS.competencies}</h2>
      <div>
        <div className={own['chosen']}>
          <Chips form={form} onRemove={isFixed ? null : remove} />
          {!isFixed && (
            <button ref={choose} type="button" className={own['choose']} aria-describedby={note} onClick={open}>
              {LABELS.chooseCompetencies}
            </button>
          )}
        </div>
        <Note
          id={note}
          problem={form.problemAt('competencies')}
          hint={isFixed ? LABELS.fromRubric : isNone && LABELS.countsTowardNone}
        />
      </div>
      {isChoosing && (
        <ChooseCompetencies
          classId={classId}
          chosen={draft.competencyIds}
          onDone={competencyIds => {
            change({ competencyIds });
            setIsChoosing(false);
          }}
          onCancel={() => setIsChoosing(false)}
        />
      )}
    </div>
  );
}

function Chips({ form, onRemove }: { readonly form: Form; readonly onRemove: ((id: CompetencyId) => void) | null }) {
  const all = useDoor(() => readChoosable(form.classId));
  return all
    .filter(({ id }) => form.draft.competencyIds.includes(id))
    .map(({ id, code, name }) => (
      <PickedChip key={id} kind="link" name={`${code} ${name}`} {...(onRemove && { onRemove: () => onRemove(id) })} />
    ));
}
