import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { StudentId } from '../../../data-api/ids.ts';
import { Icon } from '../../../ui/Icon.tsx';
import type { StudentChoice } from '../model/find.ts';
import { LABELS } from '../model/labels.ts';
import type { WaitingFile } from '../model/page.ts';
import { drag } from './drops.ts';
import { FindStudent } from './FindStudent.tsx';
import { Picture } from './Picture.tsx';
import { TakeOff } from './TakeOff.tsx';
import type { PagesOf } from './usePages.ts';
import css from './Waiting.module.css';

interface Props {
  readonly files: readonly WaitingFile[];
  readonly count: string;
  readonly hint: string;
  readonly students: readonly StudentChoice[];
  readonly pages: PagesOf;
  readonly onSee: (fileId: string) => void;
  readonly onPlace: (fileId: string, studentId: StudentId) => void;
  readonly onTakeOff: (fileId: string) => void;
}

/** The files no student could be found for with certainty, and those that can't be used. */
export function Waiting({ files, count, hint, students, pages, onSee, onPlace, onTakeOff }: Props) {
  const [finding, setFinding] = useState<string | null>(null);
  const part = useRef<HTMLElement>(null);
  /** Does it, then the keyboard goes to the same place in the list. */
  const then = (place: number, act: () => void) => {
    flushSync(() => {
      act();
      setFinding(null);
    });
    const left = [...(part.current?.querySelectorAll('li[data-file]') ?? [])];
    const next = left[Math.min(place, left.length - 1)]?.querySelector<HTMLElement>('[data-acts] button');
    (next ?? part.current)?.focus();
  };
  return (
    <section
      ref={part}
      className={css['waiting']}
      aria-labelledby="add-work-waiting"
      tabIndex={-1}
      // One press places one file, though the next one's button may be under it by the second click of two, or while
      // Return is held down.
      onClickCapture={event => event.detail > 1 && event.stopPropagation()}
      onKeyDownCapture={event => event.repeat && event.key === 'Enter' && event.preventDefault()}
    >
      <h2 id="add-work-waiting" className={css['title']}>
        {LABELS.waiting}
        <span className={css['count']}>{count}</span>
      </h2>
      <p className={css['hint']}>{hint}</p>
      <ul className={css['list']}>
        {files.map((file, place) => (
          <Item
            key={file.id}
            file={file}
            picture={pages.get(file.id)?.[0]?.thumb}
            onSee={() => onSee(file.id)}
            students={students}
            isFinding={finding === file.id}
            onFind={() => setFinding(file.id)}
            onClose={() => then(place, () => {})}
            onPlace={studentId => then(place, () => onPlace(file.id, studentId))}
            onTakeOff={() => then(place, () => onTakeOff(file.id))}
          />
        ))}
      </ul>
    </section>
  );
}

function Item(props: {
  readonly file: WaitingFile;
  readonly picture: Blob | undefined;
  readonly onSee: () => void;
  readonly students: readonly StudentChoice[];
  readonly isFinding: boolean;
  readonly onFind: () => void;
  readonly onClose: () => void;
  readonly onPlace: (studentId: StudentId) => void;
  readonly onTakeOff: () => void;
}) {
  const { file, isFinding, onPlace, onTakeOff } = props;
  const { id, name, pages, isRefused } = file;
  return (
    <li className={css['place']} data-file={id}>
      <div
        className={css['item']}
        data-refused={isRefused}
        draggable={!isRefused}
        onDragStart={event => drag(event, id, false)}
      >
        {!isRefused && (
          <button
            type="button"
            className={css['picture']}
            aria-label={`${LABELS.seeFull}: ${name}`}
            title={LABELS.seeFull}
            onClick={props.onSee}
          >
            <Picture of={props.picture} />
          </button>
        )}
        <div className={css['body']}>
          <p className={css['file']} title={name}>
            <b>{name}</b>
            {pages && ` · ${pages}`}
          </p>
          {file.why && <p className={css['why']}>{file.why}</p>}
          {file.note && <p className={css['note']}>{file.note}</p>}
          {isFinding ? (
            <FindStudent students={props.students} onChoose={onPlace} onClose={props.onClose} onSee={props.onSee} />
          ) : (
            <Acts file={file} onFind={props.onFind} onPlace={onPlace} onDismiss={onTakeOff} />
          )}
        </div>
        {!isRefused && <TakeOff name={name} onPress={onTakeOff} />}
      </div>
    </li>
  );
}

function Acts(props: {
  readonly file: WaitingFile;
  readonly onFind: () => void;
  readonly onPlace: (studentId: StudentId) => void;
  readonly onDismiss: () => void;
}) {
  const { isRefused, ask, offers } = props.file;
  return (
    <>
      {ask && <p className={css['ask']}>{ask}</p>}
      <div className={css['acts']} data-acts>
        {offers.map(({ key, studentId, words }) => (
          <button
            key={key}
            type="button"
            className={css['act']}
            data-main={ask !== ''}
            onClick={() => props.onPlace(studentId)}
          >
            {words}
          </button>
        ))}
        <button type="button" className={css['act']} onClick={isRefused ? props.onDismiss : props.onFind}>
          {isRefused ? LABELS.dismiss : offers.length ? LABELS.someoneElse : LABELS.chooseStudent}
          {!isRefused && !offers.length && <Icon name="chevron" />}
        </button>
      </div>
    </>
  );
}
