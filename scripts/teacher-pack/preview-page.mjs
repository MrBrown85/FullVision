// Preview as Student in the Mac app's web view (ios/TeacherDesk/…/Student/StudentPreview.swift): the web's own preview
// (shared/preview-page.ts), over a data layer given what the app's engine holds (data-api/previewMemory.ts). The app puts
// the class's copies in localStorage before this runs.
import { givePreview, holdPreview } from '../../data-api/previewMemory.ts';
import { openPreviewAt, PreviewStudent } from '../../shared/preview-page.ts';

const g = globalThis;
const app = () => g.webkit.messageHandlers.preview;
const ask = async (name, asked) =>
  JSON.parse((await app().postMessage({ name, asked: JSON.stringify(asked) })) || 'null');

/** A picture, or a file, comes as its bytes. */
const bytesOf = ({ data, type }) => new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))], { type });
const picture = async (name, asked) => {
  const got = await ask(name, asked);
  if (!got?.data) return null;
  const url = URL.createObjectURL(bytesOf(got));
  return { url, release: () => URL.revokeObjectURL(url) };
};
const held = async (name, id = '') => {
  const answer = await ask(name, [id]);
  holdPreview(name, id, answer);
  return answer;
};

// What the preview opens as it goes, asked of the engine. The preview reads these from the window.
Object.assign(g, {
  openStudentWorkPage: (_, file, size) => picture('openStudentWorkPage', [file, size]),
  openAssessmentHandoutPage: (_, id, at) => picture('openAssessmentHandoutPage', [id, at]),
  openAssessmentHandoutFile: async (_, id) => {
    const got = await ask('openAssessmentHandoutFile', [id]);
    return got?.data ? { kind: got.kind, title: got.title, blob: bytesOf(got) } : null;
  },
  getBulletinPage: (_, file, at) => picture('getBulletinPage', [file.id, at]),
  refreshBulletins: () => held('refreshBulletins'),
  probeQuizzes: async () => Boolean(await held('probeQuizzes')),
  loadQuiz: (_, id) => held('loadQuiz', id),
  loadQuizTries: (_, id) => held('loadQuizTries', id),
});

/** Opens it, at a piece of work when `work` names one. `tab` is 'bulletins', or 'learning' for My Learning as it would be
 * with Show Overall Grade on, or '' for their page's own start. ×, Escape and a click outside close it, which the app is
 * told. */
g.openPreviewHere = (memory, classId, studentId, work, tab) => {
  givePreview(memory);
  const isOpen =
    work || tab === 'bulletins'
      ? openPreviewAt(classId, studentId, null, work)
      : PreviewStudent.open(classId, studentId, null, undefined, tab === 'learning' && { tab, learning: true });
  if (!isOpen) return false;
  new MutationObserver(() => {
    if (!PreviewStudent.isOpen()) app().postMessage({ name: 'closed', asked: '[]' });
  }).observe(document.body, { childList: true });
  return true;
};

/** The class has changed: it is drawn again, as it is on the web. */
g.refreshPreviewHere = (memory, classId) => {
  givePreview(memory);
  PreviewStudent.refresh(classId);
};
