// What shared/data-demo.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _loadSeedScript: typeof import('../../../shared/data-demo.js')._loadSeedScript;
declare var _applyDemoStudentPageAndDrafts: typeof import('../../../shared/data-demo.js')._applyDemoStudentPageAndDrafts;
declare var DEMO_STUDENT_KEY: typeof import('../../../shared/data-demo.js').DEMO_STUDENT_KEY;
declare var DEMO_STUDENT_CLASS: typeof import('../../../shared/data-demo.js').DEMO_STUDENT_CLASS;
declare var applyDemoStudentPage: typeof import('../../../shared/data-demo.js').applyDemoStudentPage;
declare var loadSeedIfNeeded: typeof import('../../../shared/data-demo.js').loadSeedIfNeeded;
declare var resetDemoData: typeof import('../../../shared/data-demo.js').resetDemoData;
declare var leaveDemoMode: typeof import('../../../shared/data-demo.js').leaveDemoMode;
declare var leaveDemoUnsentText: typeof import('../../../shared/data-demo.js').leaveDemoUnsentText;
