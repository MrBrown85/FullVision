/* The calls SscStage (types/batch22-shapes.d.ts) lacks, though the staging model it holds has them:
   AddWorkStage.run (shared/add-work-stage.ts) makes these on it. */

/** The same for AwcStage (types/desktop-batch11-shapes.d.ts). */
interface AwcStage {
  writes(): import('./L0-05.js').StageWrite[];
  setHad(sid: string, had: string, choice?: string | null): void;
  drop(sid: string): import('./L0-05.js').StagedPiece[];
}
