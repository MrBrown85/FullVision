import { useState } from 'react';
import { classBackup } from '../../../data-api/backup.ts';
import { duplicateClass, setArchived } from '../../../data-api/classActions.ts';
import type { ClassDetails } from '../../../data-api/classDetails.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { needsConnection } from '../../../data-api/makeClass.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { ActionMenu } from '../../../ui/ActionMenu.tsx';
import { Answers, Box } from '../../../ui/Box.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import type { DuplicateBox } from '../model/actions.ts';
import { askDuplicate, newClassSays, readClassMenu } from '../model/actions.ts';
import { LABELS } from '../model/labels.ts';
import { BlockPicker } from './BlockPicker.tsx';
import parts from './Parts.module.css';
import { saveFile } from './saveFile.ts';

interface Props {
  readonly of: ClassDetails;
  /** TEMPORARY until 2027-06-30: Delete Class opens today's page, until Colin has looked at the delete here. */
  readonly today: string;
  readonly say: (words: string, onUndo?: () => void) => void;
  /** Keeps this class on screen though another becomes the open one. */
  readonly onStay: () => void;
  /** Goes to a class just made. */
  readonly onOpen: (classId: ClassId) => void;
}

/** The ⋯ beside Open Gradebook. */
export function ClassActions({ of, today, say, onStay, onOpen }: Props) {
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
    delete: () => location.assign(today),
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
