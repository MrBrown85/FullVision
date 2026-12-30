// What shared/data-config-settings.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var saveConfig: typeof import('../../../shared/data-config-settings.ts').saveConfig;
declare var getCourseConfig: typeof import('../../../shared/data-config-settings.ts').getCourseConfig;
declare var FV_SETTINGS_CHANGED_ONLY: typeof import('../../../shared/data-config-settings.ts').FV_SETTINGS_CHANGED_ONLY;
declare var saveCourseConfig: typeof import('../../../shared/data-config-settings.ts').saveCourseConfig;
declare var _sendableCoursePatch: typeof import('../../../shared/data-config-settings.ts')._sendableCoursePatch;
declare var _isOldSettingsPatch: typeof import('../../../shared/data-config-settings.ts')._isOldSettingsPatch;
declare var _discardWrite: typeof import('../../../shared/data-config-settings.ts')._discardWrite;
declare var _classReadFromServer: typeof import('../../../shared/data-config-settings.ts')._classReadFromServer;
