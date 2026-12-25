import { useEffect, useRef, useState } from 'react';
import type { CopiedFrom } from '../../../../data-api/rubricSave.ts';
import { copyRubric, saveRubricBehind, undoRubric } from '../../../../data-api/rubricSave.ts';
import { useDoor } from '../../../../data-api/useDoor.ts';
import type { WholeRubric } from '../../../../data-api/wholeRubric.ts';
import { readRubricUses } from '../../../../data-api/wholeRubric.ts';
import { Box } from '../../../../ui/Box.tsx';
import button from '../../../../ui/Button.module.css';
import { LABELS as SHARED } from '../../../../ui/labels.ts';
import { LABELS } from '../../model/labels.ts';
import { copyName, editQuestion, rubricMeta } from '../../model/rubricChosen.ts';
import { Tip } from '../Tip.tsx';
import type { Form } from '../useNewAssessment.tsx';
import { rubricChanged } from '../../model/rubricEdit.ts';
import { rubricTip } from '../../model/tips.ts';
import css from './Chosen.module.css';
import { EachRow } from './EachRow.tsx';
import { EditorWindow } from './EditorWindow.tsx';
import { RubricCard } from './RubricCard.tsx';
import { RubricGrid } from './RubricGrid.tsx';
import type { RubricUsed } from './RubricPart.tsx';

/** What the editor's window is open on. `from` is null for the class's own rubric. */
interface Opened {
  readonly rubric: WholeRubric;
  readonly from: CopiedFrom | null;
}

interface Props {
  readonly form: Form;
  readonly rubric: WholeRubric;
  readonly onOpen: (id: 'blank' | 'choose') => void;
  readonly onUse: (used: RubricUsed) => void;
}

/** The rubric chosen, whole. */
export function Chosen(props: Props) {
  const { form, rubric } = props;
  const { classId, draft, editing } = form;
  const isMade = draft.made?.rubric.id === rubric.id;
  const uses = useDoor(() => readRubricUses(classId, rubric.id));
  const others = uses.filter(({ id }) => id !== editing?.id);
  const [isEditing, setIsEditing] = useState(false);
  const another = useRef<HTMLButtonElement>(null);
  // It has just taken the place of what had the keyboard.
  useEffect(() => {
    if (document.activeElement === document.body) another.current?.focus({ preventScroll: true });
  }, []);
  return (
    <>
      <RubricCard
        label={LABELS.rubric}
        name={
          <Tip words={() => rubricTip(classId, rubric, others)}>
            <span>{rubric.name}</span>
          </Tip>
        }
        meta={rubricMeta(rubric, isMade, others)}
        buttons={
          <>
            <button
              type="button"
              className={button['outline']}
              onClick={() => (isMade ? props.onOpen('blank') : setIsEditing(true))}
            >
              {LABELS.editRubric}
            </button>
            <button ref={another} type="button" className={button['outline']} onClick={() => props.onOpen('choose')}>
              {LABELS.pickAnother}
            </button>
          </>
        }
      >
        <RubricGrid classId={classId} rubric={rubric} extra={row => <EachRow form={form} id={row.id} />} />
      </RubricCard>
      {isEditing && <Edit {...props} others={others.length} onClose={() => setIsEditing(false)} />}
    </>
  );
}

/** Changing one of the class's rubrics. When other work is on it, it asks first, and offers a copy for this one alone. */
function Edit(props: Props & { readonly others: number; readonly onClose: () => void }) {
  const { form, rubric, others, onUse, onClose } = props;
  const { classId, draft, editing } = form;
  const [opened, setOpened] = useState<Opened | null>(others ? null : { rubric, from: null });
  const save = (saved: WholeRubric, movesGrades: boolean, canUndo: boolean) => {
    if (opened?.from) onUse({ made: { rubric: saved, from: opened.from, keepsEach: true }, id: saved.id });
    else saveRubricBehind(classId, saved);
    if (!opened?.from && movesGrades)
      form.say({ words: rubricChanged(saved), undo: canUndo ? undoRubric(classId, rubric) : null });
    onClose();
  };
  if (!opened)
    return (
      <AskWhich
        {...editQuestion(rubric, others, editing?.scored ?? 0, draft.title)}
        onClose={onClose}
        onAll={() => setOpened({ rubric, from: null })}
        onCopy={() => setOpened(copyRubric(rubric, copyName(rubric, draft.title)))}
      />
    );
  return (
    <EditorWindow
      classId={classId}
      rubric={opened.rubric}
      isNew={opened.from !== null}
      onSave={save}
      onClose={onClose}
    />
  );
}

/** Edit it for all the work that is on it, or a copy for this one alone, which has the keyboard. */
function AskWhich(props: {
  readonly title: string;
  readonly message: string;
  readonly all: string;
  readonly copy: string;
  readonly onAll: () => void;
  readonly onCopy: () => void;
  readonly onClose: () => void;
}) {
  const { onClose } = props;
  return (
    <Box title={props.title} wide={520} onClose={onClose}>
      <p className={css['message']}>{props.message}</p>
      <div className={css['answers']}>
        <button type="button" className={button['outline']} onClick={onClose}>
          {SHARED.cancel}
        </button>
        <button type="button" className={button['outline']} onClick={props.onAll}>
          {props.all}
        </button>
        <button
          type="button"
          // oxlint-disable-next-line jsx-a11y/no-autofocus -- a box opens with the keyboard on the safest answer
          autoFocus
          className={button['main']}
          onClick={props.onCopy}
        >
          {props.copy}
        </button>
      </div>
    </Box>
  );
}
