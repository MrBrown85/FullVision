import type { Statement } from '../../../data-api/reportSetup.ts';
import type { WordedKey } from '../model/partList.ts';
import { wordedKey } from '../model/partList.ts';
import type { PartOf } from '../model/report.ts';
import type { Words } from '../model/wording.ts';
import { runAt } from '../model/wording.ts';
import { FormWords, PartTitle } from './Handles.tsx';
import css from './Parts.module.css';
import type { Cut } from './pieces.ts';
import { within } from './pieces.ts';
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
          <Ticks of={of} checks={words.checks} />
        </div>
      )}
      {lines.map(({ kind, i }) =>
        kind === 'question' ? (
          <div key={i} className={css['question']} data-cut data-row={`open|${i}`}>
            <FormWords of={of} at={{ in: 'open', i }} text={words.open[i] ?? ''} />
            <WritingLines count={writing} />
          </div>
        ) : null,
      )}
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
          <StatementRow
            key={`${kind} ${i}`}
            of={of}
            item={words.items[i]}
            i={i}
            isHeading={kind === 'heading'}
            scale={words.scale}
          />
        ))}
      </tbody>
    </table>
  );
}

function StatementRow(props: {
  readonly of: WordedKey;
  readonly item: Statement | undefined;
  readonly i: number;
  readonly isHeading: boolean;
  readonly scale: readonly string[];
}) {
  const { of, item, i, isHeading, scale } = props;
  if (!item) return null;
  if (isHeading)
    return (
      <tr data-cut data-heading data-row={`heading|${i}`}>
        <th colSpan={scale.length + 1}>
          <FormWords of={of} at={{ in: 'heading', i }} text={item.group} />
        </th>
      </tr>
    );
  return (
    <tr data-cut data-row={`statement|${i}`}>
      <th>
        <FormWords of={of} at={{ in: 'statement', i }} text={item.label} />
        <Prompt of={of} i={i} text={item.prompt} />
      </th>
      {scale.map((word, at) => (
        <td key={at} className={css['circle']}>
          <i role="img" aria-label={word || 'Circle'} />
        </td>
      ))}
    </tr>
  );
}

const Prompt = ({ of, i, text }: { readonly of: WordedKey; readonly i: number; readonly text: string }) => (
  <FormWords of={of} at={{ in: 'prompt', i }} text={text} className={text ? css['about'] : css['noPrompt']} />
);

const Ticks = ({ of, checks }: { readonly of: WordedKey; readonly checks: readonly string[] }) => (
  <div className={css['ticks']}>
    {checks.map((check, i) => (
      <div key={i} className={css['tick']} data-row={`checks|${i}`}>
        <i />
        <FormWords of={of} at={{ in: 'checks', i }} text={check} />
      </div>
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
          <div key={i} className={css['field']} data-row={`fields|${i}`}>
            <FormWords of={of} at={{ in: 'fields', i }} text={field} />
            <i />
          </div>
        ))}
      </div>
      <div className={css['stacked']}>
        {words.checks.map((check, i) => (
          <div key={i} className={css['tick']} data-row={`checks|${i}`}>
            <i />
            <FormWords of={of} at={{ in: 'checks', i }} text={check} />
          </div>
        ))}
      </div>
      {words.open.map((question, i) => (
        <div key={i} className={css['question']} data-row={`open|${i}`}>
          <FormWords of={of} at={{ in: 'open', i }} text={question} />
          <div className={css['box']} style={{ height: lines * BOX_LINE + 16 }} />
        </div>
      ))}
    </div>
  );
}
