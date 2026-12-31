// A hand-in with any two or more parts at once, for the browser tests: Demo Mode's sample class, where one student's is made up
// of the class's own samples of each. The live data layer's only: it is the file that layer's Demo Mode opens with.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const [WHO, PIECE] = ['Priya Kaur', 'Plate Tectonics Presentation'];
export const LINK = 'https://example.com/plates-talk';
/** A first try's, once there is another. */
export const FIRST_LINK = 'https://example.com/first-talk';
/** What the teacher's own transcript of the recording says, and of a first try's. */
export const [SAID, FIRST_SAID] = ['The plates moved apart.', 'The plates slid past.'];
const [STUDENT, WORK] = ['st9', 'sci8a5'];
const SOUNDS = ['demo-rec-sci8a5-st9-1', 'demo-rec-sci8a5-st9-2'];

/** What a hand-in holds of each kind, and its files. Of two tries the first has the sample recording's first part, and the
    second its second. */
const PARTS = {
  writing: ({ of }) => ({ fields: { writing: of('demo-sub-st8-sci8a4').writing } }),
  photos: () => ({ files: ['demo-sub-st2-sci8a1-p1', 'demo-sub-st2-sci8a1-p2'] }),
  file: () => ({ files: ['demo-sub-st12-kept-kept'] }),
  link: ({ of, isFirst }) => ({
    fields: { link: { ...of('demo-rec-sci8a5-st4').link, url: isFirst ? FIRST_LINK : LINK, by: STUDENT } },
  }),
  recording: ({ of, isFirst, isTwice }) => {
    const files = isTwice ? [SOUNDS[isFirst ? 0 : 1]] : SOUNDS;
    const lines = [{ at: 0, part: of(files[0]).audio.part, text: isFirst ? FIRST_SAID : SAID }];
    const { recording } = of('demo-rec-sci8a5-st9');
    return { fields: { recording, transcript: { lang: 'en', lines } }, files };
  },
};

/** One hand-in, with its files. */
function handedIn(sample, of, kinds, at, isTwice) {
  const id = `every-part-${at + 1}`;
  const made = kinds.map(kind => PARTS[kind]({ of, isFirst: isTwice && at === 0, isTwice }));
  const files = made
    .flatMap(({ files: ids = [] }) => ids)
    .map(from => {
      const own = `${id}-${from}`;
      if (sample.files[from]) sample.files[own] = sample.files[from];
      return { thing: 'file', id: own, fields: { ...of(from), handin: id } };
    });
  const fields = { student: STUDENT, work: WORK, version: at + 1, onPaper: false, isByStudent: true, isLate: false };
  const madeAt = `2026-12-0${5 + at}T22:10:00.000000Z`;
  return [
    { thing: 'handin', id, madeAt, fields: Object.assign(fields, ...made.map(each => each.fields ?? {})) },
    ...files,
  ];
}

/** The sample class, where these are the student's tries at the piece, and nothing else is in on it. */
function classWith(tries) {
  const sample = JSON.parse(readFileSync(resolve('data-api/sampleClass.json'), 'utf8'));
  const { things, marks } = sample;
  const of = id => things.find(each => each.id === id).fields;
  const gone = things.filter(each => each.thing === 'handin' && each.fields.work === WORK).map(({ id }) => id);
  const isTwice = tries.length > 1;
  const made = tries.flatMap((kinds, at) => handedIn(sample, of, kinds, at, isTwice));
  Object.assign(of(WORK), { takes: ['photos', 'files', 'writing', 'recording', 'link'] });
  if (isTwice) {
    const put = { whatToFix: 'Again', reviseBy: null, criteria: [], version: 1, first: null, isDone: false };
    marks.find(({ work, student }) => work === WORK && student === STUDENT).parts.push({ part: 'revision', put });
  }
  const isKept = ({ id, fields }) => !gone.includes(id) && !gone.includes(fields.handin);
  sample.things = [...things.filter(isKept), ...made];
  return sample;
}

/** Demo Mode opens with this handed in by WHO on PIECE: writing, photos, file, link, recording. A second list is their second
    try, once the first came back for revision. */
export const handInTogether = (page, ...tries) =>
  page.route(/\/sampleClass[^/]*\.js(on)?(\?|$)/, route =>
    route.fulfill({ contentType: 'text/javascript', body: `export default ${JSON.stringify(classWith(tries))}` }),
  );
