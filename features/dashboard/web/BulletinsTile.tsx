import type { RefObject } from 'react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { openBulletinPhoto } from '../../../data-api/bulletinPictures.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { Icon } from '../../../ui/Icon.tsx';
import type { BulletinNote, BulletinsTile as Tile } from '../model/bulletins.ts';
import { LABELS } from '../model/labels.ts';
import type { BulletinsShape } from '../model/rowFit.ts';
import { noteColumns, noteHeights } from '../model/rowFit.ts';
import css from './BulletinsTile.module.css';
import type { Ways } from './Dashboard.tsx';

interface Props {
  readonly classId: ClassId;
  readonly tile: Tile;
  readonly shape: BulletinsShape;
  readonly room: { readonly across: number; readonly height: number; readonly isStacked: boolean };
  readonly ways: Ways;
}

/** The class's bulletins, as pinned notes where there is room for them, else as rows. One strip with nothing posted. */
export function BulletinsTile(props: Props) {
  const { tile, shape, room, ways } = props;
  if (shape === 'strip') return <Strip {...props} />;
  const isNotes = shape === 'notes';
  const columns = room.isStacked ? (room.across < 860 ? 2 : 3) : noteColumns(room.across);
  const shown = isNotes ? tile.notes.slice(0, columns) : tile.notes.slice(0, Math.floor((room.height - 74) / 40));
  const more = tile.notes.length - shown.length;
  return (
    <section className={css['tile']} data-shape={shape} aria-labelledby="dashboard-bulletins">
      <div className={css['head']}>
        <h2 id="dashboard-bulletins">{LABELS.bulletins}</h2>
        {isNotes && !room.isStacked && more > 0 && <span className={css['more']}>+ {more} More</span>}
        {(!isNotes || tile.needsLook) && <span className={css['reach']}>{tile.reach}</span>}
        <span className={css['ways']}>
          {!isNotes && <a href={ways.bulletins({ write: '1' })}>{LABELS.writeBulletin}</a>}
          <a href={ways.bulletins({})}>{LABELS.openBulletins}</a>
        </span>
      </div>
      {isNotes ? (
        <Notes {...props} notes={shown} columns={columns} />
      ) : (
        <ol className={css['rows']}>
          {shown.map(note => (
            <li key={note.id} className={css['row']} data-new={note.isNew || undefined}>
              <Said note={note} ways={ways} />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

const Strip = ({ tile, ways }: Props) => (
  <section className={css['strip']} aria-labelledby="dashboard-bulletins">
    <h2 id="dashboard-bulletins">{LABELS.bulletins}</h2>
    <span className={css['say']}>
      {tile.state === 'off' ? (
        <>
          {LABELS.pageOff} <a href={ways.studentPageSettings}>{LABELS.toClassSettings}</a>
        </>
      ) : (
        LABELS.nothingPosted
      )}
    </span>
    <span className={css['ways']}>
      <a className={css['write']} href={ways.bulletins({ write: '1' })}>
        {LABELS.writeBulletin}
      </a>
      <a href={ways.bulletins({})}>{LABELS.openBulletins}</a>
    </span>
  </section>
);

/** Its kind, its words, who has seen it and when: the order the keyboard and a screen reader take them in too. */
function Said({ note, ways, photo }: { readonly note: BulletinNote; readonly ways: Ways; readonly photo?: string }) {
  const { id, isReminder, kind, until, seen, isPosted } = note;
  return (
    <>
      <span className={css['kind']} data-kind={photo ? 'photo' : isReminder ? 'reminder' : kind}>
        {isReminder && <Icon name="pin" />}
        {kind}
        {until && <span className={css['until']}> · {until}</span>}
      </span>
      <a className={css['words']} href={ways.bulletins({ open: id })} aria-label={note.spoken}>
        {photo ? <img src={photo} alt="" /> : note.words}
      </a>
      {isPosted ? (
        <a className={css['seen']} href={ways.bulletins({ seen: id })}>
          {seen}
        </a>
      ) : (
        <span className={css['seen']}>{seen}</span>
      )}
      <span className={css['time']}>{note.time}</span>
    </>
  );
}

/** Paper pinned up in columns, then a blank sheet to write on while there is a place for it. */
function Notes(props: Props & { readonly notes: readonly BulletinNote[]; readonly columns: number }) {
  const { classId, notes, columns, room, ways } = props;
  const list = useRef<HTMLOListElement>(null);
  const hasBlank = room.isStacked || notes.length < columns;
  const parts = room.isStacked ? columns : Math.min(columns, notes.length + 1);
  const width = Math.min(420, Math.trunc(((room.across - (parts - 1) * 16) / parts) * 100) / 100);
  useGrown(list, room, notes);
  const template = room.isStacked
    ? `repeat(${columns}, minmax(0, 1fr)) minmax(0, ${columns === 2 ? 0.5 : 0.42}fr)`
    : hasBlank
      ? `repeat(${notes.length + 1}, ${width}px)`
      : `repeat(${columns}, minmax(0, 1fr))`;
  return (
    <ol ref={list} className={css['notes']} style={{ gridTemplateColumns: template }}>
      {notes.map(note => (
        <Note key={note.id} classId={classId} note={note} ways={ways} />
      ))}
      {hasBlank && (
        <li className={css['blank']}>
          <a href={ways.bulletins({ write: '1' })}>
            <span aria-hidden="true">+</span>
            {LABELS.writeBulletin}
          </a>
        </li>
      )}
    </ol>
  );
}

function Note({ classId, note, ways }: { classId: ClassId; note: BulletinNote; ways: Ways }) {
  const photo = usePhoto(classId, note);
  return (
    <li className={css['note']} data-reminder={note.isReminder || undefined} data-new={note.isNew || undefined}>
      <Said note={note} ways={ways} {...(photo && { photo })} />
    </li>
  );
}

function usePhoto(classId: ClassId, { id, isPhoto }: BulletinNote): string | null {
  const [photo, setPhoto] = useState<string | null>(null);
  useEffect(() => {
    let isHere = true;
    if (isPhoto)
      openBulletinPhoto(classId, id)
        .then(address => isHere && setPhoto(address))
        .catch(reportError);
    return () => {
      isHere = false;
    };
  }, [classId, id, isPhoto]);
  return photo;
}

/** The notes share one height: the usual, or as much more as the longest message needs, up to the tile's room. Where the
 * tiles are one under another, each has its own. */
function useGrown(list: RefObject<HTMLOListElement | null>, room: Props['room'], notes: readonly BulletinNote[]) {
  const { height, isStacked } = room;
  useLayoutEffect(() => {
    const box = list.current;
    if (!box) return;
    const { usual, most } = noteHeights(height);
    box.style.setProperty('--note', 'auto');
    for (const each of ['--lines', '--fewer']) box.style.setProperty(each, isStacked ? '4' : 'none');
    if (isStacked) return;
    const papers = [...box.children].filter(child => child instanceof HTMLElement && !child.querySelector('img'));
    const needed = Math.max(0, ...papers.map(paper => (paper instanceof HTMLElement ? paper.offsetHeight : 0)));
    const own = Math.max(0, Math.min(most, Math.max(usual, Math.ceil(needed / 4) * 4)));
    box.style.setProperty('--note', `${own}px`);
    const lines = Math.trunc((own - 56) / 20);
    box.style.setProperty('--lines', String(Math.max(1, lines)));
    // A reminder has its name over its words.
    box.style.setProperty('--fewer', String(Math.max(1, lines - 1)));
  }, [list, height, isStacked, notes]);
}
