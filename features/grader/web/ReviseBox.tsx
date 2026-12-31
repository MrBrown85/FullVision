import { useState } from 'react';
import type { Cell } from '../../../data-api/marks.ts';
import { askForRevision } from '../../../data-api/revisions.ts';
import { useUnsaved } from '../../../data-api/useDoor.ts';
import { Answers, Box, Foot } from '../../../ui/Box.tsx';
import { Field } from '../../../ui/Field.tsx';
import { Labelled } from '../../../ui/Labelled.tsx';
import { Picker } from '../../../ui/Picker.tsx';
import { useQuestion } from '../../../ui/useQuestion.tsx';
import { LABELS } from '../model/labels.ts';
import { revisionQuestion } from '../model/returning.ts';
import { reviseChoices } from '../model/revision.ts';
import { askUnhurried } from './askUnhurried.ts';
import css from './ReviseBox.module.css';

interface Props {
  readonly cell: Cell;
  /** Filled in for the teacher, to change. */
  readonly whatToFix: string;
  readonly onClose: () => void;
}

/** What is typed, and sending it. A press while it is on its way does nothing. */
function useRevise({ cell, whatToFix: given, onClose }: Props) {
  const [whatToFix, setWhatToFix] = useState(given);
  const [reviseBy, setReviseBy] = useState('');
  const [part, setPart] = useState('');
  const [said, setSaid] = useState('');
  const [isBusy, setBusy] = useState(false);
  const choices = reviseChoices(cell);
  useUnsaved(LABELS.returnForRevision, whatToFix !== given);
  const { box: question, ask } = useQuestion();
  const send = async () => {
    const asked = revisionQuestion(cell);
    if (asked && !(await askUnhurried(ask, asked))) return;
    setBusy(true);
    const rowId = choices.find(choice => choice.rowId === part)?.rowId ?? null;
    const words = await askForRevision(cell, { whatToFix, reviseBy, rowId });
    setBusy(false);
    setSaid(words);
    if (!words) onClose();
  };
  const answer = (isYes: boolean) => {
    if (isBusy) return;
    if (isYes) send().catch(reportError);
    else onClose();
  };
  return { whatToFix, setWhatToFix, reviseBy, setReviseBy, part, setPart, choices, said, isBusy, question, answer };
}

/** Return for Revision: what to fix, by when, and which part. All of it can be left empty. */
export function ReviseBox(props: Props) {
  const { choices, said, isBusy, question, answer, ...typed } = useRevise(props);
  return (
    <Box title={LABELS.returnForRevision} wide={520} keepsClicks onClose={() => answer(false)}>
      <div className={css['fields']}>
        <Field
          label={LABELS.whatToFix}
          text={typed.whatToFix}
          onType={typed.setWhatToFix}
          lines={3}
          maxLength={2000}
          isFirst
          isOptional
        />
        <Field label={LABELS.reviseBy} type="date" text={typed.reviseBy} onType={typed.setReviseBy} isOptional />
        {choices.length > 0 && (
          <Labelled label={LABELS.revise}>
            {({ id }) => (
              <Picker
                id={id}
                label={LABELS.revise}
                choices={choices.map(({ rowId, name }) => ({ id: rowId ?? '', name }))}
                chosen={typed.part}
                onChoose={typed.setPart}
              />
            )}
          </Labelled>
        )}
        <p role="status">{said}</p>
      </div>
      <Foot>
        <Answers yes={isBusy ? LABELS.returning : LABELS.returnForRevision} no={LABELS.cancel} onAnswer={answer} />
      </Foot>
      {question}
    </Box>
  );
}
