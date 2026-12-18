// What shared/data-write-scores.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var scoreTypeFor: typeof import('../../../shared/data-write-scores.ts').scoreTypeFor;
declare var _upsertScoreOne: typeof import('../../../shared/data-write-scores.ts')._upsertScoreOne;
declare var _rememberScoreCell: typeof import('../../../shared/data-write-scores.ts')._rememberScoreCell;
declare var _reportScoreWriteFailure: typeof import('../../../shared/data-write-scores.ts')._reportScoreWriteFailure;
declare var _persistScoreToCanonical: typeof import('../../../shared/data-write-scores.ts')._persistScoreToCanonical;
declare var _persistStatusDiffToCanonical: typeof import('../../../shared/data-write-scores.ts')._persistStatusDiffToCanonical;
