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
  setStickers(
    map: Record<number, import('./L0-05.js').ScanSticker>,
    inside: Record<number, string>,
    read: Record<number, boolean>,
  ): void;
  useSticker(at: number): boolean;
}

/* Two classes and a late paper (teacher/add-work-two-classes.ts): what the staging model and the tray answer. */
interface AwcStage {
  addClass(given: AwcClassRead): unknown;
  holder(pid: string): import('./L1-10.js').AwcHeldBy | null;
  setFor(sid: string, pid: string, aid: string): { ok: boolean; reason?: string; piece?: AwcPiece };
  removeClass(): AwcPiece[];
  late(sid: string): import('./L1-10.js').AwcLate[];
}
