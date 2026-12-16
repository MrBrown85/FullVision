/**
 * Netlify Edge Function: bundle-not-found
 * A missing file under /bundle/ is answered 404, and netlify.toml's year-long
 * "immutable" rule for /bundle/* is sent with it (measured on a deploy
 * preview, Dec 2026). A browser could keep that 404 for a year, so a rollback
 * to a release whose file it had once been refused would never find the file.
 * Netlify's header rules have no condition on the status, so this passes the
 * file through and, when the status is not 200, replaces Cache-Control with
 * no-store. Anything below 400 (a 200, a 304) is returned untouched. It never touches HTML.
 */
export default async function handler(request, context) {
  const response = await context.next();
  if (response.status < 400) return response;
  const headers = new Headers(response.headers);
  headers.set('Cache-Control', 'no-store');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
