// What shared/data-student-records.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var getModules: typeof import('../../../shared/data-student-records.ts').getModules;
declare var saveModules: typeof import('../../../shared/data-student-records.ts').saveModules;
declare var _moduleSaveQueue: typeof import('../../../shared/data-student-records.ts')._moduleSaveQueue;
declare var getModuleById: typeof import('../../../shared/data-student-records.ts').getModuleById;
declare var getNotes: typeof import('../../../shared/data-student-records.ts').getNotes;
declare var _noteIds: typeof import('../../../shared/data-student-records.ts')._noteIds;
declare var _noteSaveQueue: typeof import('../../../shared/data-student-records.ts')._noteSaveQueue;
declare var saveNotes: typeof import('../../../shared/data-student-records.ts').saveNotes;
declare var getFlags: typeof import('../../../shared/data-student-records.ts').getFlags;
declare var saveFlags: typeof import('../../../shared/data-student-records.ts').saveFlags;
declare var isStudentFlagged: typeof import('../../../shared/data-student-records.ts').isStudentFlagged;
declare var toggleFlag: typeof import('../../../shared/data-student-records.ts').toggleFlag;
declare var getGoals: typeof import('../../../shared/data-student-records.ts').getGoals;
declare var saveGoals: typeof import('../../../shared/data-student-records.ts').saveGoals;
declare var getGoalDates: typeof import('../../../shared/data-student-records.ts').getGoalDates;
declare var setGoalDate: typeof import('../../../shared/data-student-records.ts').setGoalDate;
declare var getCoreSelf: typeof import('../../../shared/data-student-records.ts').getCoreSelf;
declare var saveCoreSelfAssessment: typeof import('../../../shared/data-student-records.ts').saveCoreSelfAssessment;
declare var getReflections: typeof import('../../../shared/data-student-records.ts').getReflections;
declare var saveReflections: typeof import('../../../shared/data-student-records.ts').saveReflections;
