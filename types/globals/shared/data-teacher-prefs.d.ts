// What shared/data-teacher-prefs.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _configFromTeacher: typeof import('../../../shared/data-teacher-prefs.ts')._configFromTeacher;
declare var _notePrefSaves: typeof import('../../../shared/data-teacher-prefs.ts')._notePrefSaves;
