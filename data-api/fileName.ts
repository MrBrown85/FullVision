// What a printed sheet's PDF is called, on the web and on the Mac.
/** A file's name from its parts, less what one can't hold: "Rubrics – Lab Report – Science 8 Block A". */
export const fileNameFrom = (parts: readonly string[]): string =>
  parts
    .map(part => part.replaceAll(/[\\/:*?"<>|\s]+/g, ' ').replaceAll(/^[ .]+|[ .]+$/g, ''))
    .filter(Boolean)
    .join(' – ')
    .slice(0, 150);
