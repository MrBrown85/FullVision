// What shared/data-rubrics.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var getRubrics: typeof import('../../../shared/data-rubrics.ts').getRubrics;
declare var rubricStyle: typeof import('../../../shared/data-rubrics.ts').rubricStyle;
declare var _loadCanonicalRubrics: typeof import('../../../shared/data-rubrics.ts')._loadCanonicalRubrics;
declare var _canonicalRubricRowsToCache: typeof import('../../../shared/data-rubrics.ts')._canonicalRubricRowsToCache;
declare var _resendRubricLinks: typeof import('../../../shared/data-rubrics.ts')._resendRubricLinks;
declare var saveRubrics: typeof import('../../../shared/data-rubrics.ts').saveRubrics;
declare var getRubricById: typeof import('../../../shared/data-rubrics.ts').getRubricById;
declare var getRubricChecks: typeof import('../../../shared/data-rubrics.ts').getRubricChecks;
declare var moveRubricScores: typeof import('../../../shared/data-rubrics.ts').moveRubricScores;
declare var getRubricCheckIds: typeof import('../../../shared/data-rubrics.ts').getRubricCheckIds;
declare var _setRubricCheckOne: typeof import('../../../shared/data-rubrics.ts')._setRubricCheckOne;
declare var getRubricPrints: typeof import('../../../shared/data-rubrics.ts').getRubricPrints;
declare var getCompetencyDescriptor: typeof import('../../../shared/data-rubrics.ts').getCompetencyDescriptor;
