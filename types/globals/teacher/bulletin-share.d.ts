// What teacher/bulletin-share.js sets for other files to use, as the type check sees it.
interface Window {
  // Share on a reminder (teacher/bulletin-share.js) and a Standard rubric's Words (teacher/rubric-words.js).
  BulletinShare: { itemHtml(b: unknown): string; text(b: unknown): string };
}
declare var BulletinShare: Window['BulletinShare'];
