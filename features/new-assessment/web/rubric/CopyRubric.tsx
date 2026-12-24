import { useEffect, useState } from 'react';
import type { ClassId, RubricId } from '../../../../data-api/ids.ts';
import { readRubrics } from '../../../../data-api/newAssessment.ts';
import { readOtherClasses } from '../../../../data-api/otherClasses.ts';
import { asCopied, broughtTo, isSameCurriculum, lookInClass } from '../../../../data-api/rubricElsewhere.ts';
import { useDoor } from '../../../../data-api/useDoor.ts';
import type { WholeRubric } from '../../../../data-api/wholeRubric.ts';
import { readWholeRubric } from '../../../../data-api/wholeRubric.ts';
import { Labelled } from '../../../../ui/Labelled.tsx';
import { Picker } from '../../../../ui/Picker.tsx';
import { countOf, LABELS } from '../../model/labels.ts';
import { codesOf, copyWords } from '../../model/rubricPick.ts';
import type { Form } from '../useNewAssessment.tsx';
import { PickButtons } from './PickButtons.tsx';
import { PickPane } from './PickPane.tsx';
import { RubricCard } from './RubricCard.tsx';

interface Props {
  readonly form: Form;
  readonly onUse: (copy: WholeRubric) => void;
  readonly onClose: () => void;
}

/** A rubric of another class. The copy is saved with the assessment, and isn't linked to the first. */
export function CopyRubric(props: Props) {
  const classes = useDoor(() => readOtherClasses(props.form.classId));
  const [picked, setPicked] = useState<ClassId | null>(null);
  const from = classes.find(({ id }) => id === picked) ?? classes[0];
  return from ? <FromClass key={from.id} {...props} from={from} classes={classes} onClass={setPicked} /> : null;
}

/** The class's rubrics once it has loaded, and the one chosen. */
function useRubricsOf(from: ClassId, isSame: boolean) {
  const [isHere, setIsHere] = useState(false);
  const [picked, setPicked] = useState<RubricId | null>(null);
  useEffect(() => {
    lookInClass(from).then(() => setIsHere(true), reportError);
  }, [from]);
  const rubrics = useDoor(() => readRubrics(from));
  const list = isHere ? rubrics : [];
  const chosen = (list.find(({ id }) => id === picked) ?? list[0])?.id ?? null;
  const whole = useDoor(() => chosen && readWholeRubric(from, chosen));
  const rows = list.map(({ id, name, competencyIds }) => ({
    id,
    name,
    codes: isSame ? codesOf(from, competencyIds) : '',
    last: '',
  }));
  const groups = rows.length ? [{ name: countOf(rows.length, 'rubric'), rows }] : [];
  return { isHere, groups, chosen, whole, choose: setPicked };
}

function FromClass(
  props: Props & {
    readonly from: { readonly id: ClassId; readonly name: string };
    readonly classes: readonly { readonly id: ClassId; readonly name: string }[];
    readonly onClass: (id: ClassId) => void;
  },
) {
  const { form, from, onUse, onClose } = props;
  const isSame = useDoor(() => isSameCurriculum(form.classId, from.id));
  const { isHere, groups, chosen, whole, choose } = useRubricsOf(from.id, isSame);
  const use = () => whole && onUse(broughtTo(form.classId, from.id, whole));
  return (
    <RubricCard
      label={LABELS.copyFrom}
      name={whole?.name ?? LABELS.copyFrom}
      buttons={<PickButtons use={LABELS.copyAndUse} canUse={whole !== null} onUse={use} onClose={onClose} />}
      foot={copyWords(from.name, isSame)}
    >
      <PickPane
        classId={from.id}
        groups={groups}
        chosen={chosen}
        shown={whole && asCopied(whole, isSame)}
        none={isHere ? `${from.name} has no rubrics.` : LABELS.loading}
        onChoose={choose}
        onUse={use}
        onClose={onClose}
      >
        {() => (
          <Labelled label={LABELS.from}>
            {said => (
              <Picker {...said} label={LABELS.from} choices={props.classes} chosen={from.id} onChoose={props.onClass} />
            )}
          </Labelled>
        )}
      </PickPane>
    </RubricCard>
  );
}
