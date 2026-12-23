// What shared/data-dibels.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var getDibelsScores: typeof import('../../../shared/data-dibels.ts').getDibelsScores;
declare var getDibelsScore: typeof import('../../../shared/data-dibels.ts').getDibelsScore;
declare var saveDibelsScore: typeof import('../../../shared/data-dibels.ts').saveDibelsScore;
declare var loadDibelsScores: typeof import('../../../shared/data-dibels.ts').loadDibelsScores;
declare var DIBELS_PERIODS: typeof import('../../../shared/data-dibels.ts').DIBELS_PERIODS;
declare var _DIBELS_FIELDS: typeof import('../../../shared/data-dibels.ts')._DIBELS_FIELDS;
