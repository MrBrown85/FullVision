// Handouts and Links as the form holds them, until the assessment is saved.
import type { Handout, LinkProblem } from '../../../data-api/handouts.ts';
import { linkFrom } from '../../../data-api/handouts.ts';
import { countOf, LABELS } from './labels.ts';

export interface LinkTyped {
  readonly address: string;
  readonly name: string;
}

export interface HandoutsDraft {
  readonly list: readonly Handout[];
  /** A picked file is on its way into the list. */
  readonly isReading: boolean;
  /** The row for a link, as typed. Null while it is closed. */
  readonly link: LinkTyped | null;
}

export const NO_HANDOUTS: HandoutsDraft = { list: [], isReading: false, link: null };

const PROBLEMS: Readonly<Record<LinkProblem, string>> = {
  empty: LABELS.noAddress,
  not_web: LABELS.notWeb,
  too_long: LABELS.longAddress,
};

/** What is wrong with the link as typed. '' for nothing. */
export function linkProblem({ link }: HandoutsDraft): string {
  const read = linkFrom(link?.address ?? '', '');
  return typeof read === 'string' ? PROBLEMS[read] : '';
}

/** What stops a save: a file still being read, or an address that isn't one. */
export function handoutProblem(handouts: HandoutsDraft): string {
  if (handouts.isReading) return LABELS.stillReading;
  return handouts.link?.address.trim() ? linkProblem(handouts) : '';
}

/** With the link that was typed in the list. One typed and not added is added by the save. */
export function withLink(handouts: HandoutsDraft): HandoutsDraft {
  const { link } = handouts;
  const read = link?.address.trim() ? linkFrom(link.address, link.name) : 'empty';
  return typeof read === 'string' ? handouts : { ...handouts, list: [...handouts.list, read], link: null };
}

const FILES = { html: 'Web Page', txt: 'Text File', epub: 'EPUB' } as const;

/** After its name: "PDF · 3 pages · Uploading", or the site a link goes to. */
export function handoutWords({ kind, site, pages, size, isUploading }: Handout): string {
  if (kind === 'link') return site;
  const about = kind === 'pdf' ? ['PDF', countOf(pages, 'page')] : [FILES[kind], size];
  return [...about, ...(isUploading ? ['Uploading'] : [])].join(' · ');
}

/** After a save, of any this device had no room to keep. */
export const lostWords = (names: readonly string[]): string =>
  names.map(name => `${name} couldn’t be read. Try another copy of it.`).join(' ');
