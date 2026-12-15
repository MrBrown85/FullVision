// What shared/data-withdrawn.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _withdrawnRecordFields: typeof import('../../../shared/data-withdrawn.js')._withdrawnRecordFields;
declare var getWithdrawnStudents: typeof import('../../../shared/data-withdrawn.js').getWithdrawnStudents;
declare var _saveWithdrawn: typeof import('../../../shared/data-withdrawn.js')._saveWithdrawn;
declare var _withdrawnIds: typeof import('../../../shared/data-withdrawn.js')._withdrawnIds;
declare var _takeStudentRecords: typeof import('../../../shared/data-withdrawn.js')._takeStudentRecords;
declare var _putStudentRecords: typeof import('../../../shared/data-withdrawn.js')._putStudentRecords;
declare var _studentWriteId: typeof import('../../../shared/data-withdrawn.js')._studentWriteId;
declare var withdrawStudent: typeof import('../../../shared/data-withdrawn.js').withdrawStudent;
declare var reenrolStudent: typeof import('../../../shared/data-withdrawn.js').reenrolStudent;
declare var deleteWithdrawnStudent: typeof import('../../../shared/data-withdrawn.js').deleteWithdrawnStudent;
declare var _applyBundleWithdrawn: typeof import('../../../shared/data-withdrawn.js')._applyBundleWithdrawn;
declare var forgetStudentServerState: typeof import('../../../shared/data-withdrawn.js').forgetStudentServerState;
declare var dropHeldStudentDeletes: typeof import('../../../shared/data-withdrawn.js').dropHeldStudentDeletes;
