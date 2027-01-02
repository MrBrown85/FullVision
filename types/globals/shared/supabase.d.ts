// What shared/supabase.ts sets for other files to use, as the type check sees it.
// What a caller hands the client to send: a jsonb argument (typed Json by the generator) is sent as the JSON of
// whatever shape the caller holds, so it is taken as it comes (a named interface is not assignable to Json).
type RpcSent<T> = { [K in keyof T]: (import('../../database').Json extends T[K] ? unknown : T[K]) | null };
type RpcCallArgs<N extends RpcName> = RpcSent<RpcFunctions[N]['Args']>;
type FvTables = import('../../database').Database['public']['Tables'];
type FvTableName = keyof FvTables;
// Set by shared/supabase.ts (window.getSupabase): the client, or null.
declare function getSupabase(): FvSupabase | null;
// shared/supabase.ts sets these on window; the data files call them by name.
declare function refreshSupabaseSession(): Promise<FvAuthResult>;
declare function renewSession(): Promise<boolean>;
declare function showSessionExpiredToast(): void;
declare function isDemoMode(): boolean;
declare function signOut(opts?: { redirect?: string }): Promise<void>;
// Set on window by shared/supabase.ts.
declare var __fvClientId: string | undefined;
declare var _supabase: FvSupabase | null | undefined;
declare var getCurrentUser: () => Promise<FvAuthUser | null>;
declare var isSigningOut: () => boolean;
declare var onAuthChange: (callback: (user: FvAuthUser | null, event: string) => void) => FvAuthListener | undefined;
declare var requireAuth: () => Promise<void>;
declare var resendSignUpEmail: (email: string) => Promise<void>;
declare var signIn: (email: string, password: string) => Promise<FvAuthResult>;
declare var signInWithApple: () => Promise<void>;
declare var signInWithGoogle: () => Promise<void>;
declare var signUp: (email: string, password: string, displayName: string) => Promise<FvAuthResult>;

// The Supabase client's other members (shared/supabase.ts calls them).
interface FvSupabase {
  rpc<N extends RpcName>(name: N, args?: RpcCallArgs<N>): PromiseLike<RpcResult<N>>;
  // Storage buckets: the student-work, handout, bulletin and quiz-picture files. Absent in a build without it.
  storage?: FvStorage;
  // Realtime: a class's changes, as they happen.
  channel(name: string): FvChannel;
  removeChannel(channel: FvChannel): Promise<'ok' | 'timed out' | 'error'> | void;
}
// What an upload, a signed link or a delete answers with.
interface FvStorageError {
  message: string;
  status?: number;
  statusCode?: string | number;
  name?: string;
}
interface FvStorageBucket {
  upload(
    path: string,
    body: Blob | ArrayBuffer | ArrayBufferView | File | string,
    options?: { contentType?: string; upsert?: boolean; cacheControl?: string },
  ): PromiseLike<{ data: { path: string } | null; error: FvStorageError | null }>;
  createSignedUrl(
    path: string,
    expiresIn: number,
  ): PromiseLike<{ data: { signedUrl: string } | null; error: FvStorageError | null }>;
  createSignedUrls(
    paths: string[],
    expiresIn: number,
  ): PromiseLike<{
    data: { path: string | null; signedUrl: string; error: string | null }[] | null;
    error: FvStorageError | null;
  }>;
}
interface FvStorage {
  from(bucket: string): FvStorageBucket;
}
// What a realtime change carries (the course_sync_cursor row).
interface FvChangePayload {
  new?: Partial<FvTables['course_sync_cursor']['Row']>;
  old?: Partial<FvTables['course_sync_cursor']['Row']>;
  eventType?: string;
}
interface FvChannel {
  on(
    type: 'postgres_changes',
    filter: { event: string; schema: string; table: string; filter?: string },
    callback: (payload: FvChangePayload) => void,
  ): FvChannel;
  subscribe(callback?: (status: string, err?: Error) => void): FvChannel;
}
// Who is signed in, as the auth client returns them.
interface FvAuthUser {
  id: string;
  email?: string;
  user_metadata?: { display_name?: string; [key: string]: unknown };
  identities?: unknown[];
  [key: string]: unknown;
}
interface FvAuthSession {
  access_token?: string;
  refresh_token?: string;
  /** What Google or Apple gave with the sign-in, until the first refresh. */
  provider_refresh_token?: string;
  expires_at?: number;
  user?: FvAuthUser;
}
// What sign-up, sign-in and a refresh answer with.
interface FvAuthResult {
  user?: FvAuthUser | null;
  session?: FvAuthSession | null;
}
interface FvAuthError {
  message: string;
  name?: string;
  status?: number;
  code?: string;
}
interface FvAuthListener {
  data: { subscription: { unsubscribe(): void } };
}
// The auth client's members: types/globals.d.ts names this type for FvSupabase.auth.
interface FvSupabaseAuth {
  getSession(): Promise<{ data: { session: FvAuthSession | null }; error?: FvAuthError | null }>;
  getUser(): Promise<{ data: { user: FvAuthUser | null }; error: FvAuthError | null }>;
  signUp(args: {
    email: string;
    password: string;
    options?: { data?: Record<string, unknown>; emailRedirectTo?: string };
  }): Promise<{ data: FvAuthResult; error: FvAuthError | null }>;
  resend(args: {
    type: 'signup';
    email: string;
    options?: { emailRedirectTo?: string };
  }): Promise<{ data: unknown; error: FvAuthError | null }>;
  signInWithPassword(args: {
    email: string;
    password: string;
  }): Promise<{ data: FvAuthResult; error: FvAuthError | null }>;
  signInWithOAuth(args: {
    provider: 'google' | 'apple';
    options?: { redirectTo?: string };
  }): Promise<{ data: unknown; error: FvAuthError | null }>;
  refreshSession(args?: { refresh_token: string }): Promise<{ data: FvAuthResult; error: FvAuthError | null }>;
  signOut(args?: { scope?: 'global' | 'local' | 'others' }): Promise<{ error: FvAuthError | null }>;
  // The password reset (shared/login-auth.ts) and the display name (shared/sign-in.ts).
  updateUser(args: {
    password?: string;
    email?: string;
    data?: Record<string, unknown>;
  }): Promise<{ data: { user: FvAuthUser | null }; error: FvAuthError | null }>;
  resetPasswordForEmail(
    email: string,
    options?: { redirectTo?: string },
  ): Promise<{ data: unknown; error: FvAuthError | null }>;
  onAuthStateChange(callback: (event: string, session: FvAuthSession | null) => void): FvAuthListener;
}
interface FvSupabaseQuery<Row> {
  maybeSingle(): PromiseLike<{ data: Partial<Row> | null; error: RpcError | null }>;
}
