import { useEffect, useRef } from 'react';
import { dropOwn } from '../../../data-api/ownSentences.ts';
import { Icon } from '../../../ui/Icon.tsx';
import type { BankCase, BankLine, BankView, PartId } from '../model/bank.ts';
import { LABELS } from '../model/labels.ts';
import css from './BankCases.module.css';
import { Chip } from './Chip.tsx';
import { useWriting } from './writing.ts';

/** Whether each case is open, by its part and its id. */
export type Turned = Readonly<Record<string, boolean>>;

interface Doing {
  readonly onUse: (line: BankLine) => void;
  readonly onTakeOut: (line: BankLine) => void;
}

/** The sentences under the case each is for. The student's own cases start open, and a search opens every one with a
    match. `kept`: one of the teacher's just kept, whose case opens on it. */
export function BankCases(
  props: Doing & {
    readonly part: PartId;
    readonly view: BankView;
    readonly isSearch: boolean;
    readonly kept: string;
    /** The cases opened or closed by hand, and how one is. */
    readonly turned: Turned;
    readonly onTurn: (key: string, isOpen: boolean) => void;
  },
) {
  const { part, view, isSearch, kept, turned } = props;
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (kept) list.current?.querySelector<HTMLElement>(`[data-sentence="${CSS.escape(kept)}"] button`)?.focus();
  }, [kept]);
  return (
    <div ref={list}>
      {view.cases.map(each => {
        // A search opens and closes apart, so the cases are as they were once it is cleared.
        const key = `${isSearch ? 'search:' : ''}${part}:${each.id}`;
        const holdsKept = kept !== '' && each.lines.some(({ id }) => id === kept);
        const isOpen = turned[key] ?? (isSearch || each.isOwn || holdsKept);
        return <Case key={each.id} {...props} of={each} isOpen={isOpen} onTurn={() => props.onTurn(key, !isOpen)} />;
      })}
    </div>
  );
}

function Case(props: Doing & { readonly of: BankCase; readonly isOpen: boolean; readonly onTurn: () => void }) {
  const { of, isOpen } = props;
  return (
    <section className={css['case']}>
      <h3>
        <button type="button" className={css['head']} aria-expanded={isOpen} onClick={props.onTurn}>
          <Icon name="chevron" />
          <span>{of.name}</span>
          <span className={css['count']}>{of.lines.length}</span>
        </button>
      </h3>
      {isOpen && (
        <ul className={css['lines']}>
          {of.lines.map(line => (
            <Sentence key={line.id} {...props} line={line} />
          ))}
          {!of.lines.length && <li className={css['line']}>{LABELS.noneYet}</li>}
        </ul>
      )}
    </section>
  );
}

function Sentence({ line, onUse, onTakeOut }: Doing & { readonly line: BankLine }) {
  const { studentName } = useWriting();
  const { text, uses, fits } = line;
  const tip = fits
    ? `Puts this sentence in ${studentName}’s comment.`
    : `Puts this sentence in ${studentName}’s comment as written, as your own sentence. It may not match ${studentName}’s marks, so check it.`;
  return (
    <li className={css['line']} data-in={line.isIn || undefined} data-sentence={line.id}>
      <span className={css['text']}>{text}</span>
      {line.isYours && <Chip look="own">{line.isForAny ? LABELS.forAny : LABELS.yours}</Chip>}
      {uses > 0 && (
        <Chip title={`Used for ${uses} other ${uses === 1 ? 'student' : 'students'} in this class`}>{uses}</Chip>
      )}
      {line.isIn ? (
        <>
          <Chip look="own">{LABELS.inTheComment}</Chip>
          <button
            type="button"
            className={css['use']}
            aria-label={LABELS.takeOut}
            title={`Takes this sentence out of ${studentName}’s comment.`}
            onClick={() => onTakeOut(line)}
          >
            {LABELS.remove}
          </button>
        </>
      ) : (
        <button type="button" className={css['use']} title={tip} onClick={() => onUse(line)}>
          {LABELS.useIt}
        </button>
      )}
      {line.isYours && <DropOwn id={line.id} />}
    </li>
  );
}

/** Takes one of the teacher's own out of their bank. It is gone for good once Undo has gone. */
function DropOwn({ id }: { readonly id: string }) {
  const { say } = useWriting();
  const drop = () => {
    const dropped = dropOwn(id);
    if (dropped) say({ words: LABELS.deletedOwn, undo: dropped.undo, end: dropped.end });
  };
  return (
    <button
      type="button"
      className={css['drop']}
      aria-label={LABELS.deleteOwn}
      title={LABELS.deleteOwnTip}
      onClick={drop}
    >
      ×
    </button>
  );
}
