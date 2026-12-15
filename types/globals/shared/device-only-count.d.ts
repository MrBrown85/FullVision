// What shared/device-only-count.js sets for other files to use through its bridge, as the type check sees it: the
// module's own types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var noteDeviceOnlyLoad: typeof import('../../../shared/device-only-count.js').noteDeviceOnlyLoad;
declare var noteDeviceOnlyLayout: typeof import('../../../shared/device-only-count.js').noteDeviceOnlyLayout;
