import type { ClassDetails } from '../../../data-api/classDetails.ts';
import type { PageStudent } from '../../../data-api/pageStudents.ts';
import { ACROSS, DOWN, STICKER_MARK, stickerClass, stickerName } from '../model/stickers.ts';
import { QrCode } from './QrCode.tsx';
import css from './StickerSheets.module.css';

/** One student's page of 80 stickers. */
export const StickerSheet = (props: {
  readonly of: ClassDetails;
  readonly student: PageStudent;
  readonly code: string;
  /** With lines to cut along, for plain paper. */
  readonly isPlain: boolean;
}) => (
  <div className={css['sheet']} data-plain={props.isPlain || undefined}>
    {Array.from({ length: ACROSS * DOWN }, (_, at) => (
      <div key={at} className={css['sticker']}>
        <QrCode text={STICKER_MARK + props.code} kind="sticker" />
        <div>
          <strong>{stickerName(props.student)}</strong>
          {stickerClass(props.of.name, props.of.block)}
        </div>
      </div>
    ))}
  </div>
);
