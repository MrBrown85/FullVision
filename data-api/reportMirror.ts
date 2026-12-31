// What the Mac app's report pages save and read (data-api/reportMirror.ts). That app is on the old data layer, and the
// iPhone app, which is on this one, has no such page.
const macOnly = (): never => {
  throw new Error("Only the Mac app's report pages ask for this.");
};
export const [readForPages, savedOnPages] = [macOnly, macOnly];
