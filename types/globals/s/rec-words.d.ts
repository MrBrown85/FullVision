// What s/rec-words.js sets for other files to use, as the type check sees it.
interface Window {
  RecWords: { say(err: unknown, fallback?: string): string; WORDS: Record<string, string> };
}
