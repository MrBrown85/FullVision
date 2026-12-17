// What shared/data-demo.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _loadSeedScript: typeof import('../../../shared/data-demo.ts')._loadSeedScript;
declare var _applyDemoStudentPageAndDrafts: typeof import('../../../shared/data-demo.ts')._applyDemoStudentPageAndDrafts;
declare var applyDemoStudentPage: typeof import('../../../shared/data-demo.ts').applyDemoStudentPage;
declare var loadSeedIfNeeded: typeof import('../../../shared/data-demo.ts').loadSeedIfNeeded;
declare var resetDemoData: typeof import('../../../shared/data-demo.ts').resetDemoData;
declare var leaveDemoMode: typeof import('../../../shared/data-demo.ts').leaveDemoMode;
declare var leaveDemoUnsentText: typeof import('../../../shared/data-demo.ts').leaveDemoUnsentText;
