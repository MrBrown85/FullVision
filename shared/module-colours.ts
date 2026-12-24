/* module-colours.ts: the colours a module can have, as they are stored with it. A new module takes the next one. The new
   FullVision's door reads them (data-api/workOrder.ts); teacher/page-assignments.ts keeps the same list until the switch. */
export const MODULE_COLOURS = [
  '#6366f1',
  '#06b6d4',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#8b5cf6',
  '#ec4899',
  '#14b8a6',
  '#f97316',
  '#64748b',
] as const;
