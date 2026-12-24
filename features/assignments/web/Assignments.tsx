import type { ReactNode } from 'react';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { trySavingAgain } from '../../../data-api/saving.ts';
import { Icon } from '../../../ui/Icon.tsx';
import { Nothing } from '../../../ui/Nothing.tsx';
import { Page } from '../../../ui/Page.tsx';
import { LABELS } from '../model/labels.ts';
import type { WorkCard, WorkFolder } from '../model/list.ts';
import { UNGROUPED } from '../model/list.ts';
import { AssignmentCard } from './AssignmentCard.tsx';
import css from './Assignments.module.css';
import { useList } from './useList.ts';

/** The class's assessments in the teacher's order, in their module folders. To look at: today's FullVision changes them. */
export function Assignments(props: {
  readonly classId: ClassId;
  /** The New Assessment form in today's FullVision. */
  readonly newPage: string;
  /** The page in today's FullVision that has New Quiz. */
  readonly quizPage: string;
  /** A piece of work, open, in today's FullVision. */
  readonly todayPageOf: (id: AssessmentId) => string;
}) {
  const { list, onCard, onFolder } = useList(props.classId);
  const cardOf = (card: WorkCard, Title: 'h2' | 'h3') => (
    <AssignmentCard
      key={card.key}
      card={card}
      Title={Title}
      todayPage={props.todayPageOf(card.id)}
      onPress={() => onCard(card.id)}
    />
  );
  const newAssessment = (
    <a className={css['new']} href={props.newPage}>
      + {LABELS.newAssessment}
    </a>
  );
  return (
    <Page title={LABELS.assignments}>
      {list.mayMake && !list.hasNone && <div className={css['bar']}>{newAssessment}</div>}
      {list.empty && (
        <Nothing {...list.empty} onTryAgain={list.empty.canTryAgain ? trySavingAgain : null}>
          {list.hasNone && (
            <div className={css['start']}>
              {list.mayMakeQuiz && (
                <a className={css['quiz']} href={props.quizPage}>
                  + {LABELS.newQuiz}
                </a>
              )}
              {newAssessment}
            </div>
          )}
        </Nothing>
      )}
      {list.folders.map(folder => (
        <FolderOf key={folder.key} folder={folder} onPress={() => onFolder(folder)}>
          {folder.cards.map(card => cardOf(card, 'h3'))}
        </FolderOf>
      ))}
      <div className={css['cards']}>{list.loose.map(card => cardOf(card, 'h2'))}</div>
    </Page>
  );
}

/** A module's work under its name, tinted its colour, which the styles take as the folder's own text colour. Work in no
    module is under a plain heading. */
function FolderOf(props: { readonly folder: WorkFolder; readonly onPress: () => void; readonly children: ReactNode }) {
  const { key, name, colour, count, isOpen, cards, hint } = props.folder;
  const look = key === UNGROUPED ? (cards.length ? 'plain' : 'none') : 'tinted';
  return (
    <section className={css['folder']} data-look={look} style={{ color: colour || undefined }}>
      <h2 className={css['head']}>
        <button type="button" className={css['toggle']} aria-expanded={isOpen} onClick={props.onPress}>
          <Icon name="chevron" />
          {colour && <span className={css['colour']} style={{ background: colour }} />}
          <span className={css['name']}>{name}</span>
          {count && <span className={css['count']}>{count}</span>}
        </button>
      </h2>
      {isOpen && cards.length > 0 && <div className={css['cards']}>{props.children}</div>}
      {isOpen && hint && <p className={css['hint']}>{hint}</p>}
    </section>
  );
}
