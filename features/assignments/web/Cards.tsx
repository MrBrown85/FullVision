import { useState } from 'react';
import type { AssessmentId, ModuleId } from '../../../data-api/ids.ts';
import { trySavingAgain } from '../../../data-api/saving.ts';
import { addModule } from '../../../data-api/workOrder.ts';
import { Nothing } from '../../../ui/Nothing.tsx';
import type { WorkShow } from '../model/asked.ts';
import { clearAll, UNGROUPED } from '../model/asked.ts';
import type { WorkCard } from '../model/card.ts';
import { LABELS } from '../model/labels.ts';
import type { WorkFolder, WorkList } from '../model/list.ts';
import { AssignmentCard } from './AssignmentCard.tsx';
import css from './Assignments.module.css';
import { Folder } from './Folder.tsx';
import { usePage } from './pageContext.ts';
import type { Moving } from './useMoving.ts';
import { useMoving } from './useMoving.ts';

/** Assess: the cards, in their module folders. */
export function Cards(props: {
  readonly list: WorkList;
  /** The pointer rests on this choice of Show's: what it would hide fades. */
  readonly preview: WorkShow | null;
  /** Opened by a link, and brought into view. */
  readonly linked: AssessmentId | null;
  readonly onFolder: (folder: WorkFolder) => void;
}) {
  const { list, preview } = props;
  const { classId } = usePage();
  /** The module just made: its name is ready to type over. */
  const [made, onMade] = useState<ModuleId | null>(null);
  const modules = list.folders.flatMap(({ key }) => (key === UNGROUPED ? [] : [key]));
  const moving = useMoving({ classId, modules, onMade });
  const cardOf = (card: WorkCard, Title: 'h2' | 'h3', isLoose: boolean) => (
    <CardPlace
      key={card.key}
      card={card}
      Title={Title}
      isLoose={isLoose}
      isFaded={preview !== null && !card.fits.includes(preview)}
      isAsked={card.id === props.linked}
      moving={moving}
    />
  );
  return (
    <div className={css['column']}>
      <NothingShown list={list} />
      {list.folders.map(folder => (
        <Folder
          key={folder.key}
          folder={folder}
          place={modules.indexOf(folder.key)}
          count={modules.length}
          moving={moving}
          isNew={folder.key === made}
          onPress={() => {
            onMade(null);
            props.onFolder(folder);
          }}
        >
          {folder.cards.map(card => cardOf(card, 'h3', folder.key === UNGROUPED))}
        </Folder>
      ))}
      <div className={css['cards']}>{list.loose.map(card => cardOf(card, 'h2', true))}</div>
      <AddModule list={list} onMade={onMade} />
    </div>
  );
}

/** A card where it stands, with the grip it is dragged by and the line where another would land. */
function CardPlace(props: {
  readonly card: WorkCard;
  readonly Title: 'h2' | 'h3';
  /** In no module, so another like it can be dropped on it to make one. */
  readonly isLoose: boolean;
  readonly isFaded: boolean;
  readonly isAsked: boolean;
  readonly moving: Moving;
}) {
  const { card, isLoose, moving } = props;
  const { isNarrowed } = usePage();
  const landing = moving.landing?.on === card.id ? moving.landing.how : undefined;
  const grip = (
    <span className={css['grip']} title={LABELS.drag} {...moving.gripOf({ what: 'work', id: card.id, isLoose })}>
      ⠿
    </span>
  );
  return (
    <div
      className={css['place']}
      data-work={card.id}
      data-loose={isLoose || undefined}
      data-landing={landing}
      data-moved={(moving.moved?.what === 'work' && moving.moved.id === card.id) || undefined}
      data-faded={props.isFaded || undefined}
    >
      <AssignmentCard card={card} Title={props.Title} grip={isNarrowed ? null : grip} isAsked={props.isAsked} />
      {landing === 'stack' && <span className={css['stack']}>{LABELS.createModule}</span>}
    </div>
  );
}

/** Away while anything hides work: a module made then would hold no card on the page. */
function AddModule({ list, onMade }: { readonly list: WorkList; readonly onMade: (id: ModuleId | null) => void }) {
  const { classId } = usePage();
  if (list.isNarrowed || !list.mayMake || list.hasNone) return null;
  return (
    <button type="button" className={css['add']} onClick={() => onMade(addModule(classId))}>
      {LABELS.addModule}
    </button>
  );
}

const NothingShown = ({ list }: { readonly list: WorkList }) => (
  <>
    <Nothing {...list.empty} onTryAgain={list.empty?.canTryAgain ? trySavingAgain : null}>
      {list.hasNone && <Start mayMakeQuiz={list.mayMakeQuiz} />}
    </Nothing>
    {list.hasNoMatch && <NoMatch />}
  </>
);

/** What to do in a class with none. */
function Start({ mayMakeQuiz }: { readonly mayMakeQuiz: boolean }) {
  const { ways } = usePage();
  return (
    <div className={css['start']}>
      {mayMakeQuiz && (
        <a className={css['quiz']} href={ways.quizPage}>
          + {LABELS.quiz}
        </a>
      )}
      <a className={css['new']} href={ways.newPage}>
        + {LABELS.makeAssessment}
      </a>
    </div>
  );
}

function NoMatch() {
  const { change } = usePage();
  return (
    <div className={css['noMatch']} role="status">
      <h2>{LABELS.noMatch}</h2>
      <p>
        {LABELS.noMatchHint}{' '}
        <button type="button" onClick={() => change(clearAll)}>
          {LABELS.clearAll}
        </button>
        .
      </p>
    </div>
  );
}
