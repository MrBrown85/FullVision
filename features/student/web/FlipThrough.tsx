import type { KeyboardEvent, PointerEvent } from 'react';
import { useRef, useState } from 'react';
import { Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components';
import type { AssessmentId } from '../../../data-api/ids.ts';
import { CloseButton } from '../../../ui/CloseButton.tsx';
import { LABELS } from '../model/labels.ts';
import type { HandInCard } from '../model/work.ts';
import css from './FlipThrough.module.css';
import { askForPicture, usePicture } from './usePicture.ts';
import { useWays } from './ways.ts';

/** From this many pages, a strip of them shows to jump to. */
const STRIP_FROM = 3;
/** How far a finger goes to turn a page, in pixels. */
const SWIPE = 50;

export interface FlipPlace {
  readonly piece: number;
  readonly page: number;
}

/** The student's pages, large, one at a time. The arrow keys and a swipe turn the page; the arrows by the title go to the
 * next piece. */
export function FlipThrough(props: {
  readonly cards: readonly HandInCard[];
  readonly at: FlipPlace;
  readonly onGo: (at: FlipPlace) => void;
  readonly onGrade: (id: AssessmentId) => void;
  readonly onClose: () => void;
}) {
  const { cards, at, onGo, onClose } = props;
  const card = cards[at.piece] ?? cards[0];
  if (!card) return null;
  const { pages } = card.handIn;
  const turn = (by: 1 | -1) => {
    const page = at.page + by;
    if (page >= 0 && page < pages.length) onGo({ ...at, page });
  };
  const turnBy = ({ key }: KeyboardEvent) => {
    if (key === 'ArrowRight' || key === 'ArrowLeft') turn(key === 'ArrowRight' ? 1 : -1);
  };
  return (
    <ModalOverlay className={css['behind'] ?? ''} isOpen isDismissable onOpenChange={onClose}>
      <Modal className={css['box'] ?? ''}>
        <Dialog className={css['inside'] ?? ''}>
          {/* oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- the keys turn the page from any button in it */}
          <div className={css['view']} onKeyDown={turnBy}>
            <Head {...props} title={card.title} id={card.id} />
            <Pages card={card} at={at} onGo={onGo} onTurn={turn} />
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

type Flipping = Parameters<typeof FlipThrough>[0];

function Head(props: Flipping & { readonly title: string; readonly id: AssessmentId }) {
  const { cards, at, onGo } = props;
  const to = (piece: number) => (cards[piece] ? { piece, page: 0 } : null);
  return (
    <header className={css['head']}>
      <Arrow label={LABELS.previousPiece} to={to(at.piece - 1)} onGo={onGo} />
      <Heading slot="title" className={css['title'] ?? ''}>
        {props.title}
      </Heading>
      <Arrow label={LABELS.nextPiece} to={to(at.piece + 1)} onGo={onGo} isNext />
      <button type="button" className={css['grade']} onClick={() => props.onGrade(props.id)}>
        {LABELS.openInGrader}
      </button>
      <CloseButton label={LABELS.close} onClose={props.onClose} />
    </header>
  );
}

function Arrow(props: {
  readonly label: string;
  readonly to: FlipPlace | null;
  readonly onGo: (at: FlipPlace) => void;
  readonly isNext?: boolean;
}) {
  const { label, to } = props;
  return (
    <button
      type="button"
      className={css['arrow']}
      aria-label={label}
      aria-disabled={!to}
      onClick={() => to && props.onGo(to)}
    >
      {props.isNext ? '›' : '‹'}
    </button>
  );
}

interface PagesProps {
  readonly card: HandInCard;
  readonly at: FlipPlace;
  readonly onGo: (at: FlipPlace) => void;
  readonly onTurn: (by: 1 | -1) => void;
}

/** A finger that goes far enough across turns the page. */
function useSwipe(onTurn: PagesProps['onTurn']) {
  const began = useRef<number | null>(null);
  return {
    onPointerDown: ({ clientX, pointerType }: PointerEvent) => {
      began.current = pointerType === 'mouse' ? null : clientX;
    },
    onPointerUp: ({ clientX }: PointerEvent) => {
      const moved = began.current === null ? 0 : clientX - began.current;
      began.current = null;
      if (Math.abs(moved) > SWIPE) onTurn(moved < 0 ? 1 : -1);
    },
    onPointerCancel: () => {
      began.current = null;
    },
  };
}

function Pages({ card, at, onGo, onTurn }: PagesProps) {
  const { pages } = card.handIn;
  const swipe = useSwipe(onTurn);
  const to = (page: number) => (page >= 0 && page < pages.length ? { ...at, page } : null);
  const isSeveral = pages.length > 1;
  return (
    <>
      <div className={css['page']} {...swipe}>
        {isSeveral && <Arrow label={LABELS.previousPage} to={to(at.page - 1)} onGo={onGo} />}
        <Page key={pages[at.page]?.id} card={card} at={at.page} />
        {isSeveral && <Arrow label={LABELS.nextPage} to={to(at.page + 1)} onGo={onGo} isNext />}
      </div>
      <p className={css['count']} aria-live="polite">
        Page {at.page + 1} of {pages.length}
      </p>
      {pages.length >= STRIP_FROM && (
        <div className={css['strip']}>
          {pages.map((page, index) => (
            <button
              key={page.id}
              type="button"
              aria-label={`Page ${index + 1}`}
              aria-current={index === at.page || undefined}
              onClick={() => onGo({ ...at, page: index })}
            >
              {index + 1}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

/** The page whole. Its small picture stands in until it is here, and the pages either side are asked for too. */
function Page({ card, at }: { readonly card: HandInCard; readonly at: number }) {
  const { classId, studentId } = useWays();
  const { pages } = card.handIn;
  const cell = { classId, studentId, assessmentId: card.id };
  const page = pages[at];
  if (!page) return null;
  return (
    <Whole
      cell={cell}
      id={page.id}
      beside={[pages[at - 1]?.id, pages[at + 1]?.id]}
      alt={`Page ${at + 1} of ${card.title}`}
    />
  );
}

function Whole(props: {
  readonly cell: Parameters<typeof usePicture>[0];
  readonly id: Parameters<typeof usePicture>[1];
  readonly beside: readonly (Parameters<typeof usePicture>[1] | undefined)[];
  readonly alt: string;
}) {
  const { cell, id, beside, alt } = props;
  const whole = usePicture(cell, id, 'page');
  const small = usePicture(cell, id, 'thumb');
  const [isLoaded, setIsLoaded] = useState(false);
  if (whole === null) return <p className={css['failed']}>{LABELS.pictureFailed}</p>;
  const ready = () => {
    setIsLoaded(true);
    for (const next of beside) if (next) askForPicture(cell, next, 'page');
  };
  return (
    <span className={css['whole']}>
      {!isLoaded && small && <img src={small} alt="" />}
      {whole && <img src={whole} alt={alt} hidden={!isLoaded} onLoad={ready} draggable={false} />}
    </span>
  );
}
