import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components';
import { askForSentWork, readAssignments } from '../../../data-api/classAssignments.ts';
import { readClass } from '../../../data-api/classes.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import button from '../../../ui/Button.module.css';
import { Icon } from '../../../ui/Icon.tsx';
import { Picker } from '../../../ui/Picker.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import { useQuestion } from '../../../ui/useQuestion.tsx';
import { LABELS } from '../model/labels.ts';
import { wallReturn, wallReturned } from '../model/returning.ts';
import type { Wall, WallShow, WallSort } from '../model/wall.ts';
import { firstSort, readWall, WALL_SORTS } from '../model/wall.ts';
import type { WallShows } from './WallCard.tsx';
import { WallCard } from './WallCard.tsx';
import css from './WorkWall.module.css';

export interface WallProps extends WallShows {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
  /** What it opens on. */
  readonly firstShow: WallShow;
  /** Add Work's own page. */
  readonly addWorkPage: string;
  /** Opens the Grader on those shown, in the order shown. */
  readonly onGrade: (students: readonly StudentId[], first: StudentId, opener: HTMLElement) => void;
  readonly onClose: () => void;
}

function useWall({ classId, assessmentId, firstShow }: Pick<WallProps, 'classId' | 'assessmentId' | 'firstShow'>) {
  const [sort, setSort] = useState<WallSort>(() => firstSort(classId, assessmentId));
  const [show, setShow] = useState<WallShow>(firstShow);
  const [by, setBy] = useState('');
  const wall = useDoor(() => readWall(classId, assessmentId, sort, show, by));
  useEffect(() => {
    askForSentWork(classId).catch(reportError); // what came in since the class was opened
  }, [classId]);
  return { wall, sort, setSort, show, setShow, by, setBy };
}

/** Every student's work on one assessment, side by side, over the page. */
export function WorkWall(props: WallProps) {
  const { classId, assessmentId, onClose } = props;
  const view = useWall(props);
  const { wall } = view;
  const title = useDoor(() => readAssignments(classId).find(({ id }) => id === assessmentId)?.title);
  const name = useDoor(() => readClass(classId)?.name);
  return (
    <ModalOverlay className={css['behind'] ?? ''} isOpen onOpenChange={onClose}>
      <Modal className={css['page'] ?? ''}>
        <Dialog className={css['inside'] ?? ''}>
          <header className={css['bar']}>
            <button
              type="button"
              className={css['back']}
              aria-label={LABELS.back}
              title={LABELS.back}
              onClick={onClose}
            >
              <Icon name="next" />
            </button>
            <div className={css['titles']}>
              <Heading slot="title" className={css['title'] ?? ''}>
                {LABELS.workWall}
              </Heading>
              <p>{[title, name].filter(Boolean).join(' · ')}</p>
            </div>
            <Bar {...props} view={view} title={title ?? ''} />
          </header>
          <Filters view={view} />
          <Groups wall={wall}>
            {card => (
              <WallCard
                key={card.studentId}
                card={card}
                picture={props.picture}
                writing={props.writing}
                rubric={props.rubric}
                onOpen={opener => props.onGrade(wall.order, card.studentId, opener)}
              />
            )}
          </Groups>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

interface Viewed {
  readonly view: ReturnType<typeof useWall>;
}

/** Gives every grade waiting on the work to its students, once the teacher has seen whose. */
function ReturnButton({ classId, assessmentId, title }: Pick<WallProps, 'classId' | 'assessmentId'> & Titled) {
  const waiting = useDoor(() => wallReturn(classId, assessmentId, title));
  const { box, ask } = useQuestion();
  const giveBack = async () => {
    if (waiting && (await ask(waiting.question))) wallReturned(classId, assessmentId);
  };
  return (
    <>
      {waiting && (
        <button type="button" className={button['outline']} onClick={() => void giveBack().catch(reportError)}>
          {waiting.label}
        </button>
      )}
      {box}
    </>
  );
}

interface Titled {
  readonly title: string;
}

function Bar({ view, addWorkPage, onGrade, ...work }: WallProps & Viewed & Titled) {
  const { order } = view.wall;
  const [first] = order;
  return (
    <div className={css['ways']}>
      <span className={css['label']} aria-hidden>
        {LABELS.sort}
      </span>
      <Segments
        label={LABELS.sort}
        kind="toggles"
        segments={WALL_SORTS}
        chosen={view.sort}
        onChoose={sort => view.setSort(sort)}
      />
      <a className={button['outline']} href={addWorkPage}>
        {LABELS.addWork}
      </a>
      <ReturnButton {...work} />
      <button
        type="button"
        className={`${button['main']} ${css['grade']}`}
        disabled={!first}
        onClick={event => first && onGrade(order, first, event.currentTarget)}
      >
        <Icon name="play" />
        {LABELS.gradeInOrder}
      </button>
    </div>
  );
}

/** A second press on the one that is on shows everyone again. */
const Filters = ({ view }: Viewed) => (
  <div className={css['filters']}>
    <div className={css['chips']} role="group" aria-label={LABELS.show}>
      {view.wall.chips.map(({ id, name, count, level }) => (
        <button
          key={id}
          type="button"
          className={css['chip']}
          data-level={level || undefined}
          data-work={level === 0 && id !== 'all' ? true : undefined}
          aria-pressed={id === view.show}
          onClick={() => view.setShow(id === view.show ? 'all' : id)}
        >
          {level > 0 && <span className={css['dot']} />}
          {name} {count}
        </button>
      ))}
    </div>
    {view.wall.by && (
      <span className={css['by']}>
        <span className={css['label']} aria-hidden>
          {view.wall.by.label}
        </span>
        <Picker
          label={view.wall.by.label}
          isSmall
          choices={view.wall.by.choices}
          chosen={view.by}
          onChoose={view.setBy}
        />
      </span>
    )}
  </div>
);

const Groups = (props: {
  readonly wall: Wall;
  readonly children: (card: Wall['groups'][number]['cards'][number]) => ReactNode;
}) => (
  <div className={css['scroll']}>
    {!props.wall.order.length && <p className={css['none']}>{LABELS.noneMatch}</p>}
    {props.wall.groups.map(({ key, name, level, count, cards }) => (
      <section key={key} className={css['group']} aria-label={name || LABELS.all}>
        {name && (
          <h3>
            {level > 0 && <span className={css['dot']} data-level={level} />}
            {name} <span>{count}</span>
          </h3>
        )}
        <div className={css['cards']}>{cards.map(props.children)}</div>
      </section>
    ))}
  </div>
);
