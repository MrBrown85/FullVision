// Preview as Student in the Mac app's web view (ios/TeacherDesk/…/Student/StudentPreview.swift): the web's own preview
// (shared/preview-page.ts), over a data layer given what the app's engine holds (data-api/previewMemory.ts). The app puts
// the class's copies in localStorage before this runs.
import { givePreview, holdPreview } from '../../data-api/previewMemory.ts';
import { getReturnSettings } from '../../shared/data-draft-returned.ts';
// The student page looks for these on the window, and does nothing on Save or Print without them.
import '../../shared/comment-engine.ts'; // a skill's Next Step is in the comment bank's words
import '../../shared/motion-safety.js'; // the picture arrows ask it
import '../../shared/writing-html.ts'; // a Word file, shown before it is sent
import '../../shared/handout-pdf.ts';
import '../../shared/handout-out.ts';
import { isLeftOut } from '../../data-api/leftOut.ts';
import { openPreviewAt, PreviewStudent } from '../../shared/preview-page.ts';
import { StudentViewToday } from '../../shared/student-view-today.ts';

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

// A handout's Save and Print (shared/handout-out.ts) are the app's: a web view downloads nothing and prints nothing itself.
const made = new Map();
const makeUrl = URL.createObjectURL.bind(URL);
URL.createObjectURL = blob => {
  const url = makeUrl(blob);
  made.set(url, blob);
  return url;
};
const letGo = URL.revokeObjectURL.bind(URL);
URL.revokeObjectURL = url => {
  made.delete(url);
  letGo(url);
};
const press = HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click = function () {
  const blob = this.download && made.get(this.href);
  if (!blob) return press.call(this);
  const reader = new FileReader();
  reader.onload = () => ask('save', [this.download, reader.result.split(',')[1]]);
  reader.readAsDataURL(blob);
};
Object.defineProperty(navigator, 'canShare', { value: undefined });
g.print = () => void ask('print', []).then(() => g.dispatchEvent(new Event('afterprint')));

/** Opens it, at a piece of work when `work` names one. `tab` is 'bulletins', or 'learning' for My Learning as it would be
 * with Show Overall Grade on, or '' for their page's own start. ×, Escape and a click outside close it, which the app is
 * told. */
g.openPreviewHere = (memory, classId, studentId, work, tab) => {
  givePreview(memory);
  // Work the student was left out of is not on their page, as on the web (data-api/preview.ts).
  StudentViewToday.leaveOut(isLeftOut);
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

/** The class has changed: it is drawn again, or closes when the Student Page has gone off, as on the web (data-api/preview.ts). */
g.refreshPreviewHere = (memory, classId) => {
  givePreview(memory);
  if (!getReturnSettings(classId).student_page) return PreviewStudent.close();
  PreviewStudent.refresh(classId);
};
