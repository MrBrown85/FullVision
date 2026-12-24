import { useEffect, useState } from 'react';
import type { ClassId } from '../../../data-api/ids.ts';
import type { BackupRead } from '../../../data-api/restore.ts';
import { readBackup, readNotInBackup, restoreClass } from '../../../data-api/restore.ts';
import { Box, Foot } from '../../../ui/Box.tsx';
import { Field } from '../../../ui/Field.tsx';
import { Labelled } from '../../../ui/Labelled.tsx';
import { LABELS } from '../model/labels.ts';
import { aboutRestore, backupLine, restoredName } from '../model/restore.ts';
import parts from './Parts.module.css';

interface Chosen extends BackupRead {
  readonly text: string;
}

interface Props {
  readonly onOpen: (classId: ClassId) => void;
  readonly onRefused: () => void;
  readonly say: (words: string) => void;
  readonly onClose: () => void;
}

/** The file chosen, and what becomes of it. */
function useRestore({ onOpen, onRefused, say, onClose }: Props) {
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const [name, setName] = useState('');
  const [problem, setProblem] = useState('');
  const take = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text().catch(() => '');
    const read = await readBackup(text);
    setProblem(read.problem ?? '');
    setName(read.name);
    setChosen(read.problem === null ? { ...read, text } : null);
  };
  const restore = async () => {
    if (!chosen) return;
    const called = restoredName(name);
    const restored = await restoreClass(chosen.text, called);
    if (!restored) {
      setProblem(LABELS.cantRestore);
      return;
    }
    onClose();
    onOpen(restored.classId);
    say(`Restored ${called}.`);
    if (await restored.sent) return;
    onRefused();
    say(`Couldn’t restore ${called}. The backup file is unchanged; try again.`);
  };
  return { chosen, name, setName, problem, take, restore };
}

/** Restore Class from Backup. The class opens as soon as it is on this device; a refusal takes it away again. */
export function RestoreBox(props: Props) {
  const { chosen, name, setName, problem, take, restore } = useRestore(props);
  const [about, setAbout] = useState<readonly string[]>([]);
  useEffect(() => {
    readNotInBackup().then(setAbout, reportError);
  }, []);
  return (
    <Box title={LABELS.restoreTitle} wide={520} onClose={props.onClose}>
      <form
        className={parts['stack']}
        onSubmit={event => {
          event.preventDefault();
          void restore().catch(reportError);
        }}
      >
        <p className={parts['hint']}>{aboutRestore(about)}</p>
        <FileBox onTake={take} />
        <div role="status">
          {problem || (chosen && backupLine(chosen))}
          {chosen && !chosen.hasSettings && <p className={parts['notice']}>{LABELS.oldBackup}</p>}
        </div>
        {chosen && <Field label={LABELS.className} text={name} isFirst isOptional maxLength={120} onType={setName} />}
        <Foot>
          <button type="button" className={parts['outline']} onClick={props.onClose}>
            {LABELS.cancel}
          </button>
          <button type="submit" className={parts['main']} disabled={!chosen}>
            {LABELS.restoreYes}
          </button>
        </Foot>
      </form>
    </Box>
  );
}

/** A file can be dropped on it as well as chosen. */
const FileBox = ({ onTake }: { readonly onTake: (file: File | undefined) => Promise<void> }) => (
  <Labelled label={LABELS.backupFile}>
    {said => (
      <input
        {...said}
        type="file"
        accept=".json,application/json"
        onChange={event => void onTake(event.target.files?.[0]).catch(reportError)}
      />
    )}
  </Labelled>
);
