import { useEffect, useState } from 'react';
import type { HandInId } from '../../../../data-api/ids.ts';
import type { Cell } from '../../../../data-api/marks.ts';
import { hasWordFile, openFile } from '../../../../data-api/workFiles.ts';
import { Icon } from '../../../../ui/Icon.tsx';
import { LABELS } from '../../model/labels.ts';
import type { GraderWorkSide } from '../../model/studentWork.ts';
import { Drawn } from '../Drawn.tsx';
import css from './Files.module.css';

/** How long a file held in the page is kept for its download to begin, in milliseconds. */
const HELD = 60_000;

/** Saves a file to the device. It is never shown. False when it can't be had. */
async function save(cell: Cell, id: HandInId): Promise<boolean> {
  const file = await openFile(cell.classId, id);
  if (!file) return false;
  const link = document.createElement('a');
  link.href = file.address;
  link.download = file.name;
  link.rel = 'noopener';
  link.click();
  if (file.isHere) setTimeout(() => URL.revokeObjectURL(file.address), HELD);
  return true;
}

/** A button that saves a file, and says so when it can't. */
function Download(props: {
  readonly cell: Cell;
  readonly id: HandInId;
  readonly words: string;
  readonly failed: string;
  readonly look: 'main' | 'small';
}) {
  const [state, setState] = useState<'rests' | 'opening' | 'failed'>('rests');
  const press = () => {
    setState('opening');
    save(props.cell, props.id).then(
      isSaved => setState(isSaved ? 'rests' : 'failed'),
      () => setState('failed'),
    );
  };
  return (
    <button type="button" className={css[props.look]} disabled={state === 'opening'} onClick={press}>
      <Drawn name="download" />
      {state === 'failed' ? props.failed : props.words}
    </button>
  );
}

/** The Word file a writing came from, where it is kept. */
export function WordFile({ cell, id }: { readonly cell: Cell; readonly id: HandInId }) {
  const [isKept, setKept] = useState(false);
  const { classId, assessmentId, studentId } = cell;
  useEffect(() => {
    let isLeft = false;
    hasWordFile({ classId, assessmentId, studentId }, id).then(
      has => !isLeft && setKept(has),
      () => undefined,
    );
    return () => {
      isLeft = true;
    };
  }, [classId, assessmentId, studentId, id]);
  return isKept && <Download cell={cell} id={id} words={LABELS.downloadWord} failed={LABELS.wordFailed} look="small" />;
}

/** Files read in their own apps, and links the teacher added. */
export const Files = ({ cell, work }: { readonly cell: Cell; readonly work: GraderWorkSide }) => (
  <>
    {work.files.map(({ id, what, line, button }) => (
      <section key={id} aria-label={what} className={css['card']}>
        <h3 className={css['title']}>
          <Drawn name="file" size={18} />
          {what}
        </h3>
        <p className={css['line']}>{line}</p>
        <Download cell={cell} id={id} words={button} failed={LABELS.fileFailed} look="main" />
      </section>
    ))}
    {work.links.length > 0 && (
      <div className={css['card']}>
        <h3 className={css['title']}>{work.links.length === 1 ? LABELS.sentLink : LABELS.links}</h3>
        <ul>
          {work.links.map(({ name, address, site }) => (
            <li key={address}>
              <a href={address} target="_blank" rel="noopener noreferrer" title={address} className={css['link']}>
                <Icon name="link" />
                <span>{name}</span>
                <small>{site}</small>
              </a>
            </li>
          ))}
        </ul>
      </div>
    )}
  </>
);
