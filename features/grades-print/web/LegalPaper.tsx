import css from './Settings.module.css';

/** Where this browser's print box keeps its paper, in the box's own words. */
const whereToChange = (browser: string): string =>
  browser.includes('Safari/') && !/Chrome|Edg|CriOS/.test(browser)
    ? 'Paper Size › US Legal. No Paper Size there? Click Show Details first.'
    : 'More settings › Paper size › Legal.';

/** A page can ask for its paper, not choose it: a print box that opens on Letter shrinks a Legal page to fit. */
export const LegalPaper = ({ isPrinted }: { readonly isPrinted: boolean }) => (
  <p className={css['legal']} role="status">
    {isPrinted ? (
      <b>Did the pages come out small? The print box was still on Letter. Choose Letter here, or change it there: </b>
    ) : (
      <b>The print box may open on Letter. Before you press Print there, change it to Legal: </b>
    )}
    {whereToChange(navigator.userAgent)}
  </p>
);
