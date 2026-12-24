import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import type { Cell } from '../../../data-api/marks.ts';
import { lookForHandIns } from '../../../data-api/studentWork.ts';
import { LABELS } from '../model/labels.ts';
import type { GraderWorkSide } from '../model/studentWork.ts';
import { fadeIn } from './motion.ts';
import type { Pictures } from './pictures.ts';
import { Said } from './Said.tsx';
import css from './StudentWork.module.css';
import { Writing } from './Writing.tsx';

interface StudentWorkProps {
  readonly cell: Cell;
  readonly work: GraderWorkSide;
  readonly pictures: Pictures;
}

/** What the student handed in, every page one under another at the width there is. Made afresh for each student, so it
    opens at its top. */
export function StudentWork({ cell, work, pictures }: StudentWorkProps) {
  const pane = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (pane.current) fadeIn(pane.current);
  }, []);
  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- it scrolls, and the keyboard has to reach it
    <section ref={pane} className={css['pane']} aria-label={LABELS.studentWork} tabIndex={0}>
      {work.said && (
        <Said words={work.said} onAgain={work.offersAgain ? () => lookForHandIns(cell.classId) : undefined} />
      )}
      {work.writings.map(({ id, by }) => (
        <Writing key={id} cell={cell} id={id} by={by} />
      ))}
      {work.pages.map(page => (
        <Page key={page.id} cell={cell} page={page} pictures={pictures} />
      ))}
      {work.note && (
        <div className={css['note']}>
          <h3 className={css['noteTitle']}>{work.note.title}</h3>
          <p className={css['noteText']}>{work.note.text}</p>
        </div>
      )}
    </section>
  );
}

/** Where it was opened with room for work, and the class's list then had none to show. */
export const NoWork = ({ words }: { readonly words: string }) => (
  <div className={css['pane']}>{words && <Said words={words} />}</div>
);

interface PageProps {
  readonly cell: Cell;
  readonly page: GraderWorkSide['pages'][number];
  readonly pictures: Pictures;
}

/** One page: the small picture until the whole one is here, and a grey sheet until either is. */
function Page({ cell, page, pictures }: PageProps) {
  const { classId, assessmentId, studentId } = cell;
  const { id } = page;
  const whole = useSyncExternalStore(pictures.onChange, () => pictures.read(cell, id, 'page'));
  const small = useSyncExternalStore(pictures.onChange, () => pictures.read(cell, id, 'thumb'));
  useEffect(() => {
    const own = { classId, assessmentId, studentId };
    const hides = [pictures.show(own, id, 'page')];
    if (pictures.read(own, id, 'page').state !== 'here') hides.push(pictures.show(own, id, 'thumb'));
    return () => hides.forEach(hide => hide());
  }, [pictures, classId, assessmentId, studentId, id]);
  const size = whole.state === 'here' ? 'page' : 'thumb';
  const { address } = whole.state === 'here' ? whole : small;
  return (
    <figure className={css['sheet']} style={{ aspectRatio: page.shape }} aria-label={page.name}>
      {address && (
        <img
          src={address}
          alt={page.name}
          className={css['picture']}
          onError={() => pictures.broke(cell, id, size)}
          draggable={false}
        />
      )}
      {whole.state === 'failed' && <Said words={LABELS.pageFailed} onAgain={() => pictures.ask(cell, id, 'page')} />}
    </figure>
  );
}
