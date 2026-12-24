import { qrOf } from '../../../data-api/qr.ts';

/** A QR code, black on whatever is under it. */
export function QrCode({
  text,
  kind,
  label,
}: {
  readonly text: string;
  readonly kind: 'card' | 'sticker';
  readonly label?: string;
}) {
  const { size, path } = qrOf(text, kind);
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <path d={path} />
    </svg>
  );
}
