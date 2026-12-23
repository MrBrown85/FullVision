// What shared/data-local-to-server.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _migrateCourseDataLocalToCanonical: typeof import('../../../shared/data-local-to-server.ts')._migrateCourseDataLocalToCanonical;
