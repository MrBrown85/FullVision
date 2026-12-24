import { useState } from 'react';
import { classBackup } from '../../../data-api/backup.ts';
import { duplicateClass, setArchived } from '../../../data-api/classActions.ts';
import type { ClassDetails } from '../../../data-api/classDetails.ts';
import { deleteClass, hasPhotos } from '../../../data-api/deletes.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { needsConnection } from '../../../data-api/makeClass.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { ActionMenu } from '../../../ui/ActionMenu.tsx';
import { Answers, Box } from '../../../ui/Box.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import type { Ask } from '../../../ui/useQuestion.tsx';
import type { DuplicateBox } from '../model/actions.ts';
import { askDuplicate, newClassSays, readClassMenu } from '../model/actions.ts';
import { askDeleteClass } from '../model/deleting.ts';
import { LABELS } from '../model/labels.ts';
import { BlockPicker } from './BlockPicker.tsx';
import parts from './Parts.module.css';
import { saveFile } from './saveFile.ts';

interface Props {
  readonly of: ClassDetails;
  readonly ask: Ask;
  /** The class has been deleted. */
  readonly onGone: () => void;
  readonly say: (words: string, onUndo?: () => void) => void;
  /** Keeps this class on screen though another becomes the open one. */
  readonly onStay: () => void;
  /** Goes to a class just made. */
  readonly onOpen: (classId: ClassId) => void;
}

/** Asks, then deletes it. The class stays when the server says no. */
async function remove({ of, ask, say, onGone }: Props): Promise<void> {
  const question = askDeleteClass(of.name, await hasPhotos(of.id, null));
  if (!(await ask({ ...question, message: question.words.join(' '), isDanger: true }))) return;
  if (await deleteClass(of.id)) onGone();
  else say(LABELS.deleteFailed);
}

/** The ⋯ beside Open Gradebook. */
export function ClassActions(props: Props) {
  const { of, say, onStay, onOpen } = props;
  const menu = useDoor(() => readClassMenu(of.id));
  const [asked, setAsked] = useState<DuplicateBox | null>(null);
  const [isMaking, setIsMaking] = useState(false);
  if (!menu) return null;
  const backUp = async () => {
    const file = await classBackup(of.id);
    if (file) saveFile(file, 'application/json');
    else say(LABELS.cantBackUpYet);
  };
  const duplicate = async (block: string) => {
    setAsked(null);
    setIsMaking(true);
    const made = await duplicateClass(of.id, block).finally(() => setIsMaking(false));
    if (made.classId) onOpen(made.classId);
    const words = newClassSays(made);
    if (words) say(words);
  };
  const acts = {
    duplicate: () => (needsConnection() ? say(LABELS.needsConnection) : setAsked(askDuplicate(of.id))),
    backup: () => void backUp().catch(reportError),
    archive: () => {
      onStay();
      setArchived(of.id, true).catch(reportError);
    },
    unarchive: () => void setArchived(of.id, false).catch(reportError),
    delete: () => void remove(props).catch(reportError),
  };
  return (
    <>
      <ActionMenu
        label={LABELS.classActions}
        actions={menu.actions.map(({ id, ...action }) => ({ ...action, onChoose: acts[id] }))}
        foot={menu.note}
      >
        <Icon name="more" />
      </ActionMenu>
      {isMaking && <span role="status">{LABELS.makingCopy}</span>}
      {asked && (
        <Duplicate
          asked={asked}
          onAnswer={block => (block === null ? setAsked(null) : void duplicate(block).catch(reportError))}
        />
      )}
    </>
  );
}

function Duplicate(props: { readonly asked: DuplicateBox; readonly onAnswer: (block: string | null) => void }) {
  const { asked, onAnswer } = props;
  const [block, setBlock] = useState('');
  return (
    <Box title={asked.title} wide={520} onClose={() => onAnswer(null)}>
      <div className={parts['stack']}>
        <p className={parts['hint']}>{asked.words}</p>
        <span className={parts['label']}>{asked.blockLabel}</span>
        <BlockPicker label={asked.blockLabel} block={block} onChange={setBlock} />
        <Answers yes={asked.yes} no={LABELS.cancel} first="yes" onAnswer={isYes => onAnswer(isYes ? block : null)} />
      </div>
    </Box>
  );
}
