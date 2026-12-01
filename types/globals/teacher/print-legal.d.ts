// What teacher/print-legal.js sets for other files to use, as the type check sees it.
interface Window {
  // Printing on Legal paper (teacher/print-legal.js).
  PrintLegal: {
    browser(ua?: string): string;
    stepText(b: string): string;
    stepHtml(b?: string, lead?: string): string;
    after(opts: { paper: string; useLetter?: () => void }): void;
    close(): void;
  };
}
declare var PrintLegal: Window['PrintLegal'];
