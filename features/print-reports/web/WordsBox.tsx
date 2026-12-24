import type { ReactNode } from 'react';
import { useState } from 'react';
import { Box, Foot } from '../../../ui/Box.tsx';
import { LABELS, WORDS } from '../model/labels.ts';
import type { WordedKey } from '../model/partList.ts';
import { nameOf, setWording } from '../model/setup.ts';
import type { WordList, Words } from '../model/wording.ts';
import { addLine, addStatement, runsOf } from '../model/wording.ts';
import type { RowAt, WordsAt } from '../model/wordsAt.ts';
import { placeName, removeAt, textAt, typedAt } from '../model/wordsAt.ts';
import css from './WordsBox.module.css';
import type { PrintReportsPage } from './usePrintReports.ts';
import type { Wording } from './useWords.ts';

/** The lists of each form, by the names today's box has for them. */
const listsOf = (
  of: WordedKey,
): readonly { readonly list: WordList; readonly name: string; readonly add: string }[] => {
  const isResponse = of === 'parent-response';
  return [
    { list: 'fields', name: LABELS.linesToFillIn, add: LABELS.addLine },
    { list: 'checks', name: isResponse ? LABELS.tickBoxes : LABELS.checkAny, add: LABELS.addItem },
    {
      list: 'open',
      name: isResponse ? LABELS.writeInBoxes : LABELS.writeAbout,
      add: isResponse ? LABELS.addBox : LABELS.addQuestion,
    },
  ];
};

/** A form's words for a class with no students yet, so no page to type them on. It saves as it goes. */
export function WordsBox(props: {
  readonly page: PrintReportsPage;
  readonly of: WordedKey;
  readonly wording: Wording;
  readonly onClose: () => void;
}) {
  const { page, of, wording, onClose } = props;
  // A line just added is here until it has words: what is saved has no blank ones.
  const [words, setWords] = useState(wording.wordsOf(of));
  const put = (next: Words) => {
    setWords(next);
    wording.save(of, next, 'Changed the wording', true);
  };
  const name = nameOf(of, page.kind);
  return (
    <Box title={of === 'parent-response' ? LABELS.editWording : LABELS.editQuestions} wide={520} onClose={onClose}>
      <p className={css['about']}>{name}. This wording is for this class only.</p>
      <Fields of={of} words={words} onChange={put} onAdd={setWords} />
      <Foot>
        <button
          type="button"
          className={css['reset']}
          onClick={() => {
            page.change(setWording(page.setup, of, null), `Put back the original wording of ${name}`);
            onClose();
          }}
        >
          {LABELS.resetWording}
        </button>
        <button type="button" className={css['done']} onClick={onClose}>
          {LABELS.done}
        </button>
      </Foot>
    </Box>
  );
}

interface FieldsProps {
  readonly of: WordedKey;
  readonly words: Words;
  readonly onChange: (words: Words) => void;
  /** A blank line to type in. */
  readonly onAdd: (words: Words) => void;
}

function Fields({ of, words, onChange, onAdd }: FieldsProps) {
  const field = (at: WordsAt, label: string, row?: RowAt) => (
    <div key={placeName(at)} className={css['field']}>
      <textarea
        rows={1}
        aria-label={label}
        placeholder={label}
        value={textAt(words, at)}
        onChange={event => onChange(typedAt(words, at, event.target.value))}
      />
      {row && (
        <button type="button" aria-label={`Remove ${label}`} onClick={() => onChange(removeAt(words, row))}>
          ×
        </button>
      )}
    </div>
  );
  return (
    <div className={css['fields']}>
      <Group name={LABELS.instructions}>{field({ in: 'intro' }, LABELS.instructions)}</Group>
      {words.scale.length > 0 && (
        <Group name={LABELS.scale}>{words.scale.map((_, i) => field({ in: 'scale', i }, `Scale word ${i + 1}`))}</Group>
      )}
      {runsOf(words.items).map(({ from, to, heading }) => (
        <Group key={from} name={LABELS.rateEach}>
          {heading && field({ in: 'heading', i: from }, LABELS.heading, { in: 'heading', i: from })}
          {words.items.slice(from, to).map((_, n) => {
            const at = { in: 'statement', i: from + n } as const;
            return [field(at, `${LABELS.rateEach} ${at.i + 1}`, at), field({ in: 'prompt', i: at.i }, WORDS.lineUnder)];
          })}
          <Add name={LABELS.addStatement} onAdd={() => onAdd(addStatement(words, to, heading))} />
        </Group>
      ))}
      {listsOf(of)
        .filter(({ list }) => list === 'open' || words[list].length > 0)
        .map(({ list, name: title, add }) => (
          <Group key={list} name={title}>
            {list === 'checks' && of !== 'parent-response' && field({ in: 'checkHead' }, LABELS.checkHeading)}
            {words[list].map((_, i) => field({ in: list, i }, `${title} ${i + 1}`, { in: list, i }))}
            <Add name={add} onAdd={() => onAdd(addLine(words, list, words[list].length, ''))} />
          </Group>
        ))}
    </div>
  );
}

const Group = ({ name, children }: { readonly name: string; readonly children: ReactNode }) => (
  <fieldset className={css['group']}>
    <legend>{name}</legend>
    {children}
  </fieldset>
);

const Add = ({ name, onAdd }: { readonly name: string; readonly onAdd: () => void }) => (
  <button type="button" className={css['add']} onClick={onAdd}>
    + {name}
  </button>
);
