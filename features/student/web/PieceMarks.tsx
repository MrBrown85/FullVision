import type { PieceStatus } from '../../../data-api/studentPieces.ts';
import { LABELS } from '../model/labels.ts';
import type { PieceScore } from '../model/pieces.ts';
import css from './PieceMarks.module.css';

export const StatusPill = ({ status }: { readonly status: PieceStatus | null }) =>
  status && (
    <span className={css['pill']} data-status={status}>
      {LABELS[status]}
    </span>
  );

/** A piece's score in its level's colour, with what stands under it. `gain` in its place: "+4% when it's in". */
export const Score = ({ score, gain = '' }: { readonly score: PieceScore; readonly gain?: string }) => (
  <span className={css['score']} data-look={score.look ?? undefined}>
    <b data-level={score.level || undefined}>{score.main}</b>
    {(gain || score.under) && <small>{gain || score.under}</small>}
  </span>
);
