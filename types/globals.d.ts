/// <reference path="./audio-engine.d.ts" />
/// <reference path="./recordings-seam.d.ts" />
/// <reference path="./rec-student.d.ts" />
/// <reference path="./rec-teacher.d.ts" />
/// <reference path="./rec-phone.d.ts" />
/// <reference path="./rec-assign.d.ts" />
/// <reference path="./teams.d.ts" />
/// <reference path="./teams-teacher.d.ts" />
/// <reference path="./teams-student.d.ts" />
/// <reference path="./writing-marks.d.ts" />
/// <reference path="./transcripts.d.ts" />
/// <reference path="./rec-form.d.ts" />
// One file per slice of docs/plans/audio-submissions-plan.md, so two pull requests never edit the same lines here.
// Globals other files set with window.X = ..., which TypeScript can't see.
//
// This file holds only what no one file owns: the server-call types, the
// Supabase client's shape and what the page is given from outside the app.
// What a file sets is in types/globals/ at that file's own path, with .d.ts
// for .js (teacher/grader-view.ts sets GraderView: types/globals/teacher/
// grader-view.d.ts), so two pull requests that add or change two files'
// globals never edit the same lines. tsconfig.json reads types/**/*.d.ts, so
// a new file there needs no list. Nothing is added here unless no file owns
// it; tests/globals-split.test.js holds both rules.

// Server calls (shared/data-rpc-wrappers.ts). The database's own functions
// come from types/database.d.ts, which is generated.
type RpcFunctions = import('./database').Database['public']['Functions'];
type RpcName = keyof RpcFunctions;
// Any argument may be sent as null: PostgREST passes JSON null as SQL NULL.
// The generator types arguments without null, so this adds it back.
type RpcNullable<T> = { [K in keyof T]: T[K] | null };
type RpcArgs<N extends RpcName> = RpcNullable<RpcFunctions[N]['Args']>;
// What a caller hands the client to send: a jsonb argument (typed Json by the generator) is sent as the JSON of
// whatever shape the caller holds, so it is taken as it comes (a named interface is not assignable to Json).
type RpcSent<T> = { [K in keyof T]: (import('./database').Json extends T[K] ? unknown : T[K]) | null };
type RpcCallArgs<N extends RpcName> = RpcSent<RpcFunctions[N]['Args']>;
// What a call resolves with. error is Supabase's, or one the data layer
// makes (blocked, refused, handledSessionExpired); only those keys are named.
type RpcError = {
  message?: string;
  handledSessionExpired?: boolean;
  blocked?: boolean;
  [key: string]: unknown;
};
type RpcResult<N extends RpcName> = {
  data: RpcFunctions[N]['Returns'] | null;
  error: RpcError | null;
};
interface Window {
  // The curriculum index (curriculum_data.js).
  _CURRICULUM_DATA?: Record<string, unknown>;
}
// What each window.v2.upsert* call reads from its params (shared/data-rpc-wrappers.ts).
type V2UpsertSubjectParams = {
  id: string | null;
  courseId: string;
  name?: string;
  color?: string | null;
  displayOrder?: number | string | null;
};
type V2UpsertModuleParams = V2UpsertSubjectParams;
type V2UpsertCompetencyGroupParams = V2UpsertSubjectParams & { countsAsOne?: boolean | null };
type V2UpsertSectionParams = {
  id: string | null;
  subjectId: string;
  name?: string;
  color?: string | null;
  competencyGroupId?: string | null;
  displayOrder?: number | string | null;
};
type V2UpsertTagParams = {
  id: string | null;
  sectionId: string;
  label?: string;
  code?: string | null;
  iCanText?: string | null;
  displayOrder?: number | string | null;
  iCanStatements?: string[] | null;
  sourceText?: string | null;
  bankId?: string | null;
};
// The Supabase client (shared/supabase.ts), with only the members the data
// files call. A query is awaited for { data, error }; its rows hold the
// columns asked for, so each is optional.
type FvTables = import('./database').Database['public']['Tables'];
type FvTableName = keyof FvTables;
interface FvSupabaseQuery<Row> extends PromiseLike<{
  data: Row[] | null;
  error: RpcError | null;
}> {
  select<R = Row>(columns: string): FvSupabaseQuery<R>;
  eq(column: string, value: unknown): FvSupabaseQuery<Row>;
  in(column: string, values: unknown[]): FvSupabaseQuery<Row>;
}
interface FvSupabase {
  from<T extends FvTableName>(table: T): FvSupabaseQuery<Partial<FvTables[T]['Row']>>;
  auth: FvSupabaseAuth;
}
interface Window {
  // Set by the Netlify edge function (inject-env.js).
  __ENV?: { SUPABASE_URL?: string; SUPABASE_KEY?: string };
}
