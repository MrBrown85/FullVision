// What s/rec-file-squeeze.js sets for other files to use, as the type check sees it.
interface Window {
  RecFileSqueeze: {
    classify(file: File): { kind: string; ext: string };
    read(up: any, file: File, kind: string): Promise<{ blob: Blob; mime: string; ms: number; peaks: number[] }>;
    take(up: any): Promise<void>;
    rowHtml(u: any): string;
    on(): boolean;
  };
}
