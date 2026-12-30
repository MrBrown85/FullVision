// What shared/data-student-records.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var saveModules: typeof import('../../../shared/data-student-records.ts').saveModules;
declare var getModuleById: typeof import('../../../shared/data-student-records.ts').getModuleById;
declare var getNotes: typeof import('../../../shared/data-student-records.ts').getNotes;
declare var _noteIds: typeof import('../../../shared/data-student-records.ts')._noteIds;
declare var saveNotes: typeof import('../../../shared/data-student-records.ts').saveNotes;
declare var getFlags: typeof import('../../../shared/data-student-records.ts').getFlags;
declare var getGoals: typeof import('../../../shared/data-student-records.ts').getGoals;
declare var saveGoals: typeof import('../../../shared/data-student-records.ts').saveGoals;
declare var getGoalDates: typeof import('../../../shared/data-student-records.ts').getGoalDates;
declare var getCoreSelf: typeof import('../../../shared/data-student-records.ts').getCoreSelf;
declare var getReflections: typeof import('../../../shared/data-student-records.ts').getReflections;
declare var saveReflections: typeof import('../../../shared/data-student-records.ts').saveReflections;
