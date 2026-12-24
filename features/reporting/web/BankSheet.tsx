import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { readCourseName } from '../../../data-api/commentFacts.ts';
import { Box } from '../../../ui/Box.tsx';
import { SearchBox } from '../../../ui/SearchBox.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import type { BankAsk, BankLine, PartId } from '../model/bank.ts';
import { foundElsewhere, PARTS, partName, putFromBank, readBank, takeFromBank, whereItGoes } from '../model/bank.ts';
import { putSupport } from '../model/classLines.ts';
import { LABELS } from '../model/labels.ts';
import type { OwnDraft } from '../model/own.ts';
import { beginOnSheet } from '../model/own.ts';
import css from './BankSheet.module.css';
import type { Turned } from './BankCases.tsx';
import { BankCases } from './BankCases.tsx';
import { Done } from './CommentNotes.tsx';
import { OwnBox } from './OwnBox.tsx';
import { Resized } from './Resized.tsx';
import { useWriting } from './writing.ts';

/** What to open the sheet on. `gap`: how many sentences come before the ones it puts in, null for each's usual place. */
export interface BankOpened {
  readonly part: PartId;
  readonly gap: number | null;
  /** The Required part a sentence is wanted for, '' for none. */
  readonly step: string;
}

/** Every sentence for this student, a part at a time. Each is added, and none takes another's place. */
export function BankSheet(props: {
  readonly opened: BankOpened;
  readonly onClose: () => void;
  /** The message, which has to be in the box to be pressed. */
  readonly children: ReactNode;
}) {
  const { opened, onClose } = props;
  const { desk, studentName } = useWriting();
  const { gap, put, takeOut, ask, setAsk } = usePutting(opened);
  const [kept, setKept] = useState('');
  const [turned, setTurned] = useState<Turned>({});
  const search = useRested(ask.search);
  const view = readBank(desk, { ...ask, search }, readCourseName(desk.place.classId));
  const onKept = (id: string, part: PartId) => {
    setAsk({ part, isAll: true, search: '' });
    setKept(id);
  };
  return (
    <Box
      title={`${LABELS.commentBank} for ${studentName}`}
      wide={820}
      head={<Done onClose={onClose} />}
      onClose={onClose}
    >
      {gap !== null && <p>{whereItGoes(desk.rows, gap)}</p>}
      <Bar ask={ask} onAsk={setAsk} fit={view.fit} all={view.all} />
      <WriteOwn part={ask.part} caseId={view.cases[0]?.id ?? ''} onKept={onKept} />
      <Resized>
        {view.cases.length ? (
          <BankCases
            part={ask.part}
            view={view}
            turned={turned}
            onTurn={(key, isOpen) => setTurned({ ...turned, [key]: isOpen })}
            isSearch={search.trim() !== ''}
            kept={kept}
            onUse={put}
            onTakeOut={takeOut}
          />
        ) : (
          <NothingHere ask={{ ...ask, search }} onAsk={setAsk} />
        )}
      </Resized>
      {props.children}
    </Box>
  );
}

/** A sentence of the teacher's own, begun under the case first in the list. */
function WriteOwn(props: {
  readonly part: PartId;
  readonly caseId: string;
  readonly onKept: (id: string, part: PartId) => void;
}) {
  const { part } = props;
  const { desk } = useWriting();
  const [own, setOwn] = useState<OwnDraft | null>(null);
  if (own) return <OwnBox key={part} begun={own} onKept={props.onKept} onClose={() => setOwn(null)} />;
  return (
    <button
      type="button"
      className={css['write']}
      title={LABELS.writeForBankTip}
      onClick={() => setOwn(beginOnSheet(desk, part, props.caseId))}
    >
      {LABELS.writeOwn}
    </button>
  );
}

/** What the sheet is on, and where the next sentence goes: after the one just put in. */
function usePutting(opened: BankOpened) {
  const { desk, tell } = useWriting();
  const [ask, setAsk] = useState<BankAsk>({ part: opened.part, isAll: false, search: '' });
  const [gap, setGap] = useState(opened.gap);
  const put = (line: BankLine) => {
    if (ask.part === 'support') putSupport(desk, line.id, line.text);
    else tell({ added: putFromBank(desk, line, gap, opened.step) });
    if (gap !== null) setGap(gap + 1);
  };
  const takeOut = (line: BankLine) => {
    tell(takeFromBank(desk, line, ask.part));
    if (gap !== null) setGap(Math.max(0, gap - 1));
  };
  return { ask, setAsk, gap, put, takeOut };
}

/** The words once typing rests, so a letter shows at once and the list follows. */
function useRested(text: string): string {
  const [rested, setRested] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => setRested(text), 120);
    return () => clearTimeout(timer);
  }, [text]);
  return text ? rested : '';
}

interface Asking {
  readonly ask: BankAsk;
  readonly onAsk: (ask: BankAsk) => void;
}

/** The part, what fits or all of it, and the search. The words searched for stay as the others change. */
function Bar(props: Asking & { readonly fit: number; readonly all: number }) {
  const { ask, onAsk } = props;
  const { studentName } = useWriting();
  const fits = [
    { id: 'fits', name: `Fits ${studentName} · ${props.fit}` },
    { id: 'all', name: `${LABELS.all} · ${props.all}` },
  ] as const;
  return (
    <>
      <div className={css['parts']}>
        <Segments
          label={LABELS.part}
          kind="tabs"
          segments={PARTS.map(({ id, name }) => ({ id, name }))}
          chosen={ask.part}
          onChoose={part => onAsk({ ...ask, part })}
        />
      </div>
      <div className={css['bar']}>
        <SearchBox
          isFirst
          label={LABELS.searchSentences}
          placeholder={LABELS.searchSentences}
          clearLabel={LABELS.clearSearch}
          text={ask.search}
          onType={search => onAsk({ ...ask, search })}
        />
        <Segments
          label={LABELS.whichSentences}
          kind="toggles"
          segments={fits}
          chosen={ask.isAll ? 'all' : 'fits'}
          onChoose={id => onAsk({ ...ask, isAll: id === 'all' })}
        />
      </div>
    </>
  );
}

function NothingHere({ ask, onAsk }: Asking) {
  const { desk, studentName } = useWriting();
  const { part, isAll, search } = ask;
  const sought = search.trim();
  const course = readCourseName(desk.place.classId);
  if (part === 'support' && !sought)
    return <p>{`No support lines are ticked for ${course}. Tick some under Support Line in For the Class.`}</p>;
  if (part === 'closing' && !sought) return <p>{`No closing sentence for ${course}. Add one in For the Class.`}</p>;
  if (!sought) {
    const none = `No sentences here fit ${studentName}. Choose every sentence to see them all.`;
    return <p>{isAll ? LABELS.noneInPart : none}</p>;
  }
  const others = foundElsewhere(desk, ask);
  return (
    <div className={css['nothing']}>
      <p>{`No ${partName(part)} sentences ${isAll ? 'match' : 'that fit match'} “${sought}”.`}</p>
      {others.length ? (
        <p>
          Matches elsewhere:{' '}
          {others.map(({ part: id, name, count }) => (
            <button
              key={id}
              type="button"
              className={css['write']}
              onClick={() => onAsk({ part: id, isAll: true, search })}
            >
              {`${name} (${count})`}
            </button>
          ))}
        </p>
      ) : (
        <p>{`No sentence in the bank matches “${sought}”.`}</p>
      )}
    </div>
  );
}
