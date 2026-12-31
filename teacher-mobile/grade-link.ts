// @ts-check
/* grade-link.ts — a link a student handed in, on the phone's grading card: whose site it is, when it came, its address, and
   Open in a New Tab, as the computer's Grader has it. grade-audio.ts puts it on the card. Its look is a kept file's
   (grade-writing.css). */
import type { Recording } from '../data-api/recordings.ts';
import { LABELS } from '../features/grader/model/labels.ts';
import { linkShown } from '../features/grader/model/recording.ts';
import { html } from '../shared/html.ts';

const LINK_ICON = html`<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>`;

/** The site that opens: what stands before an @ in an address is not it. */
function siteOf(address: string) {
  try {
    return new URL(address).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

/** Only a web address opens: any other is words. */
export function linkHtml({ url, sent }: NonNullable<Recording['link']>) {
  const { opens } = linkShown(url);
  const site = siteOf(opens);
  const line = [sent, url].filter(Boolean).join(' · ');
  const open = site
    ? html`<a class="m-kept-get" href="${opens}" target="_blank" rel="noopener noreferrer">${LABELS.openTab}</a>`
    : '';
  return html`<section class="m-kept" aria-label="${LABELS.sentLink}"><h3 class="m-kept-what"><span class="m-kept-icon">${LINK_ICON}</span>${site || LABELS.sentLink}</h3><p class="m-kept-line">${line}</p>${open}</section>`;
}
