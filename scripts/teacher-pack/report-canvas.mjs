// Print Reports' pages in the Mac app's web view (ios/TeacherDesk/…/PrintReports/ReportCanvas.swift): the web's own, over a
// data layer given what the app's engine holds (data-api/previewMemory.ts). The app puts the class's copies in localStorage
// before this runs. It has no network: what it saves, and what it still has to read, it asks of the engine.
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { noteChoice } from '../../data-api/changes.ts';
import { passSaves } from '../../data-api/passOn.ts';
import { givePreview } from '../../data-api/previewMemory.ts';
import { showReport } from '../../data-api/reportComments.ts';
import { setActiveCourse } from '../../shared/data-courses-terms.ts';
import { OnMac } from '../../features/print-reports/web/OnMac.tsx';

const g = globalThis;
const app = message => g.webkit.messageHandlers.reports.postMessage(message);

/** How many saves have gone to the engine. What it held before the last of them is out of date. */
let sent = 0;
passSaves((name, asked) => {
  sent += 1;
  app({ kind: 'save', name, asked: JSON.stringify(asked) });
});
g.v2 = new Proxy(
  {},
  {
    get: (_, name) =>
      typeof name === 'string' && name.startsWith('list')
        ? async (...asked) => JSON.parse(await app({ kind: 'read', name, asked: JSON.stringify(asked) }))
        : undefined,
  },
);

const root = createRoot(document.body.appendChild(document.createElement('main')));
let shown = null;
let doing = {};
let showCopy = () => {};
const draw = () =>
  root.render(
    createElement(OnMac, {
      ...shown,
      key: `${shown.classId}|${shown.asked.report}`,
      tell: state => {
        app({ kind: 'state', name: '', asked: JSON.stringify(state) });
      },
      onCopies: show => {
        showCopy = show;
      },
      onDoing: now => {
        doing = now;
      },
    }),
  );

/** Opens the class's reports, or another of them. */
g.openReports = (memory, classId, asked) => {
  givePreview(memory);
  setActiveCourse(classId);
  showReport(classId, asked.report);
  shown = { classId, asked };
  draw();
};
g.sentSoFar = () => sent;
/** The engine has changed. `at`: what `sentSoFar` said before it was asked for this. */
g.giveReports = (memory, at) => {
  if (at !== sent) return;
  givePreview(memory);
  noteChoice();
};
g.askReports = asked => {
  if (asked.report !== shown.asked.report) showReport(shown.classId, asked.report);
  shown = { ...shown, asked };
  draw();
};
/** A printed copy in place of the reports as they are now, null to go back to them. */
g.showCopy = copy => showCopy(copy);
g.doReports = (name, asked) => (Object.hasOwn(doing, name) ? doing[name](...asked) : null);
