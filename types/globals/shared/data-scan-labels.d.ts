// What shared/data-scan-labels.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var SCAN_LABEL_REFUSED: typeof import('../../../shared/data-scan-labels.ts').SCAN_LABEL_REFUSED;
declare var _demoScanCodesTaken: typeof import('../../../shared/data-scan-labels.ts')._demoScanCodesTaken;
declare var listScanLabels: typeof import('../../../shared/data-scan-labels.ts').listScanLabels;
declare var issueScanLabels: typeof import('../../../shared/data-scan-labels.ts').issueScanLabels;
declare var reissueScanLabel: typeof import('../../../shared/data-scan-labels.ts').reissueScanLabel;
