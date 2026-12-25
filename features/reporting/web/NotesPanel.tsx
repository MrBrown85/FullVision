import { useEffect, useRef, useState } from 'react';
import type { ObservationId } from '../../../data-api/ids.ts';
import { SearchBox } from '../../../ui/SearchBox.tsx';
import { notesSoFar, observationsOf, searchNotesOf, showingOf } from '../model/composed.ts';
import { LABELS } from '../model/labels.ts';
import type { CommentNoteFilter } from '../model/panels.ts';
import { countTypes, notesOf, notesPanel } from '../model/panels.ts';
import { NoteCard } from './NoteCard.tsx';
import css from './NotesPanel.module.css';
import { Panel } from './Panel.tsx';
import { TypeStrip } from './TypeStrip.tsx';
import { useWriting } from './writing.ts';

/** The student's observations so far this year, to read beside the comment. `at`: the one it was opened on, in full. */
export function NotesPanel(props: {
  readonly filter: CommentNoteFilter;
  readonly at: ObservationId | null;
  readonly onClose: () => void;
}) {
  const { desk, studentName } = useWriting();
  const [filter, setFilter] = useState(props.filter);
  const [search, setSearch] = useState('');
  const panel = notesPanel(desk, filter, search);
  const { all, shown } = panel;
  const list = useRef<HTMLDivElement>(null);
  const { at } = props;
  useEffect(() => {
    const card = at && list.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(at)}"] article`);
    if (!card) return;
    card.scrollIntoView({ block: 'center' });
    card.focus({ preventScroll: true });
  }, [at]);
  const showAll = () => {
    setFilter('all');
    setSearch('');
  };
  const isNarrowed = filter !== 'all' || search.trim() !== '';
  return (
    <Panel
      title={observationsOf(studentName)}
      about={notesSoFar(all)}
      closeName={LABELS.closePanel}
      keepsFocus={at !== null}
      onClose={props.onClose}
    >
      <TypeStrip label={LABELS.showByType} counts={countTypes(notesOf(desk))} chosen={filter} onChoose={setFilter} />
      <div className={css['search']}>
        <SearchBox
          label={searchNotesOf(studentName)}
          placeholder={LABELS.searchNotes}
          clearLabel={LABELS.clearSearch}
          text={search}
          onType={setSearch}
        />
        <span role="status">{isNarrowed && showingOf(shown, all)}</span>
      </div>
      <div ref={list}>
        <Months panel={panel} at={at} name={studentName} />
        {!shown && <NoMatch onAll={showAll} />}
      </div>
    </Panel>
  );
}

/** By month, the newest first, with a line where the last report ended. */
function Months(props: {
  readonly panel: ReturnType<typeof notesPanel>;
  readonly at: ObservationId | null;
  readonly name: string;
}) {
  const { months, reportLine } = props.panel;
  return (
    <>
      {months.map(month => (
        <section key={month.id} className={css['month']}>
          <h3 className={css['name']}>
            {month.name} <span>{month.count}</span>
          </h3>
          {month.notes.map(note => (
            <div key={note.id} data-id={note.id}>
              {reportLine?.before === note.id && <p className={css['report']}>{reportLine.words}</p>}
              <NoteCard note={note} name={props.name} lines={4} isWhole={note.id === props.at} />
            </div>
          ))}
        </section>
      ))}
    </>
  );
}

const NoMatch = ({ onAll }: { readonly onAll: () => void }) => (
  <p>
    {LABELS.noMatch}{' '}
    <button type="button" className={css['all']} onClick={onAll}>
      {LABELS.showAll}
    </button>
  </p>
);
