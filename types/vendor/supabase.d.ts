// The part of supabase-js (vendor/supabase.min.js) the app calls: shared/supabase.ts makes the client once.
interface SupabaseLib {
  createClient(
    url: string,
    key: string,
    options?: { global?: { headers?: Record<string, string>; fetch?: (input: URL | RequestInfo, init: RequestInit) => Promise<Response> } },
  ): FvSupabase;
}
