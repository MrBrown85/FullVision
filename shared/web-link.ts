/* web-link.ts: an address a teacher types, as a link on an assessment keeps it. */
const RESOURCE_URL_MAX = 2000;

/* An address as a link keeps it: http:// or https:// only (one typed with
   no scheme gets https://), at most 2,000 characters, with a host that has
   a dot in it or is localhost. → { ok: true, url, host } or { ok: false,
   reason: 'empty' | 'not_web' | 'too_long' }. */
export function assessmentLinkCheck(
  address: unknown,
): { ok: true; url: string; host: string } | { ok: false; reason: string } {
  let s = String(address == null ? '' : address).trim();
  if (!s) return { ok: false, reason: 'empty' };
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s) || /^[a-z0-9.-]+:\d+(\/|$)/i.test(s)) s = 'https://' + s.replace(/^\/+/, '');
  if (s.length > RESOURCE_URL_MAX) return { ok: false, reason: 'too_long' };
  let u: URL | null = null;
  try {
    u = new URL(s);
  } catch (e) {
    u = null;
  }
  if (!u || (u.protocol !== 'http:' && u.protocol !== 'https:') || u.username || u.password) {
    return { ok: false, reason: 'not_web' };
  }
  const host = u.hostname.toLowerCase();
  if (!host || (host.indexOf('.') < 0 && host !== 'localhost') || /\.$/.test(host)) {
    return { ok: false, reason: 'not_web' };
  }
  const url = u.href;
  if (url.length > RESOURCE_URL_MAX) return { ok: false, reason: 'too_long' };
  return { ok: true, url: url, host: resourceHost(url) };
}

/* The site a link goes to, as a student reads it: its host without www.
   (britannica.com). '' for anything that is not an http(s) address. */
export function resourceHost(url: unknown) {
  try {
    const u = new URL(String(url || ''));
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    return u.hostname.toLowerCase().replace(/^www\./, '');
  } catch (e) {
    return '';
  }
}
