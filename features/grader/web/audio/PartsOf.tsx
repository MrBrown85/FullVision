import type { RecordingCard, TalkTime } from '../../model/recording.ts';
import { LABELS } from '../../model/labels.ts';
import { useSlide } from '../../../../ui/useSlide.ts';
import { ActionMenu } from '../../../../ui/ActionMenu.tsx';
import { Icon } from '../../../../ui/Icon.tsx';
import css from './PartsOf.module.css';
import type { Session } from './session.ts';
import { usePartAt, useSessionNow } from './useListening.ts';

interface Props {
  readonly session: Session;
  readonly card: RecordingCard;
}

/** Each part as wide as its share, in its speaker's colour, and with two people how long each talks. A press plays it. */
export function Strip({ session, card }: Props) {
  const at = usePartAt(session);
  const isPlaying = useSessionNow(session, now => now.isPlaying, false);
  return (
    <>
      {card.people.length > 0 && (
        <p className={css['talk']}>
          {card.people.map(({ id, name, colour, time }) => (
            <span key={id}>
              <i style={{ background: colour }} />
              {name} · {time}
            </span>
          ))}
        </p>
      )}
      <div className={css['strip']} role="group" aria-label={LABELS.parts}>
        {card.strip.map(({ id, share, name, who, colour, stands }, i) => (
          <button
            key={id}
            type="button"
            style={{ flex: Math.max(1, Math.round(share * 1000)), ...(colour && { background: colour }) }}
            data-stands={stands ?? undefined}
            data-here={i === at || undefined}
            aria-current={i === at || undefined}
            onClick={() => session.playPart(id)}
          >
            <b>{name}</b>
            <span>{i === at && isPlaying ? `${who} · ${LABELS.playing}` : who}</span>
          </button>
        ))}
      </div>
    </>
  );
}

/** Over a group's waveform: the part it is at, who is in it, and every part to choose from. */
export function PartTitle({
  session,
  list,
}: {
  readonly session: Session;
  readonly list: NonNullable<RecordingCard['list']>;
}) {
  const at = usePartAt(session);
  const isPlaying = useSessionNow(session, now => now.isPlaying, false);
  const part = list[at];
  return (
    <div className={css['title']}>
      <h3>{part?.title}</h3>
      <span>{part?.who}</span>
      <ActionMenu
        label={`All ${list.length} Parts`}
        actions={list.map(({ id, number, name, who, time, colour }, i) => ({
          name: `${number} · ${name} · ${time}`,
          note: i === at && isPlaying ? `${who} · ${LABELS.playing}` : who,
          icon: <i className={css['dot']} style={{ background: colour }} />,
          onChoose: () => session.playPart(id),
        }))}
      >
        {`All ${list.length} Parts`}
        <Icon name="chevron" />
      </ActionMenu>
    </div>
  );
}

/** Who Spoke: everyone in the group, in its own order. */
export function WhoSpoke({ session, card }: Props) {
  const at = usePartAt(session);
  const isPlaying = useSessionNow(session, now => now.isPlaying, false);
  const speaking = isPlaying ? (card.list?.[at]?.speakers ?? []) : [];
  return (
    <section className={css['who']} aria-label={LABELS.whoSpoke}>
      <h3>{LABELS.whoSpoke}</h3>
      <ul>
        {card.people.map(person => (
          <Talker key={person.id} person={person} isSpeaking={speaking.includes(person.id)} />
        ))}
      </ul>
    </section>
  );
}

const Talker = ({ person, isSpeaking }: { readonly person: TalkTime; readonly isSpeaking: boolean }) => {
  const { name, initials, colour, soft, note, share } = person;
  return (
    <li data-speaking={isSpeaking || undefined} style={{ '--soft': soft, '--own': colour }}>
      <i aria-hidden="true">{initials}</i>
      <b title={name}>{name}</b>
      <span className={css['bar']} aria-hidden="true">
        <span style={{ width: `${share * 100}%` }} />
      </span>
      <span className={css['note']}>{isSpeaking ? `${note} · ${LABELS.speaking}` : note}</span>
    </li>
  );
};

/** First Time and Sent Again, and playing only what changed. */
export function Again({ session, card, showFirst }: Props & { readonly showFirst: (isFirst: boolean) => void }) {
  const { again } = card;
  const { pill, hold } = useSlide(String(session.isFirst), 'which time');
  if (!again) return null;
  const { versions, changed, from } = again;
  return (
    <div className={css['again']}>
      <div role="group" aria-label={LABELS.whichTime} className={css['versions']}>
        {versions.map(({ isFirst, name }) => (
          <button
            key={name}
            type="button"
            aria-pressed={isFirst === session.isFirst}
            onClick={() => (hold(), showFirst(isFirst))} // the pane is drawn again for the other
          >
            {isFirst === session.isFirst && <span ref={pill} className={css['pill']} />}
            <span className={css['time']}>{name}</span>
          </button>
        ))}
      </div>
      {!session.isFirst && from && (
        <button type="button" className={css['changed']} onClick={() => session.playPart(from)}>
          {changed}
        </button>
      )}
    </div>
  );
}
