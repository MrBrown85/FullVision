// What shared/data-shape-upgrades.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var migrateStudent: typeof import('../../../shared/data-shape-upgrades.js').migrateStudent;
declare var migrateAllStudents: typeof import('../../../shared/data-shape-upgrades.js').migrateAllStudents;
declare var sortStudents: typeof import('../../../shared/data-shape-upgrades.js').sortStudents;
declare var _rubricKeySig: typeof import('../../../shared/data-shape-upgrades.js')._rubricKeySig;
declare var _rubricLegacyKeyIndex: typeof import('../../../shared/data-shape-upgrades.js')._rubricLegacyKeyIndex;
declare var _hasLegacyRubricKeys: typeof import('../../../shared/data-shape-upgrades.js')._hasLegacyRubricKeys;
declare var _migrateRubricScoreKeys: typeof import('../../../shared/data-shape-upgrades.js')._migrateRubricScoreKeys;
declare var getScores: typeof import('../../../shared/data-shape-upgrades.js').getScores;
declare var _scoreGuardDrop: typeof import('../../../shared/data-shape-upgrades.js')._scoreGuardDrop;
declare var _scoresOfLiveRows: typeof import('../../../shared/data-shape-upgrades.js')._scoresOfLiveRows;
declare var saveScores: typeof import('../../../shared/data-shape-upgrades.js').saveScores;
declare var restoreScoreCells: typeof import('../../../shared/data-shape-upgrades.js').restoreScoreCells;
