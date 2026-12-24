import type { ClassDetails } from '../../../data-api/classDetails.ts';
import { readOtherClasses } from '../../../data-api/classes.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import type { Reflection } from '../../../data-api/reflections.ts';
import { copyReflection, deleteReflection } from '../../../data-api/reflections.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Picker } from '../../../ui/Picker.tsx';
import type { Ask } from '../../../ui/useQuestion.tsx';
import { askDelete, copiedSaid } from '../model/reflect.ts';
import { REFLECT_LABELS } from '../model/reflectLabels.ts';
import parts from './Parts.module.css';

/** What a teacher's own reflection has besides: Copy to Another Class, and Delete while nobody has answered. */
export function OwnButtons(props: {
  readonly of: ClassDetails;
  readonly ask: Ask;
  readonly reflection: Reflection;
  readonly onSay: (words: string) => void;
}) {
  const { of, ask, reflection, onSay } = props;
  const others = useDoor(() => readOtherClasses(of.id));
  const copy = async (to: ClassId) => {
    const name = others.find(({ id }) => id === to)?.name ?? '';
    onSay((await copyReflection(of.id, reflection.id, to)) ? copiedSaid(name) : REFLECT_LABELS.cantCopy);
  };
  const remove = async () => {
    if (reflection.hasAnswers) return onSay(REFLECT_LABELS.answeredNoDelete);
    if (!(await ask(askDelete(reflection)))) return;
    const done = await deleteReflection(of.id, reflection.id);
    if (done !== 'deleted') onSay(done === 'answered' ? REFLECT_LABELS.answeredNoDelete : REFLECT_LABELS.cantDelete);
  };
  return (
    <>
      {others.length > 0 && (
        <Picker
          label={REFLECT_LABELS.copyTo}
          isSmall
          placeholder={REFLECT_LABELS.copyTo}
          choices={others}
          chosen=""
          onChoose={to => void copy(to).catch(reportError)}
        />
      )}
      <button type="button" className={parts['outline']} onClick={() => void remove().catch(reportError)}>
        {REFLECT_LABELS.delete}
      </button>
    </>
  );
}
