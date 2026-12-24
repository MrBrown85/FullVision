import { useState } from 'react';
import { say, writeSentence } from '../model/act.ts';
import { countFitting, partOfBox } from '../model/bank.ts';
import type { BoxView } from '../model/boxes.ts';
import { boxView, FEW_PIECES, isFound } from '../model/boxes.ts';
import { allPieces, allSentences, allSkills } from '../model/composed.ts';
import { LABELS } from '../model/labels.ts';
import type { BoxKey } from '../model/parts.ts';
import { sentenceFor } from '../model/say.ts';
import { BoxHead } from './BoxHead.tsx';
import css from './FactBox.module.css';
import { FactRow } from './FactRow.tsx';
import type { PanelAsk } from './panel.ts';
import { ObservationsPart } from './ObservationsPart.tsx';
import { RequiredParts } from './RequiredParts.tsx';
import { SentenceLine } from './SentenceLine.tsx';
import { WriteBox } from './WriteBox.tsx';
import { useWriting } from './writing.ts';

interface Props {
  readonly box: BoxKey;
  readonly isOpen: boolean;
  readonly search: string;
  readonly onToggle: () => void;
  readonly onPanel: (ask: PanelAsk, opener: HTMLElement) => void;
  readonly questionnaires: string;
}

/** One part of the comment: the facts FullVision has for it, and what the comment says of each. */
export function FactBox(props: Props) {
  const { sheet, picked } = useWriting();
  const view = boxView(sheet, props.box);
  const isFor = props.search.trim() !== '';
  const facts = view.facts.filter(fact => !isFor || isFound(props.search, fact));
  const loose = view.loose.filter(line => !isFor || isFound(props.search, { name: '', quote: '', lines: [line] }));
  if (isFor ? !facts.length && !loose.length : props.box === 'yours' && !view.said) return null;
  const isOpen = props.isOpen || view.mustOpen || isFor;
  return (
    <section
      className={css['box']}
      data-box={props.box}
      data-picked={picked === props.box || undefined}
      data-open={isOpen || undefined}
      aria-label={view.name}
    >
      <BoxHead view={view} isOpen={isOpen} onToggle={props.onToggle} />
      {isOpen && <Body {...props} view={{ ...view, facts, loose }} />}
    </section>
  );
}

function Body(props: Props & { readonly view: BoxView }) {
  const { view, box } = props;
  const { desk, tell } = useWriting();
  const [isWriting, setIsWriting] = useState(false);
  const [showsAll, setShowsAll] = useState(false);
  const write = () => setIsWriting(true);
  const isShort = box === 'best' && !showsAll && !props.search.trim();
  const facts = isShort ? view.facts.slice(0, FEW_PIECES) : view.facts;
  return (
    <div className={css['body']}>
      <RequiredParts parts={view.required} box={box} />
      {view.loose.length > 0 && (
        <div data-list>
          {view.loose.map(line => (
            <SentenceLine key={line.key} line={line} />
          ))}
        </div>
      )}
      {box === 'observations' && <ObservationsPart onPanel={props.onPanel} />}
      {view.isGrouped && (facts[0]?.lines.length ?? 0) > 0 && <h3 className={css['group']}>{LABELS.inTheComment}</h3>}
      <div data-lists={view.isGrouped || undefined}>
        {facts.map(fact => (
          <FactRow key={fact.id} fact={fact} onWrite={write} />
        ))}
      </div>
      {isWriting && (
        <WriteBox onAdd={text => tell(writeSentence(desk, box, text))} onClose={() => setIsWriting(false)} />
      )}
      <Foot {...props} showsAll={showsAll} onAll={() => setShowsAll(!showsAll)} onWrite={write} />
    </div>
  );
}

function Foot(
  props: Props & {
    readonly view: BoxView;
    readonly showsAll: boolean;
    readonly onAll: () => void;
    readonly onWrite: () => void;
  },
) {
  const { box, view } = props;
  const { desk } = useWriting();
  const count = desk.facts.comps.length;
  return (
    <div className={css['foot']}>
      {view.more > 0 && (
        <button type="button" className={css['link']} onClick={props.onAll}>
          {props.showsAll ? LABELS.showFewer : allPieces(FEW_PIECES + view.more)}
        </button>
      )}
      {box === 'best' && <PieceLinks view={view} />}
      {box === 'strength' && count > 0 && (
        <button
          type="button"
          className={css['link']}
          onClick={event => props.onPanel({ kind: 'skills' }, event.currentTarget)}
        >
          {allSkills(count)}
        </button>
      )}
      {box === 'habits' && <SayHabits said={view.said} />}
      {box === 'voice' && (
        <a className={css['link']} href={props.questionnaires} title={LABELS.questionnairesTip}>
          {LABELS.questionnaires}
        </a>
      )}
      {view.canWrite && (
        <button type="button" className={css['link']} onClick={props.onWrite}>
          {LABELS.writeOwn}
        </button>
      )}
      <Browse view={view} />
    </div>
  );
}

function PieceLinks({ view: { piece } }: { readonly view: BoxView }) {
  const { openGrader } = useWriting();
  if (!piece) return null;
  const open = (words: string) => (
    <button type="button" className={css['link']} onClick={event => openGrader(piece.id, event.currentTarget)}>
      {words}
    </button>
  );
  return (
    <>
      {open(LABELS.openInGrader)}
      {!piece.hasNote && open(LABELS.addNote)}
    </>
  );
}

function SayHabits({ said }: { readonly said: number }) {
  const { desk, sheet, tell } = useWriting();
  const asked = { box: 'habits', fact: '' } as const;
  if (said && !sentenceFor(desk, asked, sheet.uses)) return null;
  return (
    <button type="button" className={css['link']} onClick={() => tell(say(desk, asked))}>
      {said ? LABELS.sayMoreHabits : LABELS.sayHabits}
    </button>
  );
}

/** "All 48 Strength Sentences…", as many as fit the student. */
function Browse({ view }: { readonly view: BoxView }) {
  const { desk, openBank } = useWriting();
  const part = partOfBox(view.key);
  const count = part ? countFitting(desk, part) : 0;
  if (!part || !count) return null;
  return (
    <button type="button" className={css['link']} onClick={event => openBank(part, event.currentTarget)}>
      {allSentences(count, view.name)}
    </button>
  );
}
