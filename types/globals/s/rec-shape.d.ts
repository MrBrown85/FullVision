// What s/rec-shape.js sets for other files to use, as the type check sees it.
interface Window {
  RecShape: {
    REFUSALS: string[];
    code(err: unknown): string;
    refusal(err: unknown): Error & { code: string; retryAfter?: number };
    recording(r: unknown): Recording;
    row(x: unknown): any;
    part(p: unknown): RecPart;
    answer(name: string, v: unknown): any;
  };
}
