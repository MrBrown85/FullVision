// What shared/data-shape-upgrades.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var migrateStudent: typeof import('../../../shared/data-shape-upgrades.ts').migrateStudent;
declare var migrateAllStudents: typeof import('../../../shared/data-shape-upgrades.ts').migrateAllStudents;
declare var sortStudents: typeof import('../../../shared/data-shape-upgrades.ts').sortStudents;
declare var _rubricKeySig: typeof import('../../../shared/data-shape-upgrades.ts')._rubricKeySig;
declare var _rubricLegacyKeyIndex: typeof import('../../../shared/data-shape-upgrades.ts')._rubricLegacyKeyIndex;
declare var _hasLegacyRubricKeys: typeof import('../../../shared/data-shape-upgrades.ts')._hasLegacyRubricKeys;
declare var _migrateRubricScoreKeys: typeof import('../../../shared/data-shape-upgrades.ts')._migrateRubricScoreKeys;
declare var getScores: typeof import('../../../shared/data-shape-upgrades.ts').getScores;
declare var saveScores: typeof import('../../../shared/data-shape-upgrades.ts').saveScores;
declare var restoreScoreCells: typeof import('../../../shared/data-shape-upgrades.ts').restoreScoreCells;
