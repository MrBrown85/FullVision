import { ActionMenu } from '../../../ui/ActionMenu.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { LABELS } from '../model/labels.ts';
import type { PieceShown, SheetShown } from '../model/split.ts';
import { SCAN_PAGE } from './drops.ts';
import { Picture } from './Picture.tsx';
import type { PieceActs } from './usePieceActs.ts';
import css from './Sheets.module.css';
import type { Split } from './useSplit.ts';

interface Props {
  readonly sheets: readonly SheetShown[];
  /** Null when every page is left out. */
  readonly piece: PieceShown | null;
  readonly split: Split;
  readonly acts: PieceActs;
  readonly onDrag: (no: number | null) => void;
}

/** A piece's pages, with the blank ones left out dimmed in their places. */
export const Sheets = (props: Props) => (
  <div
    className={css['strip']}
    role="group"
    aria-label={props.piece ? `Pages of piece ${props.piece.at + 1}` : LABELS.pieces}
  >
    {props.sheets.map(sheet =>
      sheet.isOut || !props.piece ? (
        <button
          key={sheet.no}
          type="button"
          className={css['out']}
          aria-label={`Page ${sheet.no}, blank, left out. Keep it.`}
          title={LABELS.keepPage}
          data-sheet={sheet.no}
          onClick={() => props.acts.onKeep(sheet, true)}
        >
          <Picture of={props.split.pages.get(sheet.no)?.thumb} />
          <span className={css['outWords']}>{LABELS.blankOut}</span>
        </button>
      ) : (
        <SheetOf key={sheet.no} {...props} piece={props.piece} sheet={sheet} />
      ),
    )}
  </div>
);

function SheetOf(props: Props & { readonly piece: PieceShown; readonly sheet: SheetShown }) {
  const { sheet, split, acts, onDrag } = props;
  const { turning, pages } = split;
  const { no } = sheet;
  return (
    <div
      className={css['sheet']}
      data-sheet={no}
      data-upside={sheet.isUpsideDown || undefined}
      draggable={!turning.isTurningEvery}
      onDragStart={event => {
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData(SCAN_PAGE, `${no}`);
        onDrag(no);
      }}
      onDragEnd={() => onDrag(null)}
    >
      <Picture of={pages.get(no)?.thumb} />
      <span className={css['no']}>{no}</span>
      <div className={css['acts']}>
        <button
          type="button"
          className={css['turn']}
          aria-label={turning.isTurning(no) ? `Turning page ${no}` : `Turn page ${no}`}
          title={LABELS.turn}
          aria-disabled={turning.isTurning(no) || turning.isTurningEvery || undefined}
          onClick={() => turning.turnOne(no)}
        >
          <Icon name="revise" />
        </button>
        <span className={css['menu']}>
          <ActionMenu label={`Page ${no}: See Full Size or Move`} actions={movesOf(props)}>
            <Icon name="more" />
          </ActionMenu>
        </span>
      </div>
      {sheet.isUpsideDown && <span className={css['upside']}>{LABELS.upsideDown}</span>}
      {sheet.mayLeaveOut && (
        <button
          type="button"
          className={css['leave']}
          aria-label={`Leave out page ${no}, blank`}
          onClick={() => acts.onKeep(sheet, false)}
        >
          {LABELS.leaveOut}
        </button>
      )}
    </div>
  );
}

/** See Full Size, and each other piece the page could go to. None while every page is turning. */
function movesOf({ piece, sheet, split, acts }: Props & { readonly piece: PieceShown; readonly sheet: SheetShown }) {
  const see = { name: LABELS.seeFull, onChoose: () => acts.onSee(piece, sheet.no) };
  if (split.turning.isTurningEvery) return [see];
  const others = split.page.pieces.filter(({ at, isFull }) => at !== piece.at && !isFull);
  const moves = others.map(({ at, makeIt, pages }) => {
    // Two pieces with one name are told apart by their numbers.
    const isOne = others.filter(other => other.makeIt === makeIt).length === 1;
    const name = isOne ? makeIt : `Make It Page ${pages.length + 1} of Piece ${at + 1}`;
    return { name, onChoose: () => split.movePage(sheet.no, at) };
  });
  return [see, ...moves];
}
