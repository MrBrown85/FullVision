// What shared/data-config-settings.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _resolveCanonicalCourseId: typeof import('../../../shared/data-config-settings.ts')._resolveCanonicalCourseId;
declare var _teacherPrefsPatchFromConfig: typeof import('../../../shared/data-config-settings.ts')._teacherPrefsPatchFromConfig;
declare var _DASHBOARD_PREF_MAPS: typeof import('../../../shared/data-config-settings.ts')._DASHBOARD_PREF_MAPS;
declare var _dashboardPrefsChange: typeof import('../../../shared/data-config-settings.ts')._dashboardPrefsChange;
declare var saveConfig: typeof import('../../../shared/data-config-settings.ts').saveConfig;
declare var getCourseConfig: typeof import('../../../shared/data-config-settings.ts').getCourseConfig;
declare var FV_SETTINGS_CHANGED_ONLY: typeof import('../../../shared/data-config-settings.ts').FV_SETTINGS_CHANGED_ONLY;
declare var _changedOnly: typeof import('../../../shared/data-config-settings.ts')._changedOnly;
declare var saveCourseConfig: typeof import('../../../shared/data-config-settings.ts').saveCourseConfig;
declare var _sendableCoursePatch: typeof import('../../../shared/data-config-settings.ts')._sendableCoursePatch;
declare var _isOldSettingsPatch: typeof import('../../../shared/data-config-settings.ts')._isOldSettingsPatch;
declare var _discardWrite: typeof import('../../../shared/data-config-settings.ts')._discardWrite;
declare var _classReadFromServer: typeof import('../../../shared/data-config-settings.ts')._classReadFromServer;
