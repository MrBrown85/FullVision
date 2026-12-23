// What shared/data-lookups.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _assessmentById: typeof import('../../../shared/data-lookups.ts')._assessmentById;
declare var _rubricForAssessment: typeof import('../../../shared/data-lookups.ts')._rubricForAssessment;
declare var _rubricCriterionById: typeof import('../../../shared/data-lookups.ts')._rubricCriterionById;
declare var _noteOnlyScoreKey: typeof import('../../../shared/data-lookups.ts')._noteOnlyScoreKey;
declare var scoreKeyInfo: typeof import('../../../shared/data-lookups.ts').scoreKeyInfo;
declare var _rubricKeyedScores: typeof import('../../../shared/data-lookups.ts')._rubricKeyedScores;
declare var _rubricsRev: typeof import('../../../shared/data-lookups.ts')._rubricsRev;
declare var _noteRubricsSet: typeof import('../../../shared/data-lookups.ts')._noteRubricsSet;
