import { LABELS } from '../model/labels.ts';
import { countTypes, notesOf } from '../model/panels.ts';
import { NoteCard } from './NoteCard.tsx';
import css from './ObservationsPart.module.css';
import type { PanelAsk } from './panel.ts';
import { TypeStrip } from './TypeStrip.tsx';
import { useWriting } from './writing.ts';

/** How many show in the box. */
const RECENT = 3;

/** The newest observations, for the teacher's eyes: nothing here changes one, and none goes in the comment. */
export function ObservationsPart({ onPanel }: { readonly onPanel: (ask: PanelAsk, opener: HTMLElement) => void }) {
  const { desk, studentName } = useWriting();
  const notes = notesOf(desk);
  if (!notes.length) {
    const { obj } = desk.facts.pronouns;
    return (
      <p className={css['none']}>
        {`No observations for ${studentName} yet. Observations you record for ${obj} this year show here.`}
      </p>
    );
  }
  return (
    <div className={css['part']}>
      <TypeStrip
        label={LABELS.openByType}
        counts={countTypes(notes)}
        onChoose={(filter, opener) => onPanel({ kind: 'notes', filter, at: null }, opener)}
      />
      {notes.slice(0, RECENT).map(note => (
        <NoteCard
          key={note.id}
          note={note}
          name={studentName}
          lines={2}
          onOpen={opener => onPanel({ kind: 'notes', filter: 'all', at: note.id }, opener)}
        />
      ))}
      <button
        type="button"
        className={css['all']}
        onClick={event => onPanel({ kind: 'notes', filter: 'all', at: null }, event.currentTarget)}
      >
        {`${LABELS.viewAll} ${notes.length}`}
      </button>
    </div>
  );
}
