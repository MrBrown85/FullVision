// What shared/data-write-scores.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var scoreTypeFor: typeof import('../../../shared/data-write-scores.js').scoreTypeFor;
declare var _upsertScoreOne: typeof import('../../../shared/data-write-scores.js')._upsertScoreOne;
declare var _rememberScoreCell: typeof import('../../../shared/data-write-scores.js')._rememberScoreCell;
declare var _reportScoreWriteFailure: typeof import('../../../shared/data-write-scores.js')._reportScoreWriteFailure;
declare var _persistScoreToCanonical: typeof import('../../../shared/data-write-scores.js')._persistScoreToCanonical;
declare var _persistStatusDiffToCanonical: typeof import('../../../shared/data-write-scores.js')._persistStatusDiffToCanonical;
