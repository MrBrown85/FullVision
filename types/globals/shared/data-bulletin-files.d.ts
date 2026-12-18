// What shared/data-bulletin-files.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var bulletinEditPatch: typeof import('../../../shared/data-bulletin-files.ts').bulletinEditPatch;
declare var addBulletinFile: typeof import('../../../shared/data-bulletin-files.ts').addBulletinFile;
declare var removeBulletinFile: typeof import('../../../shared/data-bulletin-files.ts').removeBulletinFile;
declare var saveBulletinChanges: typeof import('../../../shared/data-bulletin-files.ts').saveBulletinChanges;
