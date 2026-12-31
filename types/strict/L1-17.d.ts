// Shapes shared by the files of strict-labels batch L1-17. Types only: nothing here runs.

/** A side of the report as ReportResponse.dock finds it and leaves it: the response's slip is pinned on one. */
export interface DockSide extends ROSide {
  from?: number;
  pinned?: { h: number; id?: string; size?: string; y?: number } | null;
}

/** The part's options the Parent / Guardian Response reads (report-response.js). */
export interface ResponseOptions {
  lines?: unknown;
  name?: unknown;
  cut?: unknown;
  due?: unknown;
  place?: unknown;
}

/** What report-blocks.js hands the response to print with. */
export interface ResponseHelpers {
  wording: ReportWording;
  say(s: string): string;
  intro(text: string, student: FvStudent): string;
  today: string;
}

/* ── Write Comments (teacher/report-wc-*.js) ── */
