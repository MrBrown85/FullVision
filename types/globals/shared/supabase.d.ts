// What shared/supabase.ts sets for other files to use, as the type check sees it.
// Set by shared/supabase.ts (window.getSupabase): the client, or null.
declare function getSupabase(): FvSupabase | null;
// shared/supabase.ts sets these on window; the data files call them by name.
declare function refreshSupabaseSession(): Promise<{ session?: { access_token?: string } | null }>;
declare function showSessionExpiredToast(): void;
declare function isDemoMode(): boolean;
declare function signOut(opts?: {
  force?: boolean;
  redirect?: string;
}): Promise<{ unsent?: number } | null | undefined>;
// Set on window by shared/supabase.ts; read by name in files not type-checked yet.
declare var __fvClientId: any;
declare var _supabase: any;
declare var getCurrentUser: any;
declare var isSigningOut: any;
declare var onAuthChange: any;
declare var requireAuth: any;
declare var resendSignUpEmail: any;
declare var signIn: any;
declare var signInWithGoogle: any;
declare var signUp: any;
// What shared/offline-queue.ts and shared/supabase.ts call on the client beyond types/globals.d.ts.
interface FvSupabase {
  rpc(name: string, args?: unknown): PromiseLike<{ data: any; error: any }>;
  // Storage buckets: the student-work files in shared/data-student-work.ts.
  storage?: any;
  // Realtime: shared/data.ts listens for class changes.
  channel(name: string): any;
  removeChannel(channel: unknown): any;
}
// The auth client's members: types/globals.d.ts names this type for FvSupabase.auth.
interface FvSupabaseAuth {
  getSession(): Promise<{ data: { session: { access_token?: string; user?: { id?: string } } | null } }>;
  getUser(): Promise<{ data: { user: any }; error: any }>;
  signUp(args: unknown): Promise<{ data: any; error: any }>;
  resend(args: unknown): Promise<{ data: any; error: any }>;
  signInWithPassword(args: unknown): Promise<{ data: any; error: any }>;
  signInWithOAuth(args: unknown): Promise<{ data: any; error: any }>;
  refreshSession(args?: unknown): Promise<{ data: any; error: any }>;
  signOut(args?: unknown): Promise<{ error: any }>;
  // The password reset (shared/login-auth.ts) and the display name (shared/sign-in.ts).
  updateUser(args: unknown): Promise<{ data: any; error: any }>;
  resetPasswordForEmail(email: string, options?: unknown): Promise<{ data: any; error: any }>;
  onAuthStateChange(callback: (event: string, session: any) => void): any;
}
interface FvSupabaseQuery {
  maybeSingle(): PromiseLike<{ data: any; error: any }>;
}
