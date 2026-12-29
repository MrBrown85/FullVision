import type { KeyboardEvent } from 'react';
import { useEffect, useId, useRef, useState } from 'react';
import type { Handout } from '../../../data-api/handouts.ts';
import { lookForHandouts, offersHandouts, readFiles } from '../../../data-api/handouts.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import button from '../../../ui/Button.module.css';
import { Field } from '../../../ui/Field.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { LABELS as SHARED } from '../../../ui/labels.ts';
import type { HandoutsDraft } from '../model/handouts.ts';
import { handoutWords, linkProblem, withLink } from '../model/handouts.ts';
import { LABELS } from '../model/labels.ts';
import css from './Handouts.module.css';
import type { Form } from './useNewAssessment.tsx';

const TAKES = 'application/pdf,.pdf,text/html,.html,.htm,text/plain,.txt,application/epub+zip,.epub,image/*';

type SetHandouts = (change: (handouts: HandoutsDraft) => HandoutsDraft) => void;

/** What students open from the assessment. Nothing is kept until it is saved. */
export function Handouts({ form }: { readonly form: Form }) {
  const { classId } = form;
  const isOffered = useDoor(() => offersHandouts(classId));
  const id = useId();
  const [words, setWords] = useState('');
  const { handouts } = form.draft;
  const set: SetHandouts = change => form.change(now => ({ handouts: change(now.handouts) }));
  useEffect(() => lookForHandouts(classId), [classId]);
  if (!isOffered) return null;
  const read = (files: readonly File[]) => {
    if (!files.length) return;
    set(now => ({ ...now, isReading: true }));
    setWords(files.length > 1 ? LABELS.readingFiles : LABELS.readingFile);
    readFiles(files)
      .then(found => {
        set(now => ({ ...now, isReading: false, list: [...now.list, ...found.handouts] }));
        setWords(found.words);
      })
      .catch((error: unknown) => {
        set(now => ({ ...now, isReading: false }));
        setWords('');
        reportError(error);
      });
  };
  return (
    <div className={css['handouts']} role="group" aria-labelledby={id}>
      <span id={id} className={css['label']}>
        {LABELS.handouts}
      </span>
      <List handouts={handouts.list} onRemove={key => set(now => without(now, key))} />
      {handouts.link && <LinkRow handouts={handouts} set={set} onSay={setWords} />}
      <Adds
        handouts={handouts}
        onFiles={read}
        onLink={() => set(now => ({ ...now, link: { address: '', name: '' } }))}
      />
      <p role="status" className={css['words']}>
        {form.problemAt('handouts') ?? words}
      </p>
    </div>
  );
}

const without = (handouts: HandoutsDraft, key: string): HandoutsDraft => ({
  ...handouts,
  list: handouts.list.filter(one => one.key !== key),
});

function List(props: { readonly handouts: readonly Handout[]; readonly onRemove: (key: string) => void }) {
  const { handouts, onRemove } = props;
  const list = useRef<HTMLUListElement>(null);
  const [wereThere] = useState(() => handouts.map(({ key }) => key));
  const remove = (key: string, at: number) => {
    // The keyboard goes to the next one's Remove, or the one before.
    const buttons = [...(list.current?.querySelectorAll('button') ?? [])];
    (buttons[at + 1] ?? buttons[at - 1])?.focus();
    onRemove(key);
  };
  if (!handouts.length) return null;
  return (
    <ul ref={list} className={css['list']}>
      {handouts.map((handout, at) => (
        <li key={handout.key} data-fresh={!wereThere.includes(handout.key) || undefined}>
          <Icon name={handout.kind === 'link' ? 'link' : 'file'} />
          <span className={css['name']} title={handout.url || undefined}>
            {handout.title} <span>{handoutWords(handout)}</span>
          </span>
          <button
            type="button"
            aria-label={`${SHARED.remove} ${handout.title}`}
            onClick={() => remove(handout.key, at)}
          >
            <Icon name="close" />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Enter adds the link, and Escape closes the row, not the form. */
function LinkRow(props: {
  readonly handouts: HandoutsDraft;
  readonly set: SetHandouts;
  readonly onSay: (words: string) => void;
}) {
  const { handouts, set, onSay } = props;
  const link = handouts.link ?? { address: '', name: '' };
  const type = (change: Partial<typeof link>) => set(now => ({ ...now, link: { ...link, ...change } }));
  const close = () => {
    onSay('');
    set(now => ({ ...now, link: null }));
  };
  const add = () => {
    const problem = linkProblem(handouts);
    onSay(problem);
    if (!problem) set(withLink);
  };
  const press = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing || event.metaKey || event.ctrlKey) return;
    if (event.key !== 'Enter' && event.key !== 'Escape') return;
    if (event.target instanceof HTMLButtonElement && event.key === 'Enter') return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Enter') add();
    else close();
  };
  return (
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- its boxes' keys, heard once for both
    <div className={css['link']} onKeyDown={press}>
      <Field
        label={LABELS.address}
        placeholder={LABELS.pasteAddress}
        isFirst
        text={link.address}
        onType={address => type({ address })}
      />
      <Field label={LABELS.linkName} isOptional maxLength={200} text={link.name} onType={name => type({ name })} />
      <button type="button" className={button['main']} onClick={add}>
        {LABELS.addLink}
      </button>
      <button type="button" className={button['outline']} onClick={close}>
        {SHARED.cancel}
      </button>
    </div>
  );
}

function Adds(props: {
  readonly handouts: HandoutsDraft;
  readonly onFiles: (files: readonly File[]) => void;
  readonly onLink: () => void;
}) {
  const { handouts, onFiles, onLink } = props;
  const picker = useRef<HTMLInputElement>(null);
  return (
    <div className={css['adds']}>
      <button type="button" disabled={handouts.isReading} onClick={() => picker.current?.click()}>
        {LABELS.addFile}
      </button>
      <button type="button" aria-expanded={handouts.link !== null} onClick={onLink} disabled={handouts.link !== null}>
        {LABELS.addALink}
      </button>
      <span className={css['words']}>{LABELS.aboutFiles}</span>
      <input
        ref={picker}
        type="file"
        multiple
        hidden
        aria-label={LABELS.addFile}
        accept={TAKES}
        onChange={event => {
          onFiles([...(event.target.files ?? [])]);
          event.target.value = ''; // the same file can be picked again
        }}
      />
    </div>
  );
}
