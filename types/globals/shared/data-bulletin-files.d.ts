// What shared/data-bulletin-files.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var bulletinEditPatch: typeof import('../../../shared/data-bulletin-files.js').bulletinEditPatch;
declare var addBulletinFile: typeof import('../../../shared/data-bulletin-files.js').addBulletinFile;
declare var removeBulletinFile: typeof import('../../../shared/data-bulletin-files.js').removeBulletinFile;
declare var saveBulletinChanges: typeof import('../../../shared/data-bulletin-files.js').saveBulletinChanges;
declare var _bltDemoFiles: typeof import('../../../shared/data-bulletin-files.js')._bltDemoFiles;
declare var _bltDemoAddFile: typeof import('../../../shared/data-bulletin-files.js')._bltDemoAddFile;
declare var _bltDemoRemoveFile: typeof import('../../../shared/data-bulletin-files.js')._bltDemoRemoveFile;
