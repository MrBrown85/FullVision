// What shared/seg-glide.js sets for other files to use, as the type check sees it.
interface Window {
  SegGlide: {
    run(track: HTMLElement, from: { left: number; width: number }, to: DOMRect, ms?: number): void;
    lit(track: Element): HTMLElement | null;
    trackOf(el: any): HTMLElement | null;
    motionOK(): boolean;
    MS: number;
  };
}
// Set on window by shared/seg-glide.js; read by name in files not type-checked yet.
declare var SegGlide: Window['SegGlide'];
