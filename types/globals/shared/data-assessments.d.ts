// What shared/data-assessments.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var getAssessments: typeof import('../../../shared/data-assessments.ts').getAssessments;
declare var getAssignedAssessments: typeof import('../../../shared/data-assessments.ts').getAssignedAssessments;
declare var _assessmentsRekeyed: typeof import('../../../shared/data-assessments.ts')._assessmentsRekeyed;
declare var _assessmentInClass: typeof import('../../../shared/data-assessments.ts')._assessmentInClass;
declare var _rubricWorkSig: typeof import('../../../shared/data-assessments.ts')._rubricWorkSig;
declare var _assessmentFieldsAgree: typeof import('../../../shared/data-assessments.ts')._assessmentFieldsAgree;
declare var saveAssessments: typeof import('../../../shared/data-assessments.ts').saveAssessments;
declare var _assessmentDispatchQueue: typeof import('../../../shared/data-assessments.ts')._assessmentDispatchQueue;
declare var _localCollabModeFromCanonical: typeof import('../../../shared/data-assessments.ts')._localCollabModeFromCanonical;
declare var _canonicalCollabModeFromAssessment: typeof import('../../../shared/data-assessments.ts')._canonicalCollabModeFromAssessment;
declare var _collabConfigFromAssessment: typeof import('../../../shared/data-assessments.ts')._collabConfigFromAssessment;
declare var _coreCompetencyIdsOf: typeof import('../../../shared/data-assessments.ts')._coreCompetencyIdsOf;
declare var _cleanOrphanedScores: typeof import('../../../shared/data-assessments.ts')._cleanOrphanedScores;
