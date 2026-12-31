// The old tables as a device from Dec 28 2026 finds them: a stand-in that keeps what arrives, and turns down a save that
// names a thing it has not been given yet, as those tables do.
import { randomUUID } from 'node:crypto';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** What names a thing the server must have already. A picture's own id is made on the device, and a Core Competency's is a word. */
const NAMES_A_THING = /^p_(?!picture_id|core_id)(?:\w+_)?ids?$/;

/** Every string anywhere in it. */
const wordsIn = value =>
  typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(wordsIn) : [];

/** `theirs`: whether the server had this id by Dec 28. `localIds`: the names this device gave to what it made. `categories`:
    what a class has for them there.
    `refusesWork`, on what it gives back: a student's photos are turned down. */
export function oldTables({ theirs, localIds, categories }) {
  /** What arrived, in order: { name, sent, answer }. */
  const arrived = [];
  /** What was turned down, and why. */
  const refused = [];
  const files = new Map();
  /** Each file that was sent over one already there. */
  const again = [];
  const made = new Set();
  const rubrics = new Map();
  const create = () => {
    const id = randomUUID();
    made.add(id);
    return id;
  };
  const classOf = new Map();
  const missing = path => (files.has(path) ? [] : [1]);

  const waiting = new Map(); // what is going up: its id, and where each of its files goes
  const goesUp = (id, paths) => void waiting.set(id, paths);
  const allUp = id => (waiting.get(id) ?? []).every(path => !missing(path).length);

  function rubric(sent) {
    const id = sent.p_id ?? create();
    const criteria = sent.p_criteria.map(c => ({
      ...c,
      id: c.id ?? create(),
      rubric_id: id,
      checks: (c.checks ?? []).map(check => ({ ...check, id: check.id ?? create() })),
    }));
    rubrics.set(id, { id, name: sent.p_name, style: sent.p_style, criteria });
    return id;
  }

  const answers = {
    create_course: () => create(),
    create_student_and_enroll: () => ({ enrollment_id: create(), student_id: create() }),
    create_assessment: sent => {
      const id = create();
      classOf.set(id, sent.p_course_id);
      return id;
    },
    upsert_rubric: rubric,
    save_categories: sent => sent.p_categories.map(c => c.id ?? create()),
    save_quiz: () => ({ quiz: { updated_at: '2026-12-30T18:00:00Z' }, questions: [], archived: [], passages: [] }),
    add_assessment_link: () => ({ id: create() }),
    start_work_upload: sent => {
      if (tables.refusesWork) return { result: 'not_open' };
      const [submission, course] = [create(), classOf.get(sent.p_assessment_id) ?? theirs.course];
      const at = [course, sent.p_assessment_id, sent.p_enrollment_id, submission].join('/');
      const pages = sent.p_pages.map((_, i) => {
        const file = create();
        return { file_id: file, page: i + 1, path: `${at}/${file}.jpg` };
      });
      goesUp(
        submission,
        pages.map(({ path }) => 'student-photos/' + path),
      );
      return { result: 'ready', submission_id: submission, files: pages };
    },
    finish_work_upload: sent => ({ result: allUp(sent.p_submission_id) ? 'sent' : 'missing_pages', missing: [] }),
    start_handout_upload: sent => {
      const id = create();
      const paths = Array.from({ length: sent.p_page_count }, (_, i) => `${theirs.course}/handouts/${id}/${i + 1}.jpg`);
      goesUp(
        id,
        paths.map(path => 'student-photos/' + path),
      );
      return { id, status: 'uploading', paths };
    },
    finish_handout_upload: sent => ({
      id: sent.p_resource_id,
      status: allUp(sent.p_resource_id) ? 'ready' : 'uploading',
    }),
    start_handout_file: sent => {
      const id = create();
      const path = `${theirs.course}/${id}.${sent.p_kind}`;
      goesUp(id, ['handout-files/' + path]);
      return { id, status: 'uploading', path };
    },
    finish_handout_file: sent => ({
      id: sent.p_resource_id,
      status: allUp(sent.p_resource_id) ? 'ready' : 'uploading',
    }),
    start_handout_original: sent => {
      const path = `${theirs.course}/${sent.p_resource_id}.pdf`;
      goesUp(sent.p_resource_id, ['handout-files/' + path]);
      return { id: sent.p_resource_id, original: 'uploading', original_path: path };
    },
    finish_handout_original: sent => ({ original: allUp(sent.p_resource_id) ? 'ready' : 'uploading' }),
    start_quiz_picture_upload: sent => {
      const path = [theirs.course, sent.p_assessment_id, sent.p_picture_id].join('/') + '.jpg';
      goesUp(sent.p_picture_id, ['quiz-pictures/' + path]);
      return { id: sent.p_picture_id, status: 'uploading', path };
    },
    finish_quiz_picture_upload: sent => ({
      id: sent.p_picture_id,
      status: allUp(sent.p_picture_id) ? 'ready' : 'uploading',
    }),
    post_bulletin: sent => {
      const at = (sent.p_files ?? []).map((file, position) => {
        const id = create();
        const paths = Array.from({ length: file.pages }, (_, i) => `${sent.p_course_id}/${id}/${i + 1}.jpg`);
        goesUp(
          id,
          paths.map(path => 'bulletin-files/' + path),
        );
        return { ...file, id, position, status: 'uploading', paths };
      });
      const posted_at = at.length ? null : '2026-12-30T18:00:00Z';
      return { bulletin: { ...sent.p_bulletin, id: create(), posted_at, visible: !at.length, files: at } };
    },
    finish_bulletin_file: sent => ({
      status: allUp(sent.p_bulletin_file_id) ? 'ready' : 'uploading',
      missing: allUp(sent.p_bulletin_file_id) ? [] : [1],
    }),
  };
  /** What the app reads back of a rubric it saved. */
  const rows = {
    rubric: () => [...rubrics.values()].map(({ criteria, ...row }) => row),
    criterion: () => [...rubrics.values()].flatMap(r => r.criteria).map(({ checks, ...row }) => row),
    criterion_check: () =>
      [...rubrics.values()].flatMap(r => r.criteria).flatMap(c => c.checks.map(k => ({ ...k, criterion_id: c.id }))),
    criterion_tag: () => [],
    rubric_tag: () => [],
  };

  function refusal(sent) {
    const local = wordsIn(sent).find(word => localIds.has(word));
    if (local) return { code: '22P02', message: `invalid input syntax for type uuid: "${local}"` };
    const named = Object.entries(sent)
      .filter(([name]) => NAMES_A_THING.test(name))
      .flatMap(([, value]) => wordsIn(value));
    const unknown = named.find(id => !(UUID.test(id) && (theirs.has(id) || made.has(id) || waiting.has(id))));
    return unknown ? { code: 'P0002', message: 'not found: ' + unknown } : null;
  }

  const tables = {
    refusesWork: false,
    arrived,
    refused,
    files,
    again,
    /** A read, or a save the way its tables take it. */
    answer(name, sent) {
      if (rows[name]) return { json: rows[name]() };
      if (name === 'list_categories') return { json: categories(sent.p_course_id) };
      if (/^(?:get|list|bootstrap)_/.test(name)) return { json: null };
      const why = refusal(sent);
      if (why) {
        refused.push({ name, sent, why });
        return { status: 400, json: why };
      }
      const makesOne = /^(?:create|upsert|duplicate|save)_/.test(name) && !sent.p_id;
      const answer = (answers[name] ?? (() => (makesOne ? create() : { ok: true, result: 'saved' })))(sent);
      arrived.push({ name, sent, answer });
      return { json: answer };
    },
    /** A file, as the storage takes it: once, and never over another. */
    file(path, bytes) {
      if (files.has(path)) again.push(path);
      if (files.has(path)) return { status: 409, json: { statusCode: '409', message: 'The resource already exists' } };
      files.set(path, bytes);
      return { json: { Key: path, Id: randomUUID() } };
    },
  };
  return tables;
}
