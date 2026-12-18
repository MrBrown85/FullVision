// What shared/loading-screen.ts sets for other files to use, as the type check sees it.
// Set on window by shared/loading-screen.ts; read by name in files not type-checked yet.
declare var FVLoading: {
  html(kind: string, label?: string | null, inline?: boolean): string;
  start(root: ParentNode | null | undefined, kind: string): void;
  LINES: Record<string, string[]>;
};
