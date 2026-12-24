import { useEffect, useState } from 'react';
import type { ClassId, RubricId } from '../../../data-api/ids.ts';
import { copyRubricTo } from '../../../data-api/linkedRubrics.ts';
import { readOtherClasses } from '../../../data-api/otherClasses.ts';
import { lookInClass } from '../../../data-api/rubricElsewhere.ts';
import { readWholeRubric } from '../../../data-api/wholeRubric.ts';
import { Box, Foot } from '../../../ui/Box.tsx';
import type { CopyChoice } from '../model/copying.ts';
import { copiedWords, copyButton, copyChoices } from '../model/copying.ts';
import { LABELS } from '../model/labels.ts';
import type { RubricTold } from '../model/saving.ts';
import css from './RubricBank.module.css';

/** Null until the classes have loaded. */
function useChoices(classId: ClassId, rubricId: RubricId): readonly CopyChoice[] | null {
  const [choices, setChoices] = useState<readonly CopyChoice[] | null>(null);
  useEffect(() => {
    const all = readOtherClasses(classId).map(({ id }) => lookInClass(id));
    Promise.all(all).then(() => {
      const rubric = readWholeRubric(classId, rubricId);
      if (rubric) setChoices(copyChoices(classId, rubric));
    }, reportError);
  }, [classId, rubricId]);
  return choices;
}

/** The rubric to the teacher's other classes, with what each would get. */
export function CopyBox(props: {
  readonly classId: ClassId;
  readonly rubricId: RubricId;
  readonly tell: (told: RubricTold) => void;
  readonly onClose: () => void;
}) {
  const { classId, rubricId, onClose } = props;
  const choices = useChoices(classId, rubricId);
  const [ticked, setTicked] = useState<readonly ClassId[]>([]);
  const name = readWholeRubric(classId, rubricId)?.name ?? '';
  const copy = async () => {
    onClose();
    await copyRubricTo(classId, rubricId, ticked);
    props.tell({ words: copiedWords(name, ticked), change: null });
  };
  return (
    <Box wide={520} title={LABELS.copyTitle} onClose={onClose}>
      <p>Copy “{name}” into:</p>
      {!choices && <p className={css['none']}>{LABELS.loading}</p>}
      {[true, false].map(isSameCourse => (
        <Classes
          key={String(isSameCourse)}
          heading={isSameCourse ? LABELS.sameCourse : LABELS.otherClasses}
          choices={(choices ?? []).filter(each => each.isSameCourse === isSameCourse)}
          ticked={ticked}
          onTick={setTicked}
        />
      ))}
      <Foot>
        <button type="button" className={css['outline']} onClick={onClose}>
          {LABELS.cancel}
        </button>
        <button
          type="button"
          className={css['main']}
          disabled={!ticked.length}
          onClick={() => void copy().catch(reportError)}
        >
          {copyButton(ticked.length)}
        </button>
      </Foot>
    </Box>
  );
}

function Classes(props: {
  readonly heading: string;
  readonly choices: readonly CopyChoice[];
  readonly ticked: readonly ClassId[];
  readonly onTick: (ticked: readonly ClassId[]) => void;
}) {
  const { choices, ticked, onTick } = props;
  if (!choices.length) return null;
  return (
    <section>
      <h4 className={css['group']}>{props.heading}</h4>
      {choices.map(choice => (
        <Choice
          key={choice.classId}
          choice={choice}
          isOn={ticked.includes(choice.classId)}
          onTick={isOn => onTick(isOn ? [...ticked, choice.classId] : ticked.filter(id => id !== choice.classId))}
        />
      ))}
    </section>
  );
}

function Choice(props: {
  readonly choice: CopyChoice;
  readonly isOn: boolean;
  readonly onTick: (isOn: boolean) => void;
}) {
  const { name, hasIt, says } = props.choice;
  return (
    <div className={css['there']}>
      <label>
        <input
          type="checkbox"
          checked={props.isOn}
          disabled={hasIt}
          onChange={({ target }) => props.onTick(target.checked)}
        />
        <b>{name}</b> {hasIt && <span className={css['about']}>· {LABELS.alreadyHere}</span>}
      </label>
      {says.map(line => (
        <p key={line} className={css['about']}>
          {line}
        </p>
      ))}
    </div>
  );
}
