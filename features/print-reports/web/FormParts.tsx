import type { ReactNode } from 'react';
import { WORDS } from '../model/labels.ts';
import type { WordedKey } from '../model/partList.ts';
import { wordedKey } from '../model/partList.ts';
import type { PartOf } from '../model/report.ts';
import type { WordList, Words } from '../model/wording.ts';
import { runAt } from '../model/wording.ts';
import type { RowAt } from '../model/wordsAt.ts';
import { FormWords, PartTitle } from './Handles.tsx';
import { useOnPage } from './onPage.ts';
import css from './Parts.module.css';
import type { Cut } from './pieces.ts';
import { within } from './pieces.ts';
import { AddBetween, NewWords, RowTools } from './RowTools.tsx';
import { WritingLines } from './SaidParts.tsx';

/** A reflection's rows, its ticks and its questions, each on whichever side has room. */
type Line =
  | { readonly kind: 'heading' | 'statement' | 'question'; readonly i: number }
  | { readonly kind: 'ticks'; readonly i: 0 };

function linesOf({ form: { words } }: PartOf<'reflection'>): readonly Line[] {
  const statements = words.items.flatMap(({ label, group }, i): readonly Line[] => [
    ...(group && runAt(words.items, i).from === i ? [{ kind: 'heading' as const, i }] : []),
    // A heading with nothing under it yet keeps its place with a statement that has no words.
    ...(label.trim() ? [{ kind: 'statement' as const, i }] : []),
  ]);
  return [
    ...statements,
    ...(words.checks.length ? [{ kind: 'ticks' as const, i: 0 as const }] : []),
    ...words.open.map((_, i) => ({ kind: 'question' as const, i })),
  ];
}

export function Reflection({ part, cut }: { readonly part: PartOf<'reflection'>; readonly cut: Cut }) {
  const { words, intro, lines: writing } = part.form;
  const of = wordedKey(part.key);
  if (!of) return null;
  const lines = within(linesOf(part), cut);
  const rows = lines.filter(({ kind }) => kind === 'heading' || kind === 'statement');
  return (
    <div>
      <PartTitle of={part.key} title={part.title} isContinued={cut.from > 0} />
      {cut.from === 0 && (
        <p className={css['intro']}>
          <FormWords of={of} at={{ in: 'intro' }} text={words.intro} printed={intro} />
        </p>
      )}
      {rows.length > 0 && <Statements of={of} words={words} rows={rows} />}
      {lines.some(({ kind }) => kind === 'ticks') && (
        <div className={css['question']} data-cut>
          <FormWords of={of} at={{ in: 'checkHead' }} text={words.checkHead} />
          <Ticks of={of} words={words} className={css['ticks']} />
        </div>
      )}
      {lines.map(({ kind, i }) =>
        kind === 'question' ? (
          <ListRow key={i} of={of} words={words} in="open" i={i} className={css['question']} isCut>
            <FormWords of={of} at={{ in: 'open', i }} text={words.open[i] ?? ''} />
            <WritingLines count={writing} />
          </ListRow>
        ) : null,
      )}
      {cut.to >= linesOf(part).length && !words.open.length && <NewWords of={of} in="open" i={0} />}
    </div>
  );
}

function Statements(props: { readonly of: WordedKey; readonly words: Words; readonly rows: readonly Line[] }) {
  const { of, words, rows } = props;
  return (
    <table className={`${css['table']} ${css['form']}`}>
      <thead>
        <tr>
          {/* oxlint-disable-next-line jsx-a11y/control-has-associated-label -- a table's empty corner, not a control */}
          <td />
          {words.scale.map((word, i) => (
            <th key={i} className={css['circle']}>
              <FormWords of={of} at={{ in: 'scale', i }} text={word} />
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(({ kind, i }) => (
          <StatementRow key={`${kind} ${i}`} of={of} words={words} i={i} isHeading={kind === 'heading'} />
        ))}
      </tbody>
    </table>
  );
}

function StatementRow(props: {
  readonly of: WordedKey;
  readonly words: Words;
  readonly i: number;
  readonly isHeading: boolean;
}) {
  const { of, words, i, isHeading } = props;
  const item = words.items[i];
  const at: RowAt = { in: isHeading ? 'heading' : 'statement', i };
  const onPage = useOnPage();
  if (!item) return null;
  const isEmpty = isHeading && !item.label.trim();
  return (
    <>
      <tr
        data-cut
        data-heading={isHeading || undefined}
        data-row={`${of}|${at.in}|${i}`}
        data-mark={onPage?.markOf(of, at)}
      >
        <th colSpan={isHeading ? words.scale.length + 1 : 1}>
          <RowTools of={of} at={at} words={words} />
          <FormWords of={of} at={at} text={isHeading ? item.group : item.label} />
          {isEmpty && onPage && (
            <button
              type="button"
              className={css['empty']}
              onClick={() => onPage.add({ of, in: 'statement', i, group: item.group })}
            >
              {WORDS.emptyHeading}
            </button>
          )}
          {!isHeading && <Prompt of={of} i={i} text={item.prompt} />}
          {!isEmpty && <AddBetween of={of} at={at} words={words} />}
        </th>
        {!isHeading &&
          words.scale.map((word, at) => (
            <td key={at} className={css['circle']}>
              <i role="img" aria-label={word || 'Circle'} />
            </td>
          ))}
      </tr>
      <NewStatement of={of} words={words} i={isHeading ? i : i + 1} group={item.group} />
    </>
  );
}

/** The row for a new statement, across the table. */
function NewStatement(props: {
  readonly of: WordedKey;
  readonly words: Words;
  readonly i: number;
  readonly group: string;
}) {
  const row = useOnPage()?.newRow;
  if (row?.in !== 'statement' || row.of !== props.of || row.i !== props.i || row.group !== props.group) return null;
  return (
    <tr>
      <th colSpan={props.words.scale.length + 1}>
        <NewWords of={props.of} in="statement" i={props.i} />
      </th>
    </tr>
  );
}

const Prompt = ({ of, i, text }: { readonly of: WordedKey; readonly i: number; readonly text: string }) => (
  <FormWords
    of={of}
    at={{ in: 'prompt', i }}
    text={text}
    className={`${css['about'] ?? ''} ${text ? '' : (css['noPrompt'] ?? '')}`}
  />
);

/** A question, an item to tick or a line to fill in, and after it the one being added. */
function ListRow(props: {
  readonly of: WordedKey;
  readonly words: Words;
  readonly in: WordList;
  readonly i: number;
  readonly className: string | undefined;
  readonly isCut?: boolean;
  readonly children: ReactNode;
}) {
  const { of, words, in: list, i, className } = props;
  const at: RowAt = { in: list, i };
  return (
    <>
      <div className={className} data-row={`${of}|${list}|${i}`} data-cut={props.isCut}>
        <RowTools of={of} at={at} words={words} />
        {props.children}
        {list === 'open' && <AddBetween of={of} at={at} words={words} />}
      </div>
      <NewWords of={of} in={list} i={i + 1} />
    </>
  );
}

const Ticks = (props: { readonly of: WordedKey; readonly words: Words; readonly className: string | undefined }) => (
  <div className={props.className}>
    {props.words.checks.map((check, i) => (
      <ListRow key={i} of={props.of} words={props.words} in="checks" i={i} className={css['tick']}>
        <i />
        <FormWords of={props.of} at={{ in: 'checks', i }} text={check} />
      </ListRow>
    ))}
  </div>
);

/** A row of the comments box's height, in pixels. */
const BOX_LINE = 22;

export function Response({ part }: { readonly part: PartOf<'response'> }) {
  const { words, intro, lines } = part.form;
  const of = 'parent-response';
  return (
    <div>
      {part.hasCutLine && (
        <div className={css['cut']} aria-hidden>
          <span>✂</span>
        </div>
      )}
      <div className={css['ruled']}>
        <PartTitle of={part.key} title={part.title} />
        {part.who && <b className={css['beside']}>{part.who}</b>}
      </div>
      <p className={css['intro']}>
        <FormWords of={of} at={{ in: 'intro' }} text={words.intro} printed={intro} />
      </p>
      <div className={css['fields']}>
        {words.fields.map((field, i) => (
          <ListRow key={i} of={of} words={words} in="fields" i={i} className={css['field']}>
            <FormWords of={of} at={{ in: 'fields', i }} text={field} />
            <i />
          </ListRow>
        ))}
      </div>
      <Ticks of={of} words={words} className={css['stacked']} />
      {words.open.map((question, i) => (
        <ListRow key={i} of={of} words={words} in="open" i={i} className={css['question']}>
          <FormWords of={of} at={{ in: 'open', i }} text={question} />
          <div className={css['box']} style={{ height: lines * BOX_LINE + 16 }} />
        </ListRow>
      ))}
    </div>
  );
}
