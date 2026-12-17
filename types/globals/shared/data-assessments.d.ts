// What shared/data-assessments.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var getAssessments: typeof import('../../../shared/data-assessments.js').getAssessments;
declare var isDraftAssessment: typeof import('../../../shared/data-assessments.js').isDraftAssessment;
declare var getAssignedAssessments: typeof import('../../../shared/data-assessments.js').getAssignedAssessments;
declare var _assessmentsRekeyed: typeof import('../../../shared/data-assessments.js')._assessmentsRekeyed;
declare var _assessmentInClass: typeof import('../../../shared/data-assessments.js')._assessmentInClass;
declare var _rubricWorkSig: typeof import('../../../shared/data-assessments.js')._rubricWorkSig;
declare var _assessmentFieldsAgree: typeof import('../../../shared/data-assessments.js')._assessmentFieldsAgree;
declare var saveAssessments: typeof import('../../../shared/data-assessments.js').saveAssessments;
declare var _assessmentSaveQueue: typeof import('../../../shared/data-assessments.js')._assessmentSaveQueue;
declare var _assessmentDispatchQueue: typeof import('../../../shared/data-assessments.js')._assessmentDispatchQueue;
declare var _persistAssessmentsToCanonical: typeof import('../../../shared/data-assessments.js')._persistAssessmentsToCanonical;
declare var _assessmentChanged: typeof import('../../../shared/data-assessments.js')._assessmentChanged;
declare var _localCollabModeFromCanonical: typeof import('../../../shared/data-assessments.js')._localCollabModeFromCanonical;
declare var _canonicalCollabModeFromAssessment: typeof import('../../../shared/data-assessments.js')._canonicalCollabModeFromAssessment;
declare var _collabConfigFromAssessment: typeof import('../../../shared/data-assessments.js')._collabConfigFromAssessment;
declare var _canonicalCreateAssessment: typeof import('../../../shared/data-assessments.js')._canonicalCreateAssessment;
declare var _changedPatch: typeof import('../../../shared/data-assessments.js')._changedPatch;
declare var _canonicalUpdateAssessment: typeof import('../../../shared/data-assessments.js')._canonicalUpdateAssessment;
declare var _assessmentPatchOf: typeof import('../../../shared/data-assessments.js')._assessmentPatchOf;
declare var _assessmentFieldsPatchOf: typeof import('../../../shared/data-assessments.js')._assessmentFieldsPatchOf;
declare var _coreCompetencyIdsOf: typeof import('../../../shared/data-assessments.js')._coreCompetencyIdsOf;
declare var _canonicalDeleteAssessment: typeof import('../../../shared/data-assessments.js')._canonicalDeleteAssessment;
declare var _cleanOrphanedScores: typeof import('../../../shared/data-assessments.js')._cleanOrphanedScores;
declare var duplicateAssessment: typeof import('../../../shared/data-assessments.js').duplicateAssessment;
declare var saveAssessmentTags: typeof import('../../../shared/data-assessments.js').saveAssessmentTags;
declare var saveCollab: typeof import('../../../shared/data-assessments.js').saveCollab;
