import type { ClipboardEvent, DragEvent, Ref } from 'react';
import { useRef, useState } from 'react';
import type { AssessmentId, PictureId } from '../../../../data-api/ids.ts';
import type { MadePicture } from '../../../../data-api/quizMade.ts';
import { choosePicture, PICTURE_FILES } from '../../../../data-api/quizPictures.ts';
import { Icon } from '../../../../ui/Icon.tsx';
import { MOST } from '../../model/kinds.ts';
import { LABELS } from '../../model/labels.ts';
import links from '../Links.module.css';
import { Picture } from '../Picture.tsx';
import css from './parts.module.css';
import type { EditorOf } from './parts.tsx';
import { Problem } from './parts.tsx';

const pictureIn = (data: DataTransfer): File | undefined => {
  const files = [...data.files];
  return files.find(({ type, name }) => type.startsWith('image/') || /\.hei[cf]$/i.test(name)) ?? files[0];
};

/** Makes a file ready, and says why where it can't be. */
function useTaking(onTaken: (id: PictureId) => void) {
  const [refused, setRefused] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const take = async (file: File | undefined) => {
    if (!file || isBusy) return;
    setIsBusy(true);
    const { id, refused: why } = await choosePicture(file);
    setIsBusy(false);
    setRefused(why);
    if (id) onTaken(id);
  };
  return { refused, isBusy, takeNow: (file: File | undefined) => void take(file).catch(reportError) };
}

const dropsOn = (take: (file: File | undefined) => void) => ({
  onPaste: (event: ClipboardEvent) => {
    const file = pictureIn(event.clipboardData);
    if (!file) return; // words, for the description
    event.preventDefault();
    take(file);
  },
  onDragOver: (event: DragEvent) => event.preventDefault(),
  onDrop: (event: DragEvent) => {
    event.preventDefault();
    take(pictureIn(event.dataTransfer));
  },
});

/** The picture on a question, or a place to paste, drop or choose one. */
export function PictureEdit(
  props: EditorOf & { readonly assessmentId: AssessmentId | null; readonly onCancel: () => void },
) {
  const { question, onChange } = props;
  const { picture } = question;
  const input = useRef<HTMLInputElement>(null);
  const change = (to: MadePicture) => onChange({ ...question, picture: to });
  // A new picture needs words of its own.
  const { refused, isBusy, takeNow } = useTaking(id => change({ id, description: '' }));
  const choose = (words: string) => (
    <button
      type="button"
      className={links['button']}
      // oxlint-disable-next-line jsx-a11y/no-autofocus -- Add Picture was just pressed
      autoFocus={!picture}
      disabled={isBusy}
      onClick={() => input.current?.click()}
    >
      <Icon name="photo" />
      {words}
    </button>
  );
  return (
    <div role="group" aria-label={LABELS.addPicture} className={css['drop']} aria-busy={isBusy} {...dropsOn(takeNow)}>
      {picture ? <Described {...props} picture={picture} onDescribe={change} /> : <p>{LABELS.dropPicture}</p>}
      <div className={css['fields']}>
        {choose(picture ? LABELS.replacePicture : LABELS.choosePicture)}
        <button type="button" className={links['button']} onClick={props.onCancel}>
          <Icon name="close" />
          {picture ? LABELS.removePicture : LABELS.cancelPicture}
        </button>
      </div>
      <FileBox ref={input} onPick={takeNow} />
      <Problem>{refused}</Problem>
    </div>
  );
}

/** The picture with its words for a screen reader. */
function Described(
  props: EditorOf & {
    readonly assessmentId: AssessmentId | null;
    readonly picture: MadePicture;
    readonly onDescribe: (to: MadePicture) => void;
  },
) {
  const { on, picture, assessmentId } = props;
  const { id, description } = picture;
  const isNeeded = description !== null && !description.trim();
  return (
    <>
      <Picture key={id} classId={on.classId} assessmentId={assessmentId} id={id} description={description ?? ''} />
      <label className={css['stack']}>
        <span className={css['label']}>{LABELS.description}</span>
        <textarea
          key={id}
          rows={2}
          className={css['input']}
          aria-invalid={isNeeded}
          maxLength={MOST.description}
          // oxlint-disable-next-line jsx-a11y/no-autofocus -- a picture just chosen needs its words
          autoFocus={description === ''}
          value={description ?? ''}
          onChange={({ target }) => props.onDescribe({ id, description: target.value })}
        />
      </label>
      {isNeeded && <span className={css['chip']}>{LABELS.descriptionNeeded}</span>}
    </>
  );
}

const FileBox = (props: { readonly ref: Ref<HTMLInputElement>; readonly onPick: (file: File | undefined) => void }) => (
  <input
    ref={props.ref}
    type="file"
    hidden
    accept={PICTURE_FILES}
    onChange={({ target }) => {
      props.onPick(target.files?.[0]);
      target.value = '';
    }}
  />
);
