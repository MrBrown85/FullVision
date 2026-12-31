// The copy of a class the Mac app's own pages are drawn from (data-api/previewMemory.ts). That app is on the old data layer,
// and the iPhone app, which is on this one, has no such page.
const macOnly = (): never => {
  throw new Error('Only the Mac app draws its pages from a copy of the class.');
};
export const [takePreview, takePreviewOf, answerPreview] = [macOnly, macOnly, macOnly];
