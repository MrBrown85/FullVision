/* bulletin-words.ts: what a bulletin may hold, what is wrong with one being written, and the short lines the feed says of
   one. */
import { BULLETIN_REACTIONS } from './bulletin-reactions.ts';

interface Draft {
  kind: string;
  body: string;
  link_url: string;
  link_title: string;
  pinned_until: string;
  /** The class's day. */
  today: string;
  files: readonly { pages: number }[];
}

export const BULLETIN_WORDS_MAX = 2000;

const BULLETIN_LINK_MAX = 2000;

export const BULLETIN_NAME_MAX = 200;

export const BULLETIN_PAGES_MAX = 20;

export const BULLETIN_REFRESH_MS = 15000;

/* Characters that show nothing or turn the text round: a link holding one can read as another address. */
const _BLT_HIDDEN = /[­͏؜ᅟᅠ឴឵᠋-᠎​-‏‪-‮⁠-⁯ㅤ︀-️﻿ﾠ]/;

/**
 * The address as a URL when it is http or https with a host and no spaces, else null.
 **/
function _bltParse(url: string): URL | null {
  if (!url || url.length > BULLETIN_LINK_MAX) return null;
  if (/[\s\u0000-\u001f]/.test(url)) return null;
  if (!/^https?:\/\/[^/?#\s]+/i.test(url)) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.hostname ? parsed : null;
  } catch (e) {
    return null;
  }
}

/**
 * Why a link cannot go on a bulletin, as one plain sentence; '' when it can
 * (or there is none). A link may not hold a user name or password before its
 * host, nor a character that shows nothing or turns the text round.
 **/
function bulletinLinkProblem(value: unknown) {
  const url = String(value == null ? '' : value).trim();
  if (!url) return '';
  if (_BLT_HIDDEN.test(url)) return 'A link cannot hold hidden characters.';
  const parsed = _bltParse(url);
  if (!parsed) return 'A link must start with http:// or https://.';
  if (parsed.username || parsed.password) return 'A link cannot hold a user name or a password.';
  return '';
}

/**
 * A link as the feed shows it: { href, host } from a real parse, with any user
 * name or password dropped, or null (not http or https, or hidden characters).
 **/
export function bulletinLinkShown(value: unknown): { href: string; host: string } | null {
  const url = String(value == null ? '' : value).trim();
  if (!url || _BLT_HIDDEN.test(url)) return null;
  const parsed = _bltParse(url);
  if (!parsed) return null;
  parsed.username = '';
  parsed.password = '';
  return { href: parsed.href, host: parsed.hostname.replace(/^www\./i, '') };
}

/**
 *@returns 'YYYY-MM-DD' or ''
 */
function _bltDay(value: unknown): string {
  const s = String(value == null ? '' : value);
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : '';
}

/**
 * What a draft is missing or has wrong, as one plain sentence, or ''.
 * draft: { kind, body, link_url, link_title, pinned_until, today, files: [{ pages }] }.
 **/
export function bulletinDraftProblem(draft: Draft) {
  const d = draft;
  const body = String(d.body == null ? '' : d.body).trim();
  const link = String(d.link_url == null ? '' : d.link_url).trim();
  const files = d.files;
  if (d.kind !== 'announcement' && d.kind !== 'reminder') return 'Choose Announcement or Reminder.';
  if (body.length > BULLETIN_WORDS_MAX) return 'Words can be up to ' + BULLETIN_WORDS_MAX + ' characters.';
  if (link && bulletinLinkProblem(link)) return bulletinLinkProblem(link);
  const name = String(d.link_title == null ? '' : d.link_title).trim();
  if (name.length > BULLETIN_NAME_MAX) return 'A link name can be up to ' + BULLETIN_NAME_MAX + ' characters.';
  let pages = 0;
  files.forEach(function (f) {
    pages += Math.max(1, Number(f && f.pages) || 1);
  });
  if (pages > BULLETIN_PAGES_MAX) return 'A bulletin can hold up to ' + BULLETIN_PAGES_MAX + ' pages in all.';
  if (d.pinned_until) {
    if (d.kind !== 'reminder') return 'Only a reminder can stay pinned until a date.';
    const day = _bltDay(d.pinned_until);
    if (!day) return 'Choose a date for Stays Pinned Until.';
    if (day < d.today) return 'Stays Pinned Until cannot be before today.';
  }
  if (!body && !link && !files.length) return 'Write something, add a link or add a file.';
  return '';
}

/**
 * The facts line's first words: "Seen by 18 of 26 · 8 Not Seen", "Seen by
 * All 26" or "Not Seen Yet".
 **/
export function bulletinSeenText(seen: number, canSee: number) {
  const s = Math.max(0, Number(seen) || 0);
  const m = Math.max(0, Number(canSee) || 0);
  if (s <= 0) return 'Not Seen Yet';
  if (m > 0 && s >= m) return 'Seen by All ' + m;
  return 'Seen by ' + s + ' of ' + m + ' · ' + Math.max(0, m - s) + ' Not Seen';
}

/** "👍 14 · ❓ 2", '' when none or Reactions is off.*/
export function bulletinReactionText(b: { reactions_on?: boolean; reactions?: Partial<Record<string, number>> }) {
  if (!b || !b.reactions_on) return '';
  const r = b.reactions || {};
  return BULLETIN_REACTIONS.filter(function (x) {
    return Number(r[x.id]) > 0;
  })
    .map(function (x) {
      return x.emoji + ' ' + Number(r[x.id]);
    })
    .join(' · ');
}
