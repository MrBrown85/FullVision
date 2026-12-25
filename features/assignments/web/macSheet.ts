// Print Class Sheet for the Mac: the web's own page (BenchmarkSheet.tsx), drawn once to HTML for its web view.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server.edge';
import { fileNameFrom } from '../../../data-api/fileName.ts';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { readStudents } from '../../../data-api/students.ts';
import { readBenchmarkCard, sheetAbout } from '../model/benchmark.ts';
import { BenchmarkSheet } from './BenchmarkSheet.tsx';

interface MacSheet {
  readonly html: string;
  readonly file: string;
}

/** The window showing, for everyone in the class. */
export function readClassSheet(classId: ClassId, assessmentId: AssessmentId): MacSheet | null {
  const everyone = readStudents(classId, 'lastName').map(({ id }) => id);
  const card = readBenchmarkCard(classId, assessmentId, everyone);
  if (!card) return null;
  const window = card.windows.find(({ isPicked }) => isPicked)?.name ?? '';
  const { title, about, file } = sheetAbout(classId, assessmentId, window);
  return {
    html: renderToStaticMarkup(createElement(BenchmarkSheet, { card, title, about })),
    file: fileNameFrom(file),
  };
}
