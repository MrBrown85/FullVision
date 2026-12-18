// Shapes shared by the writing files labelled in batch L0-04 (shared/writing-*.js, word-writing.js).

/** One run of the writing: its words and marks. */
export interface WritingRun {
  x: string;
  b?: boolean;
  i?: boolean;
  u?: boolean;
  a?: string;
  h?: string;
  sup?: boolean;
  sub?: boolean;
}

/** The marks a run carries, as the paste cleaner gathers them (a run without its words). */
export type PasteMarks = Omit<WritingRun, 'x'>;

/** One list item. */
export interface WritingItem {
  c: WritingRun[];
  lvl?: number;
}

/** One block of the writing: a paragraph, heading, list or table. */
export interface WritingBlock {
  t: string;
  c?: WritingRun[];
  items?: WritingItem[];
  rows?: { c: WritingRun[] }[][];
}

/** The line a paste builder is filling. */
export interface PasteLine {
  kind: string;
  t: string | null;
  lvl: number | null;
  runs: WritingRun[];
  space: boolean;
}

/** The paste builder (shared/writing-paste-lines.ts): text in, a document out. */
export interface PasteBuilder {
  cell: boolean;
  blocks: WritingBlock[];
  line: PasteLine | null;
  kinds: string[];
  item: { t: string; lvl: number } | null;
  lists: string[];
  lastList: WritingBlock | null;
  pre: boolean;
  cellRuns(): WritingRun[];
  text(s: string, marks: PasteMarks): void;
  br(): void;
  block(kind: string, isPre: boolean, fn: () => void): void;
  list(tag: string, fn: () => void): void;
  listItem(lvl: number | null, fn: () => void): void;
  wordItem(it: { t: string; lvl: number }, fn: () => void): void;
  table(el: Element, cellFn: (cell: Element, b: PasteBuilder) => void): void;
  done(trim: boolean): { v: 1; blocks: WritingBlock[] };
}

/** What the paste builder's constructor is, as the file's own `new` sees it. */
export type PasteBuilderCtor = new (cell: boolean) => PasteBuilder;

/** A whole writing document. */
export interface WritingDoc {
  v: 1;
  blocks: WritingBlock[];
}

/** One submission's writing as the grader holds it (shared/writing-work.ts). */
export interface WrittenWork {
  body?: WritingDoc;
  comments?: unknown[];
  rev?: number;
  waiting?: boolean;
  original?: number;
  failed?: boolean;
}

/** One file the transcriber downloads: its address, its pinned size and, when pinned, its hash. */
export interface ModelFile {
  url: string;
  bytes: number;
  sha256?: string;
}

/** The parts of the speech library (transformers.js) that shared/transcribe-worker.js sets. */
export interface SpeechLib {
  env: {
    allowRemoteModels: boolean;
    allowLocalModels: boolean;
    localModelPath: string;
    useBrowserCache: boolean;
    useWasmCache: boolean;
    useCustomCache: boolean;
    customCache: unknown;
    fetch: unknown;
    backends: {
      onnx: {
        wasm: { wasmBinary: ArrayBuffer; wasmPaths: { mjs: string }; numThreads: number; proxy: boolean };
      };
    };
  };
}

/** A page of work with its size (the grader's glance reads a missing size as no shape). */
export interface SizedPage {
  width: number;
  height: number;
}

/** The parts of a Sentry stack frame that shared/sentry-init.js clears or rewrites. */
export interface SentryFrame {
  filename?: unknown;
  abs_path?: unknown;
  vars?: unknown;
  context_line?: unknown;
  pre_context?: unknown;
  post_context?: unknown;
}

/** The parts of a Sentry breadcrumb that shared/sentry-init.js reads. */
export interface SentryBreadcrumb {
  category?: string;
  message?: unknown;
  data?: Record<string, unknown>;
}

/** An event's contexts: any name, with the trace's two ids typed. */
export type SentryContexts = Record<string, unknown> & { trace?: { trace_id?: unknown; span_id?: unknown } };

/** One exception on a Sentry event. */
export interface SentryException {
  value?: unknown;
  mechanism?: Record<string, unknown>;
  stacktrace?: { frames?: SentryFrame[] };
}

/** The parts of a Sentry event that shared/sentry-init.js reads or rewrites. */
export interface SentryEvent {
  attachments?: unknown;
  user?: unknown;
  extra?: unknown;
  tags?: unknown;
  contexts?: SentryContexts;
  request?: { url?: unknown; headers?: Record<string, string> };
  transaction?: unknown;
  message?: unknown;
  logentry?: { message?: unknown };
  exception?: { values?: SentryException[] };
  breadcrumbs?: (SentryBreadcrumb | null)[];
  sdk?: { settings?: Record<string, unknown> };
}

/** The four drafted descriptors for a competency, keyed 4 to 1 (shared/rubric-draft.ts). */
export interface LevelDraft {
  generic: boolean;
  levels: Record<string, string>;
  fromSaved?: boolean;
}

/** A teacher's saved wording for a competency: level number to text. */
export type SavedWording = Record<string, string>;

/** One column of a rubric's scale (shared/rubric-scale.ts): its number, name and the step it counts as. */
export interface RubricColumn {
  k: number;
  name: string;
  level: number;
  mod: number;
}

/** One of the ten FullVision steps a column can count as. */
export interface RubricStep {
  level: number;
  mod: number;
}

/** What rubric-scale.js reads from a rubric: its kind and its scale. The reads never touch the criteria. */
export interface ScaleHolder {
  kind?: string;
  scale?: RubricColumn[] | null;
}

/** What rubric-scale.js reads and sets on a rubric. */
export interface ScaleRubric extends ScaleHolder {
  criteria?: FvCriterion[];
}

/** A rubric that has its own scale. */
export interface ScaledRubric extends ScaleRubric {
  scale: RubricColumn[];
}

/** One English 12 scoring guide: a text for each of the six levels and its checkboxes. */
export interface ScoringGuide {
  key: string;
  name: string;
  help: string;
  criterion: string;
  levels: Record<number, [string, string[]]>;
}
