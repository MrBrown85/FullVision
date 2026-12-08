// A picture on a quiz question, opened on the student's page (Picture on a Question, slice T6 of the Quiz Answers
// Board build; migrations/2026120804_quiz_pictures.sql). quiz-routes.ts sends the route here.
//
//   {route: 'quiz-picture', session, enrollment_id, assessment_id, picture_id}
//        -> student_submit.quiz_picture: the one file of a ready picture a question of that quiz names, for a quiz
//           the student may open or has had returned; then one link to it in the bucket quiz-pictures, for 10
//           minutes, only after its name is checked to be this quiz's and this picture's, with the extension of the
//           type the database named. { ok, url, description, mime }. The page fetches the picture and shows it in
//           an <img> with the description as its text for screen readers. No public link is ever made.
//
// The rules are handout-routes.ts's: the session checked by the database first, and who the student is taken only
// from that; the statement named here; a path given to the Storage service only from the database's answer in this
// same request, and only after its parts are checked; a reply copied field by field (SENT, held to the SQL by
// tests/student-submit-allow-list.test.js); a refusal passed on by its code, any other answered not_found; a log line
// with nothing about the student (handler.ts).
//
// Kept free of Deno and database imports, as handler.ts is.
import { QUIZ_PICTURE_BUCKET, quizPicturePathParts, type Store } from '../_shared/storage-rest.ts';
import { SESSION_ERRORS, bad, good, ok, refusal, server, session, uuid, type SendAnswer } from './send-routes.ts';

type Json = Record<string, unknown>;
type Param = string | null;

/** How long the link to a picture works: 10 minutes, long enough for a student to finish the question. */
export const PICTURE_LINK_SECONDS = 600;
/** A picture is 2 MB at most (the bucket's limit) and its description 1 to 300 characters (quiz_picture). */
export const MAX_PICTURE_BYTES = 2097152;
export const MAX_DESCRIPTION = 300;
const MIMES = ['image/webp', 'image/jpeg'];

// The caller's hashed address is last, as every student_submit function takes it.
export const PICTURE_SQL = 'select student_submit.quiz_picture($1::text, $2::uuid, $3::uuid, $4::uuid, $5::text) as r';
/** The keys the database's answer has (the allow-list test holds them to the SQL), and the keys passed on. */
export const PICTURE_KEYS = ['ok', 'bucket', 'picture_id', 'assessment_id', 'description', 'mime', 'bytes', 'path'];
export const PICTURE_SENT = ['ok', 'url', 'description', 'mime'];

export async function quizPicture(
  db: { call: (sql: string, params: Param[]) => Promise<unknown> },
  store: Store | null,
  body: Json,
  hash: string,
): Promise<SendAnswer> {
  const s = session(body);
  const e = uuid(body.enrollment_id);
  const a = uuid(body.assessment_id);
  const id = uuid(body.picture_id);
  if (!s || !e || !a || !id) return bad();
  if (!store) return server();
  const r = await db.call(PICTURE_SQL, [s, e, a, id, hash]);
  if (!good(r)) return ok(refusal(r, SESSION_ERRORS));
  if (r.bucket !== QUIZ_PICTURE_BUCKET) throw new TypeError('bucket');
  // One file, this quiz's and this picture's, of the type the database named.
  const parts = quizPicturePathParts(r.path);
  const mime = typeof r.mime === 'string' && MIMES.includes(r.mime) ? r.mime : null;
  if (!parts || parts.assessment !== a || parts.picture !== id || !mime || parts.mime !== mime)
    throw new TypeError('path');
  if (uuid(r.picture_id) !== id || uuid(r.assessment_id) !== a) throw new TypeError('picture');
  const bytes = typeof r.bytes === 'number' && Number.isSafeInteger(r.bytes) ? r.bytes : 0;
  if (bytes < 1 || bytes > MAX_PICTURE_BYTES) throw new TypeError('bytes');
  const description = typeof r.description === 'string' ? r.description : '';
  if (!description || [...description].length > MAX_DESCRIPTION) throw new TypeError('description');
  const path = r.path as string;
  const links = await store.signDownloads([path], PICTURE_LINK_SECONDS, QUIZ_PICTURE_BUCKET);
  return ok({ ok: true, url: links[path], description, mime });
}
