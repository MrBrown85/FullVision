import { useState } from 'react';
import type { Choosable } from '../../../../data-api/choosable.ts';
import type { ClassId } from '../../../../data-api/ids.ts';
import { readOwnWords, saveOwnWords } from '../../../../data-api/levelWording.ts';
import { levelName } from '../../../../data-api/rubricLevels.ts';
import { Answers, Box } from '../../../../ui/Box.tsx';
import { Field } from '../../../../ui/Field.tsx';
import { LABELS as SHARED } from '../../../../ui/labels.ts';
import { LABELS } from '../../model/labels.ts';
import css from './EditWording.module.css';

/** The teacher's own words for each level of the ticked competencies, kept for them in every class. */
export function EditWording(props: {
  readonly classId: ClassId;
  readonly competencies: readonly Choosable[];
  readonly onClose: () => void;
}) {
  const { classId, competencies, onClose } = props;
  const [lines, setLines] = useState(() =>
    competencies.flatMap(({ storedAs }) =>
      readOwnWords(classId, storedAs).map(({ level, own, bank }) => ({ tagId: storedAs, level, text: own, own, bank })),
    ),
  );
  const isChanged = lines.some(({ text, own }) => text !== own);
  const answer = (isSaved: boolean) => {
    if (isSaved) saveOwnWords(classId, lines);
    onClose();
  };
  return (
    <Box
      wide={720}
      title={LABELS.editWording}
      keepsClicks={isChanged} // a click beside it doesn't lose what was typed
      onClose={onClose}
    >
      <p className={css['about']}>{LABELS.aboutOwn}</p>
      {competencies.map(({ storedAs, code, name }) => (
        <fieldset key={storedAs} className={css['set']}>
          <legend>
            {code} · {name}
          </legend>
          {lines
            .filter(({ tagId }) => tagId === storedAs)
            .map(line => (
              <Field
                key={line.level}
                label={levelName(line.level)}
                placeholder={line.bank}
                lines={2}
                isOptional
                text={line.text}
                onType={text => setLines(lines.map(one => (one === line ? { ...one, text } : one)))}
              />
            ))}
        </fieldset>
      ))}
      <Answers yes={LABELS.saveWording} no={SHARED.cancel} onAnswer={answer} />
    </Box>
  );
}
