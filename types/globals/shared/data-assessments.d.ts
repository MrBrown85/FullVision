// What shared/data-assessments.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var getAssessments: typeof import('../../../shared/data-assessments.ts').getAssessments;
declare var isDraftAssessment: typeof import('../../../shared/data-assessments.ts').isDraftAssessment;
declare var getAssignedAssessments: typeof import('../../../shared/data-assessments.ts').getAssignedAssessments;
declare var _assessmentsRekeyed: typeof import('../../../shared/data-assessments.ts')._assessmentsRekeyed;
declare var _assessmentInClass: typeof import('../../../shared/data-assessments.ts')._assessmentInClass;
declare var _rubricWorkSig: typeof import('../../../shared/data-assessments.ts')._rubricWorkSig;
declare var _assessmentFieldsAgree: typeof import('../../../shared/data-assessments.ts')._assessmentFieldsAgree;
declare var saveAssessments: typeof import('../../../shared/data-assessments.ts').saveAssessments;
declare var _assessmentSaveQueue: typeof import('../../../shared/data-assessments.ts')._assessmentSaveQueue;
declare var _assessmentDispatchQueue: typeof import('../../../shared/data-assessments.ts')._assessmentDispatchQueue;
declare var _persistAssessmentsToCanonical: typeof import('../../../shared/data-assessments.ts')._persistAssessmentsToCanonical;
declare var _assessmentChanged: typeof import('../../../shared/data-assessments.ts')._assessmentChanged;
declare var _localCollabModeFromCanonical: typeof import('../../../shared/data-assessments.ts')._localCollabModeFromCanonical;
declare var _canonicalCollabModeFromAssessment: typeof import('../../../shared/data-assessments.ts')._canonicalCollabModeFromAssessment;
declare var _collabConfigFromAssessment: typeof import('../../../shared/data-assessments.ts')._collabConfigFromAssessment;
declare var _canonicalCreateAssessment: typeof import('../../../shared/data-assessments.ts')._canonicalCreateAssessment;
declare var _changedPatch: typeof import('../../../shared/data-assessments.ts')._changedPatch;
declare var _canonicalUpdateAssessment: typeof import('../../../shared/data-assessments.ts')._canonicalUpdateAssessment;
declare var _assessmentPatchOf: typeof import('../../../shared/data-assessments.ts')._assessmentPatchOf;
declare var _assessmentFieldsPatchOf: typeof import('../../../shared/data-assessments.ts')._assessmentFieldsPatchOf;
declare var _coreCompetencyIdsOf: typeof import('../../../shared/data-assessments.ts')._coreCompetencyIdsOf;
declare var _canonicalDeleteAssessment: typeof import('../../../shared/data-assessments.ts')._canonicalDeleteAssessment;
declare var _cleanOrphanedScores: typeof import('../../../shared/data-assessments.ts')._cleanOrphanedScores;
declare var duplicateAssessment: typeof import('../../../shared/data-assessments.ts').duplicateAssessment;
declare var saveAssessmentTags: typeof import('../../../shared/data-assessments.ts').saveAssessmentTags;
declare var saveCollab: typeof import('../../../shared/data-assessments.ts').saveCollab;
