/* Properties the split files put on the open page's state (AwsState, types/batch14-shapes.d.ts). */

/** What moving a page answers (AwsModel.move). */
interface AwsMoved {
  ok: boolean;
  reason: string;
  gone?: { at: number; sid: string } | null;
  unnamed?: string;
}

interface AwsModel {
  move(no: number, toAt: number, pos?: number | null): AwsMoved;
}

interface AwsModel {
  useSticker(at: number): boolean;
}
