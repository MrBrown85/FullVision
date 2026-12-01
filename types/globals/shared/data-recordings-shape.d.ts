// What shared/data-recordings-shape.js sets for other files to use, as the type check sees it.
interface Window {
  RecordingShape: {
    recording(r: unknown): Recording | null;
    wrap(live: any): any;
    unsaved(cid: string, aid: string, sid: string): boolean;
    WAITS: number[];
  };
}
