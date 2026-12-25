import { useState } from 'react';
import { observeRow } from '../../../data-api/quizQuestions.ts';
import { Box, Foot } from '../../../ui/Box.tsx';
import { Field } from '../../../ui/Field.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { LABELS as SHARED } from '../../../ui/labels.ts';
import { plural } from '../model/card.ts';
import { LABELS } from '../model/labels.ts';
import { observationOf } from '../model/questions.ts';
import css from './Observe.module.css';
import type { RowOf } from './RowParts.tsx';
import { rowAt } from './RowParts.tsx';

/** One private note on each student who gave an answer, with its words filled in. */
export function Observe(
  props: RowOf & {
    /** With how many it was recorded for. */
    readonly onDone: (count: number) => void;
  },
) {
  const { grading, question, row, onDone } = props;
  const [text, setText] = useState(() => observationOf(question, grading.title, row));
  return (
    <Box title={LABELS.observe} wide={520} onClose={() => onDone(0)}>
      <div className={css['body']}>
        <p>For the {plural(row.who.length, 'student')} who gave this answer.</p>
        <Field label={LABELS.observation} lines={3} isFirst text={text} onType={setText} />
      </div>
      <Foot>
        <button type="button" className={css['cancel']} onClick={() => onDone(0)}>
          <Icon name="close" />
          {SHARED.cancel}
        </button>
        <button
          type="button"
          className={css['record']}
          disabled={!text.trim()}
          onClick={() => onDone(observeRow(rowAt(props), text))}
        >
          <Icon name="edit" />
          Record for {plural(row.who.length, 'Student')}
        </button>
      </Foot>
    </Box>
  );
}
