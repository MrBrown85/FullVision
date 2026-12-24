import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { askForOlder } from '../../../data-api/classObservations.ts';
import type { ObservationId } from '../../../data-api/ids.ts';
import { observationIdNow, toObservationId } from '../../../data-api/ids.ts';
import { useCalm } from '../../../data-api/useCalm.ts';
import { Icon } from '../../../ui/Icon.tsx';
import { SearchBox } from '../../../ui/SearchBox.tsx';
import { LABELS } from '../model/labels.ts';
import type { NotesTab } from '../model/notes.ts';
import { readNotesTab, showing } from '../model/notes.ts';
import css from './Notes.module.css';
import { ShowChips } from './ShowChips.tsx';
import { Timeline } from './Timeline.tsx';
import type { NotesView } from './useNotesView.ts';
import { useWays } from './ways.ts';

/** What the teacher has noticed about the student: the box to add to it, the year at a glance, then each note. */
export function Notes({ view, asked }: { readonly view: NotesView; readonly asked: string }) {
  const { classId, studentId, isWhole, noteBox } = useWays();
  const { type, line, search } = view.asks;
  const tab = useCalm(() =>
    readNotesTab(classId, studentId, type, line, search, isWhole ? 'whole' : '', ...view.uncovered),
  );
  useEffect(() => {
    if (isWhole) askForOlder(classId);
  }, [classId, isWhole]);
  const list = useRef<HTMLDivElement>(null);
  const { found, show } = useFound(view, tab, list, asked);
  return (
    <div className={css['notes']}>
      <h2>{LABELS.observations}</h2>
      {noteBox(null)}
      <Timeline timeline={tab.timeline} onNote={show} />
      <Seen tab={tab} view={view} />
      <Bar tab={tab} view={view} />
      <div ref={list} className={css['list']}>
        {tab.months.map(({ name, notes }) => (
          <Month key={name} name={name} notes={notes} view={view} found={found} />
        ))}
        {tab.empty && (
          <p className={css['empty']}>
            {tab.empty}{' '}
            {tab.canShowAll && (
              <button type="button" className={css['link']} onClick={() => view.ask({ type: 'all', line: '' })}>
                {LABELS.showAllNotes}
              </button>
            )}
          </p>
        )}
      </div>
      <p className={css['foot']}>
        <Icon name="lock" /> {LABELS.notesFoot}
      </p>
    </div>
  );
}

/** Goes to a note, clearing whatever hides it, and highlights it a moment: one pressed on the timeline, or the one a link
 * names, once it is here. */
function useFound(view: NotesView, tab: NotesTab, list: { readonly current: HTMLElement | null }, asked: string) {
  const { classId } = useWays();
  const [found, setFound] = useState<ObservationId | null>(null);
  const show = (id: ObservationId) => {
    flushSync(() => {
      view.ask(showing(classId, id, view.asks, tab));
      setFound(id);
    });
    const card = list.current?.querySelector(`[data-note="${CSS.escape(id)}"]`);
    card?.scrollIntoView({ block: 'center' });
    card?.querySelector<HTMLElement>('article')?.focus({ preventScroll: true });
  };
  useEffect(() => {
    if (!found) return undefined;
    const timer = setTimeout(() => setFound(null), 2000);
    return () => clearTimeout(timer);
  }, [found]);
  const wanted = asked ? observationIdNow(toObservationId(asked)) : null;
  const isHere = tab.timeline?.marks.some(({ id }) => id === wanted) ?? false;
  const reveal = useEffectEvent(() => wanted && show(wanted));
  useEffect(() => {
    // After this drawing: flushSync can't run inside one.
    if (isHere) queueMicrotask(reveal);
  }, [isHere, wanted]);
  return { found, show };
}

/** Each competency with how many notes it has. A press shows only its notes, and again shows all. */
function Seen({ tab, view }: { readonly tab: NotesTab; readonly view: NotesView }) {
  if (!tab.seen.length) return null;
  return (
    <section className={css['seen']}>
      <h3>
        {LABELS.seenInClass} <small>{LABELS.pickCompetency}</small>
      </h3>
      <ShowChips
        label={LABELS.seenInClass}
        chips={tab.seen}
        chosen={view.asks.line}
        onChoose={id => view.ask({ line: id === view.asks.line ? '' : id })}
      />
      {tab.unseen && <p>{tab.unseen}</p>}
    </section>
  );
}

function Bar({ tab, view }: { readonly tab: NotesTab; readonly view: NotesView }) {
  const { line, type, search } = view.asks;
  return (
    <div className={css['bar']}>
      <h3>{LABELS.notes}</h3>
      {line && (
        <button
          type="button"
          className={css['only']}
          aria-label={LABELS.showEveryCompetency}
          onClick={() => view.ask({ line: '' })}
        >
          {tab.seen.find(({ id }) => id === line)?.name} <span aria-hidden>×</span>
        </button>
      )}
      <ShowChips chips={tab.types} chosen={type} onChoose={to => view.ask({ type: to })} />
      <div className={css['search']}>
        <SearchBox
          label={LABELS.searchNotes}
          placeholder={LABELS.searchNotes}
          clearLabel={LABELS.clearSearch}
          text={search}
          onType={text => view.ask({ search: text })}
        />
      </div>
    </div>
  );
}

function Month(props: NotesTab['months'][number] & { readonly view: NotesView; readonly found: ObservationId | null }) {
  const { noteCard } = useWays();
  const { view, found } = props;
  const asks = {
    uncovered: view.uncovered,
    onShow: view.onShow,
    onType: (type: NotesView['asks']['type']) => view.ask({ type }),
    onTag: (search: string) => view.ask({ search }),
  };
  return (
    <section>
      <h4>{props.name}</h4>
      {props.notes.map(note => (
        <div key={note.id} className={css['card']} data-note={note.id} data-found={note.id === found || undefined}>
          {noteCard(note, asks)}
        </div>
      ))}
    </section>
  );
}
