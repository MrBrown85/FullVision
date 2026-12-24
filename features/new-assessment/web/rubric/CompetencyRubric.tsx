import { useEffect, useState } from 'react';
import type { Choosable } from '../../../../data-api/choosable.ts';
import { readChoosable } from '../../../../data-api/choosable.ts';
import { loadWording, wordsFor } from '../../../../data-api/levelWording.ts';
import { useDoor } from '../../../../data-api/useDoor.ts';
import button from '../../../../ui/Button.module.css';
import { LABELS } from '../../model/labels.ts';
import { rubricNamed } from '../../model/rubricChosen.ts';
import { competencyRubric } from '../../model/rubricEdit.ts';
import type { Form } from '../useNewAssessment.tsx';
import { EachRow } from './EachRow.tsx';
import { EditWording } from './EditWording.tsx';
import { RubricCard } from './RubricCard.tsx';
import { RubricGrid } from './RubricGrid.tsx';

/** The ticked competencies, each with its words. Read again when the bank's come, or the teacher's own change. */
function useWords({ classId, draft }: Form) {
  const all = useDoor(() => readChoosable(classId));
  const [, setTimesLoaded] = useState(0);
  const again = () => setTimesLoaded(times => times + 1);
  useEffect(() => {
    loadWording().then(again, reportError);
  }, []);
  const chosen = all.filter(({ id }) => draft.competencyIds.includes(id));
  const rowsNamed = (nameOf: (one: Choosable) => string) =>
    chosen.map(one => ({ tagId: one.storedAs, name: nameOf(one), words: wordsFor(classId, one.storedAs) }));
  const shown = competencyRubric(
    rowsNamed(({ code, name }) => `${code} · ${name}`),
    LABELS.competencyRubric,
    true,
  );
  return { chosen, rowsNamed, shown, again };
}

/** How the ticked competencies are scored while there is no rubric: the words for each level, which the handout prints
    too. It can be made a rubric of this work's own. */
export function CompetencyRubric({ form }: { readonly form: Form }) {
  const { classId, draft } = form;
  const { chosen, rowsNamed, shown, again } = useWords(form);
  const [isEditing, setIsEditing] = useState(false);
  if (!chosen.length) return null;
  const use = () => {
    const name = rubricNamed(draft.title, LABELS.competencyRubric);
    const rubric = competencyRubric(
      rowsNamed(one => one.name || one.code),
      name,
      false,
    );
    form.useCompetencyRubric(rubric);
  };
  return (
    <>
      <RubricCard
        label={LABELS.competencyRubric}
        name={LABELS.competencyRubric}
        meta={LABELS.howScored}
        buttons={
          <>
            <button type="button" className={button['outline']} onClick={() => setIsEditing(true)}>
              {LABELS.editWording}
            </button>
            <button type="button" className={button['main']} onClick={use}>
              {LABELS.useRubric}
            </button>
          </>
        }
        foot={LABELS.aboutWording}
      >
        <RubricGrid classId={classId} rubric={shown} extra={row => <EachRow form={form} id={row.id} />} />
      </RubricCard>
      {isEditing && (
        <EditWording
          classId={classId}
          competencies={chosen}
          onClose={() => {
            setIsEditing(false);
            again();
          }}
        />
      )}
    </>
  );
}
