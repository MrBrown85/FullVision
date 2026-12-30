// What shared/data-shape-upgrades.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var sortStudents: typeof import('../../../shared/data-shape-upgrades.ts').sortStudents;
declare var _rubricKeySig: typeof import('../../../shared/data-shape-upgrades.ts')._rubricKeySig;
declare var getScores: typeof import('../../../shared/data-shape-upgrades.ts').getScores;
declare var saveScores: typeof import('../../../shared/data-shape-upgrades.ts').saveScores;
declare var restoreScoreCells: typeof import('../../../shared/data-shape-upgrades.ts').restoreScoreCells;
