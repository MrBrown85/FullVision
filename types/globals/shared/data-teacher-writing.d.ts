// What shared/data-teacher-writing.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var addStudentWorkWriting: typeof import('../../../shared/data-teacher-writing.ts').addStudentWorkWriting;
declare var _demoOriginals: typeof import('../../../shared/data-teacher-writing.ts')._demoOriginals;
declare var keepStudentWorkOriginal: typeof import('../../../shared/data-teacher-writing.ts').keepStudentWorkOriginal;
declare var studentWorkOriginal: typeof import('../../../shared/data-teacher-writing.ts').studentWorkOriginal;
declare var studentWorkOriginalLink: typeof import('../../../shared/data-teacher-writing.ts').studentWorkOriginalLink;
