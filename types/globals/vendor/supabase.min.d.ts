// What vendor/supabase.min.js sets for other files to use, as the type check sees it.
// supabase-js, loaded before shared/supabase.ts makes the client.
declare var supabase: {
  createClient(
    url: string,
    key: string,
    options?: { global?: { headers?: Record<string, string>; fetch?: (input: URL | RequestInfo, init: RequestInit) => Promise<Response> } },
  ): FvSupabase;
};
