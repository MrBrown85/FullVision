// The page rules (features/*/model) the Mac and iPad app asks for by name: FullVisionRules, beside the door (door.mjs).
// They are the web page's own, so a screen in Swift shows the rows, the columns and the words the web shows. Every value
// here is plain, so it crosses as JSON. Each page lists its own, in features/<page>/mac/rules.ts.
globalThis.FullVisionRules = Object.assign(
  {},
  ...Object.values(import.meta.glob('../../features/*/mac/rules.ts', { eager: true })),
);
