// What s/rec-data-files.js sets for other files to use, as the type check sees it.
interface Window {
  RecDataFiles: {
    remembered(blob: Blob): string;
    sampleUrl(n: number): Promise<string>;
  };
}
