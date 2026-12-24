// QR codes, drawn on this device: nothing leaves the page to make one. The maker is fetched the first time.
import { fieldsOf } from './check.ts';

interface Drawn {
  addData(text: string, mode?: string): void;
  make(): void;
  getModuleCount(): number;
  isDark(row: number, column: number): boolean;
}
type Maker = (size: number, correction: string) => Drawn;

const isMaker = (found: unknown): found is Maker => typeof found === 'function';
const maker = (): Maker | null => {
  const found = fieldsOf(globalThis)['qrcode'];
  return isMaker(found) ? found : null;
};

let coming: Promise<void> | null = null;

/** Resolves once `qrOf` can draw. */
export function loadQr(): Promise<void> {
  if (maker()) return Promise.resolve();
  coming ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = '/vendor/qrcode.js';
    script.addEventListener('load', () => resolve());
    script.addEventListener('error', () => {
      coming = null;
      reject(new Error('The QR code maker did not load.'));
    });
    document.head.append(script);
  });
  return coming;
}

/** Its dark squares as one path, `size` to a side. */
export interface Qr {
  readonly size: number;
  readonly path: string;
}

/** `sticker`: the small, tougher kind a scan reads off paper (shared/scan-label-read.ts). */
export function qrOf(text: string, kind: 'card' | 'sticker'): Qr {
  const make = maker();
  if (!make) return { size: 1, path: '' };
  const code = kind === 'sticker' ? make(1, 'Q') : make(0, 'M');
  code.addData(text, kind === 'sticker' ? 'Alphanumeric' : 'Byte');
  code.make();
  const size = code.getModuleCount();
  const along = Array.from({ length: size }, (_, at) => at);
  const path = along.flatMap(row => along.map(column => (code.isDark(row, column) ? `M${column} ${row}h1v1h-1z` : '')));
  return { size, path: path.join('') };
}
