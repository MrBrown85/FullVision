import type { PageId } from '../../../data-api/ids.ts';
import type { Cell } from '../../../data-api/marks.ts';
import { LABELS } from '../model/labels.ts';
import css from './Thumb.module.css';
import { usePicture } from './usePicture.ts';

/** A page of work as a small picture. */
export function Thumb(props: {
  readonly cell: Cell;
  readonly page: { readonly id: PageId; readonly hasThumb: boolean };
  readonly alt: string;
}) {
  const address = usePicture(props.cell, props.page.id, props.page.hasThumb ? 'thumb' : 'page');
  if (address === null) return <span className={css['none']}>{LABELS.pictureFailed}</span>;
  if (!address) return <span className={css['coming']} role="img" aria-label={props.alt} />;
  return <img className={css['picture']} src={address} alt={props.alt} />;
}

/** The first lines of what was typed, on a small white sheet. */
export const WritingThumb = ({ lines, label }: { readonly lines: readonly string[]; readonly label: string }) => (
  <span className={css['writing']} role="img" aria-label={label}>
    {lines.map((line, at) => (at ? <span key={at}>{line}</span> : <b key={at}>{line}</b>))}
  </span>
);
