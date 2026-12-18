// The part of qrcode-generator (vendor/qrcode.js) the QR pages call.
interface QrCodeMaker {
  addData(data: string, mode?: string): void;
  make(): void;
  getModuleCount(): number;
  isDark(row: number, col: number): boolean;
  createSvgTag(opts: { cellSize?: number; margin?: number; scalable?: boolean }): string;
}
