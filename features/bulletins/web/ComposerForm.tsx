import { useId } from 'react';
import { REACTIONS } from '../../../data-api/bulletinSeen.ts';
import { letGoOfFiles } from '../../../data-api/bulletinFiles.ts';
import { Field } from '../../../ui/Field.tsx';
import { Labelled } from '../../../ui/Labelled.tsx';
import { Picker } from '../../../ui/Picker.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import { SwitchRow } from '../../../ui/SwitchRow.tsx';
import type { Box, BoxShown } from '../model/box.ts';
import { withWords } from '../model/box.ts';
import { LABELS } from '../model/labels.ts';
import css from './Composer.module.css';

interface Props {
  readonly box: Box;
  readonly shown: BoxShown;
  readonly onChange: (change: (box: Box) => Box) => void;
  readonly onFile: () => void;
  readonly onLink: () => void;
  /** A file was taken out, and the × that had the keyboard with it. */
  readonly onRemoved: () => void;
  readonly onCancel: () => void;
  readonly onSend: () => void;
}

const KINDS = [
  { id: 'announcement', name: LABELS.announcement },
  { id: 'reminder', name: LABELS.reminder },
] as const;

/** All of a bulletin, to write or to change. */
export function ComposerForm(props: Props) {
  const { box, shown, onChange } = props;
  const { words } = box;
  const set = (more: Partial<Box['words']>) => onChange(now => withWords(now, more));
  const problem = useId();
  const says = box.note || shown.problem;
  return (
    <form
      className={css['box']}
      aria-label={box.editing ? LABELS.edit : `${LABELS.writeTo} ${shown.className}`}
      onSubmit={event => {
        event.preventDefault();
        props.onSend();
      }}
    >
      <fieldset className={css['set']} disabled={box.isBusy}>
        <Segments
          label={LABELS.kind}
          kind="toggles"
          segments={KINDS}
          chosen={words.kind}
          onChoose={kind => set({ kind })}
          isOff={box.isBusy}
        />
        <Words {...props} saidBy={says ? problem : undefined} set={set} />
        {words.kind === 'reminder' && <ReminderRow words={words} shown={shown} set={set} />}
        {words.hasLink && <LinkRow words={words} set={set} />}
        <Files {...props} />
        <p id={problem} role="status" className={css['problem']}>
          {says}
        </p>
        <SwitchRow
          label={LABELS.letReact}
          hint={words.reactionsOn && REACTIONS.join(' ')}
          isOn={words.reactionsOn}
          onChange={reactionsOn => set({ reactionsOn })}
        />
        <Buttons {...props} />
      </fieldset>
    </form>
  );
}

function Words(props: Pick<Props, 'box' | 'shown'> & Pick<RowProps, 'set'> & { readonly saidBy: string | undefined }) {
  const { shown, set } = props;
  return (
    <>
      <textarea
        rows={3}
        className={css['words']}
        aria-label={LABELS.words}
        aria-describedby={props.saidBy}
        placeholder={`${LABELS.writeTo} ${shown.className}`}
        value={props.box.words.text}
        onChange={event => set({ text: event.target.value })}
      />
      {shown.count && (
        <span className={css['count']} data-over={shown.isOver || undefined}>
          {shown.count}
        </span>
      )}
    </>
  );
}

interface RowProps {
  readonly words: Box['words'];
  readonly set: (more: Partial<Box['words']>) => void;
}

function ReminderRow({ words, shown, set }: RowProps & Pick<Props, 'shown'>) {
  const work = shown.work.some(({ id }) => id === words.workId) ? words.workId : null;
  return (
    <div className={css['pair']}>
      {shown.hasLastDay && (
        <Field label={LABELS.until} type="date" isOptional text={words.until} onType={until => set({ until })} />
      )}
      <Labelled label={LABELS.linkTo}>
        {said => (
          <Picker
            {...said}
            label={LABELS.linkTo}
            choices={shown.work}
            chosen={work ?? 'none'}
            onChoose={id => set({ workId: id === 'none' ? null : id })}
          />
        )}
      </Labelled>
    </div>
  );
}

const LinkRow = ({ words, set }: RowProps) => (
  <div className={css['pair']} data-part="link">
    <Field
      label={LABELS.linkAddress}
      placeholder="https://"
      isOptional
      text={words.link}
      onType={link => set({ link })}
    />
    <Field
      label={`${LABELS.linkName} (Optional)`}
      isOptional
      text={words.linkName}
      onType={linkName => set({ linkName })}
    />
  </div>
);

/** A chip for each file, those it already has and the new ones, and one for each still being made into pages. */
function Files({ box, shown, onChange, onRemoved }: Props) {
  if (!shown.files.length && !box.making) return null;
  const remove = ({ key, id }: BoxShown['files'][number]) => {
    letGoOfFiles(box.files.filter(file => file.key === key));
    onChange(now => ({
      ...now,
      note: '',
      files: now.files.filter(file => file.key !== key),
      removed: id ? [...now.removed, id] : now.removed,
    }));
    onRemoved();
  };
  return (
    <>
      <ul className={css['files']}>
        {shown.files.map(file => (
          <li key={file.key}>
            <span className={css['name']}>{file.name}</span>
            <span className={css['pages']}>{file.pages}</span>
            <button
              type="button"
              className={css['remove']}
              aria-label={`${LABELS.remove} ${file.name}`}
              onClick={() => remove(file)}
            >
              {LABELS.remove}
            </button>
          </li>
        ))}
        {box.making > 0 && <li>{LABELS.reading}</li>}
      </ul>
      {shown.hasNewPhoto && <p className={css['hint']}>{LABELS.faces}</p>}
    </>
  );
}

function Buttons({ box, shown, onFile, onLink, onCancel }: Props) {
  const does = box.editing ? LABELS.save : box.isBusy ? LABELS.posting : LABELS.post;
  return (
    <div className={css['buttons']}>
      <button type="button" data-part="file" className={css['tinted']} onClick={onFile}>
        {LABELS.addFile}
      </button>
      {!box.words.hasLink && (
        <button type="button" className={css['tinted']} onClick={onLink}>
          {LABELS.addLink}
        </button>
      )}
      <button type="button" className={css['cancel']} onClick={onCancel}>
        {LABELS.cancel}
      </button>
      <button type="submit" className={css['post']} disabled={!shown.canPost}>
        {does}
      </button>
    </div>
  );
}
