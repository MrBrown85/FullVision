import { useState } from 'react';
import {
  isTranscriptOpen,
  keepLanguage,
  keepTranscriptOpen,
  LANGUAGES,
  makeTranscript,
  readFirstTranscripts,
  readLanguage,
  readMaking,
  readTranscripts,
  stopTranscript,
} from '../../../../data-api/transcripts.ts';
import type { TranscriptMaking } from '../../../../data-api/transcripts.ts';
import { useDoor } from '../../../../data-api/useDoor.ts';
import { Icon } from '../../../../ui/Icon.tsx';
import { Picker } from '../../../../ui/Picker.tsx';
import { Segments } from '../../../../ui/Segments.tsx';
import { LABELS } from '../../model/labels.ts';
import type { RecordingCard } from '../../model/recording.ts';
import type { TranscriptKind, TranscriptShown } from '../../model/transcript.ts';
import { makingShown, transcriptShown } from '../../model/transcript.ts';
import type { Session } from './session.ts';
import css from './Transcript.module.css';
import { TranscriptWords } from './TranscriptWords.tsx';
import { useSessionNow } from './useListening.ts';

interface Props {
  readonly session: Session;
  readonly card: RecordingCard;
  /** Comments at a moment. */
  readonly onComment: (at: number) => void;
}

/** What it shows, and making one. It goes on when the teacher moves to another student. */
function useTranscript({ session, card }: Props) {
  const { cell, recording, isFirst } = session;
  const { classId, assessmentId } = cell;
  const { owner, people } = recording;
  const read = isFirst ? readFirstTranscripts : readTranscripts;
  const transcripts = useDoor(() => read(classId, owner, assessmentId));
  const making = useDoor(readMaking);
  const moments = useSessionNow(session, now => now.moments, []);
  const [picked, setPicked] = useState<TranscriptKind | null>(null);
  const [said, setSaid] = useState('');
  const isHere =
    making?.owner === owner &&
    making.assessmentId === assessmentId &&
    making.classId === classId &&
    making.isFirst === isFirst;
  const make = () => {
    setSaid('');
    makeTranscript(cell, readLanguage(classId), isFirst)
      .then(({ result, words }) => {
        setSaid(words);
        if (result === 'made') setPicked('own');
      })
      .catch(reportError);
  };
  return {
    shown: transcriptShown(transcripts, picked, card.parts, people, moments),
    making: isHere ? making : null,
    isOther: making !== null && !isHere,
    said,
    make,
    setPicked,
  };
}

/** The words of the recording, under its comments, open or closed as the teacher left it. */
export function Transcript(props: Props) {
  const { session, card, onComment } = props;
  const { shown, making, said, ...tools } = useTranscript(props);
  const isOpen = useDoor(isTranscriptOpen);
  return (
    <section className={css['transcript']} aria-label={LABELS.transcript}>
      <div className={css['head']}>
        <button
          type="button"
          className={css['toggle']}
          aria-expanded={isOpen}
          onClick={() => keepTranscriptOpen(!isOpen)}
        >
          {LABELS.transcript}
          <Icon name="chevron" />
        </button>
        <span className={css['from']} data-kind={shown.kind ?? undefined}>
          {shown.kind === 'own' ? `${shown.from} · ${LABELS.notChecked}` : shown.from}
        </span>
        {(shown.kind === 'own' || making) && <span className={css['from']}>{LABELS.youOnly}</span>}
      </div>
      {isOpen &&
        (making ? (
          <Progress making={making} card={card} />
        ) : (
          <>
            <Tools {...tools} classId={session.cell.classId} shown={shown} />
            {shown.kind && <TranscriptWords session={session} shown={shown} onComment={onComment} />}
          </>
        ))}
      {isOpen && said && (
        <p className={css['said']} role="alert">
          {said}
        </p>
      )}
    </section>
  );
}

/** Which one, the language it is spoken in, and making one here. */
function Tools(
  props: Pick<ReturnType<typeof useTranscript>, 'isOther' | 'make' | 'setPicked'> & {
    readonly classId: Session['cell']['classId'];
    readonly shown: TranscriptShown;
  },
) {
  const { classId, shown, isOther, make, setPicked } = props;
  const language = useDoor(() => readLanguage(classId));
  return (
    <div className={css['tools']}>
      {shown.hasBoth && shown.kind && (
        <Segments
          label={LABELS.whichTranscript}
          kind="toggles"
          segments={[
            { id: 'students', name: LABELS.fromStudents },
            { id: 'own', name: LABELS.fromHere },
          ]}
          chosen={shown.kind}
          onChoose={setPicked}
        />
      )}
      <Picker
        isSmall
        label={LABELS.spokenIn}
        choices={LANGUAGES}
        chosen={language}
        onChoose={id => keepLanguage(classId, id)}
      />
      <button type="button" className={css['make']} disabled={isOther} onClick={make}>
        {shown.make}
      </button>
      {isOther && <span>{LABELS.makingOther}</span>}
    </div>
  );
}

function Progress({ making, card }: { readonly making: TranscriptMaking; readonly card: RecordingCard }) {
  const { ready, writing, step, percent } = makingShown(making.now, card.parts);
  return (
    <div className={css['making']}>
      <p>
        {writing || LABELS.gettingReady}
        <span>{writing ? step : ready}</span>
      </p>
      <div
        role="progressbar"
        aria-label={LABELS.progress}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className={css['bar']}
      >
        <div style={{ width: `${percent}%` }} />
      </div>
      <button type="button" className={css['make']} onClick={stopTranscript}>
        {LABELS.stop}
      </button>
    </div>
  );
}
