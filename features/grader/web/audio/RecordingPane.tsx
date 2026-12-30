import type { CSSProperties, RefObject } from 'react';
import { useRef } from 'react';
import type { RowId } from '../../../../data-api/ids.ts';
import { LABELS } from '../../model/labels.ts';
import type { GraderWorkSide } from '../../model/studentWork.ts';
import type { PaneRoom } from '../pane/useWorkPane.ts';
import { LinkCard } from './LinkCard.tsx';
import { MomentList } from './MomentList.tsx';
import { Again, PartTitle, Strip, WhoSpoke } from './PartsOf.tsx';
import { KeysBox, RecordingBar } from './RecordingBar.tsx';
import css from './RecordingPane.module.css';
import type { Session } from './session.ts';
import { Transcript } from './Transcript.tsx';
import type { Row } from './Transport.tsx';
import { Transport } from './Transport.tsx';
import { useAsking } from './useAsking.ts';
import { useSessionNow } from './useListening.ts';
import { useListeningKeys } from './useListeningKeys.ts';
import { Wave } from './Wave.tsx';

export interface RecordingPaneProps extends PaneRoom {
  readonly session: Session;
  readonly work: GraderWorkSide;
  /** The rubric's criteria, for a comment to be about. */
  readonly rows: readonly Row[];
  /** First Time, or Sent Again. */
  readonly showFirst: (isFirst: boolean) => void;
  /** Opens Return for Revision with these words in it. Null where it isn't offered. */
  readonly onRevise: ((whatToFix: string) => void) | null;
}

type SoundProps = Omit<RecordingPaneProps, keyof PaneRoom>;

/** What the player and its comments share, and the recording's keys. */
function useSound(at: RefObject<HTMLElement | null>, { session, rows }: SoundProps, isWithWork = false) {
  const asking = useAsking(session, rows);
  const keys = useListeningKeys(at, session, () => asking.ask(), isWithWork);
  const nameOf = (rowId: RowId | null) => rows.find(row => row.rowId === rowId)?.name ?? '';
  return { asking, keys, about: { session, nameOf, newest: asking.newest } };
}

/** The recording, the link, or both. */
function SoundCards(props: SoundProps & { readonly sound: ReturnType<typeof useSound> }) {
  const { sound, ...own } = props;
  const { card } = props.session;
  return (
    <>
      {card && <Played {...own} {...sound.about} card={card} asking={sound.asking} />}
      <LinkCard {...own} {...sound.about} />
    </>
  );
}

/** The recording a student or a group sent, with nothing else handed in: played here, with the comments made at its
    moments. */
export function RecordingPane(props: RecordingPaneProps) {
  const { session, work, width, covered } = props;
  const { card } = session;
  const pane = useRef<HTMLElement>(null);
  const sound = useSound(pane, props);
  const { keys } = sound;
  const room: CSSProperties = { '--covered': `${covered}px`, '--in-view': `${width - covered}px` };
  return (
    <div className={css['side']} style={room}>
      {card && <RecordingBar session={session} onKeys={keys.show} />}
      <section
        ref={pane}
        className={css['pane']}
        data-bar={card ? '' : undefined}
        aria-label={LABELS.studentWork}
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- it scrolls, and the keyboard has to reach it
        tabIndex={0}
      >
        <div className={css['whole']}>
          <SoundCards {...props} sound={sound} />
          {work.note && (
            <div className={css['card']}>
              <h3 className={css['noteTitle']}>{work.note.title}</h3>
              <p className={css['noteText']}>{work.note.text}</p>
            </div>
          )}
        </div>
      </section>
      {keys.isShown && <KeysBox onClose={keys.hide} />}
    </div>
  );
}

/** The same, under the pages, the writing or a file handed in with it (pane/StudentWork.tsx). */
export function RecordingBeside(props: SoundProps) {
  const { session } = props;
  const whole = useRef<HTMLDivElement>(null);
  const sound = useSound(whole, props, true);
  const { keys } = sound;
  return (
    <div ref={whole} className={css['beside']}>
      <div className={css['whole']}>
        {session.card && <RecordingBar session={session} onKeys={keys.show} isWithWork />}
        <SoundCards {...props} sound={sound} />
      </div>
      {keys.isShown && <KeysBox onClose={keys.hide} />}
    </div>
  );
}

function Played(
  props: SoundProps &
    Omit<Parameters<typeof MomentList>[0], 'title' | 'children'> & {
      readonly card: NonNullable<Session['card']>;
      readonly asking: ReturnType<typeof useAsking>;
    },
) {
  const { session, card, rows, asking, nameOf, newest, showFirst } = props;
  const added = useSessionNow(session, now => now.added, null);
  const failed = useSessionNow(session, now => now.failed, '');
  return (
    <>
      <Again session={session} card={card} showFirst={showFirst} />
      <div className={css['card']}>
        {added && (
          <div className={css['banner']} role="status">
            {added.words}
            <button type="button" onClick={session.playAdded}>
              {added.play}
            </button>
          </div>
        )}
        {card.list ? <PartTitle session={session} list={card.list} /> : <Strip session={session} card={card} />}
        <Wave session={session} card={card} nameOf={nameOf} />
        <Transport
          session={session}
          total={card.total}
          rows={rows}
          asking={asking.at}
          onAsk={() => asking.ask()}
          onPick={asking.pick}
          onClose={asking.stop}
        />
        {failed && (
          <p className={css['failed']} role="alert">
            {failed}
          </p>
        )}
        <MomentList session={session} nameOf={nameOf} newest={newest} title={LABELS.onRecording} />
        <Transcript session={session} card={card} onComment={asking.ask} />
      </div>
      {card.list && <WhoSpoke session={session} card={card} />}
    </>
  );
}
