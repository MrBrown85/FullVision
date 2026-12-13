// What shared/data-student-records.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var getModules: typeof import('../../../shared/data-student-records.js').getModules;
declare var saveModules: typeof import('../../../shared/data-student-records.js').saveModules;
declare var _moduleSaveQueue: typeof import('../../../shared/data-student-records.js')._moduleSaveQueue;
declare var _moduleChanged: typeof import('../../../shared/data-student-records.js')._moduleChanged;
declare var _deleteRemovedModules: typeof import('../../../shared/data-student-records.js')._deleteRemovedModules;
declare var _persistModulesToCanonical: typeof import('../../../shared/data-student-records.js')._persistModulesToCanonical;
declare var getModuleById: typeof import('../../../shared/data-student-records.js').getModuleById;
declare var getNotes: typeof import('../../../shared/data-student-records.js').getNotes;
declare var _noteIds: typeof import('../../../shared/data-student-records.js')._noteIds;
declare var _noteSaveQueue: typeof import('../../../shared/data-student-records.js')._noteSaveQueue;
declare var saveNotes: typeof import('../../../shared/data-student-records.js').saveNotes;
declare var _persistNotesToCanonical: typeof import('../../../shared/data-student-records.js')._persistNotesToCanonical;
declare var getFlags: typeof import('../../../shared/data-student-records.js').getFlags;
declare var saveFlags: typeof import('../../../shared/data-student-records.js').saveFlags;
declare var isStudentFlagged: typeof import('../../../shared/data-student-records.js').isStudentFlagged;
declare var toggleFlag: typeof import('../../../shared/data-student-records.js').toggleFlag;
declare var getGoals: typeof import('../../../shared/data-student-records.js').getGoals;
declare var saveGoals: typeof import('../../../shared/data-student-records.js').saveGoals;
declare var getGoalDates: typeof import('../../../shared/data-student-records.js').getGoalDates;
declare var setGoalDate: typeof import('../../../shared/data-student-records.js').setGoalDate;
declare var _loadGoalDates: typeof import('../../../shared/data-student-records.js')._loadGoalDates;
declare var getCoreSelf: typeof import('../../../shared/data-student-records.js').getCoreSelf;
declare var saveCoreSelfAssessment: typeof import('../../../shared/data-student-records.js').saveCoreSelfAssessment;
declare var _loadCoreSelf: typeof import('../../../shared/data-student-records.js')._loadCoreSelf;
declare var getReflections: typeof import('../../../shared/data-student-records.js').getReflections;
declare var saveReflections: typeof import('../../../shared/data-student-records.js').saveReflections;
