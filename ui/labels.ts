// The fixed words the shared parts say. The web's parts and the Mac app both take them from here (Rules+Made.swift,
// `SharedLabels`), so a mark or a button reads the same on each.
export const LABELS = {
  dashboard: 'Dashboard',
  undo: 'Undo',
  cancel: 'Cancel',
  missing: 'Missing',
  excused: 'Excused',
  late: 'Late',
  missingMark: 'M',
  excusedMark: 'EXC',
  lateMark: 'L',
  separateMark: 'S',
  hidden: 'Hidden on screen.',
  show: 'Show',
  hide: 'Hide',
  offline: 'Offline. Changes will be saved when you reconnect.',
  updated: 'FullVision Was Updated',
} as const;
