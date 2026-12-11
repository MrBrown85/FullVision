// What shared/data-dibels.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _dibelsCount: typeof import('../../../shared/data-dibels.js')._dibelsCount;
declare var getDibelsScores: typeof import('../../../shared/data-dibels.js').getDibelsScores;
declare var getDibelsScore: typeof import('../../../shared/data-dibels.js').getDibelsScore;
declare var saveDibelsScore: typeof import('../../../shared/data-dibels.js').saveDibelsScore;
declare var loadDibelsScores: typeof import('../../../shared/data-dibels.js').loadDibelsScores;
