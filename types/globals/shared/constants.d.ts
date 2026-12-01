// What shared/constants.js sets for other files to use, as the type check sees it.
interface Window {
  CATEGORY_PALETTE: typeof CATEGORY_PALETTE;
  categoryTintByIndex: typeof categoryTintByIndex;
}
