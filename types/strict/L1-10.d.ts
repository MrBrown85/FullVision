/* Shapes shared by batch L1-10 (Add Work's split files and the Assignments cards). */

/** A piece of a student's work for another assessment of their class (AwcStage.late). */
export interface AwcLate {
  t: AwcTarget & { key: string };
  piece: AwcPiece;
}

/** What AwcStage.holder finds: the piece, its student and its target. */
export interface AwcHeldBy {
  t: AwcTarget;
  sid: string;
  piece: AwcPiece;
}
