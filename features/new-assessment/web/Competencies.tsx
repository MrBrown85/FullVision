import { useRef, useState } from 'react';
import type { CompetencyId } from '../../../data-api/ids.ts';
import type { Choosable } from '../../../data-api/newAssessment.ts';
import { readChoosable, readRubrics } from '../../../data-api/newAssessment.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Icon } from '../../../ui/Icon.tsx';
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
  const choose = useRef<HTMLButtonElement>(null);
  const isNone = useDoor(() => countsTowardNone(classId, draft));
  const remove = (id: CompetencyId) => {
    change({ competencyIds: draft.competencyIds.filter(chosen => chosen !== id) });
    choose.current?.focus();
  };
  const open = () => {
    choose.current?.focus(); // Safari's click doesn't, and the window gives the keyboard back to what had it
    setIsChoosing(true);
  };
  if (!all.length) return null;
  return (
    <div className={css['card']} data-part="competencies">
      <h2 className={css['name']}>{LABELS.competencies}</h2>
      <div className={own['chosen']}>
        {all
          .filter(({ id }) => draft.competencyIds.includes(id))
          .map(competency => (
            <Chip key={competency.id} competency={competency} onRemove={isFixed ? null : remove} />
          ))}
        {!isFixed && (
          <button ref={choose} type="button" className={own['choose']} onClick={open}>
            {LABELS.chooseCompetencies}
          </button>
        )}
      </div>
      <Note
        problem={form.problemAt('competencies')}
        hint={isFixed ? LABELS.fromRubric : isNone && LABELS.countsTowardNone}
      />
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

function Chip(props: { readonly competency: Choosable; readonly onRemove: ((id: CompetencyId) => void) | null }) {
  const { competency, onRemove } = props;
  return (
    <span className={own['chip']}>
      <b>{competency.code}</b> {competency.name}
      {onRemove && (
        <button type="button" aria-label={`Remove ${competency.code}`} onClick={() => onRemove(competency.id)}>
          <Icon name="close" />
        </button>
      )}
    </span>
  );
}
