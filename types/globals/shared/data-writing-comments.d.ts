// What shared/data-writing-comments.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var getWritingComments: typeof import('../../../shared/data-writing-comments.ts').getWritingComments;
declare var saveWritingComments: typeof import('../../../shared/data-writing-comments.ts').saveWritingComments;
declare var writingCommentsWaiting: typeof import('../../../shared/data-writing-comments.ts').writingCommentsWaiting;
declare var writingCommented: typeof import('../../../shared/data-writing-comments.ts').writingCommented;
declare var giveWritingComments: typeof import('../../../shared/data-writing-comments.ts').giveWritingComments;
