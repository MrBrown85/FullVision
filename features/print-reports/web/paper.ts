// A class's report sheets for the Mac app, as HTML for its web view: first to measure, then, once the page has answered
// what goes on which side (readSides.ts), as they print.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server.edge';
import type { PaperPiece, PaperReport, PaperSize } from '../model/sides.ts';
import { Sheets, ToMeasure } from './Sheets.tsx';

export const reportsToMeasure = (reports: readonly PaperReport[]): string =>
  renderToStaticMarkup(createElement(ToMeasure, { reports }));

export const reportSheets = (
  reports: readonly PaperReport[],
  sides: readonly (readonly (readonly PaperPiece[])[])[],
  size: PaperSize,
): string => renderToStaticMarkup(createElement(Sheets, { reports, sides, size }));
