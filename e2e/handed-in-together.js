// A hand-in with any two or more parts at once, for the browser tests: Demo Mode's sample class, where one student's is made up
// of the class's own samples of each. The live data layer's only: it is the file that layer's Demo Mode opens with.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const [WHO, PIECE] = ['Priya Kaur', 'Plate Tectonics Presentation'];
export const LINK = 'https://example.com/plates-talk';
const [STUDENT, WORK, HANDIN] = ['st9', 'sci8a5', 'every-part'];

/** What the hand-in holds of each kind, and its files. */
const PARTS = {
  writing: sample => ({ fields: { writing: sample.of('demo-sub-st8-sci8a4').writing } }),
  photos: () => ({ files: ['demo-sub-st2-sci8a1-p1', 'demo-sub-st2-sci8a1-p2'] }),
  file: () => ({ files: ['demo-sub-st12-kept-kept'] }),
  link: sample => ({ fields: { link: { ...sample.of('demo-rec-sci8a5-st4').link, url: LINK, by: STUDENT } } }),
  recording: sample => ({
    fields: { recording: sample.of('demo-rec-sci8a5-st9').recording },
    files: ['demo-rec-sci8a5-st9-1', 'demo-rec-sci8a5-st9-2'],
  }),
};

/** The sample class, where this is all that is in on the piece. */
function classWith(kinds) {
  const sample = JSON.parse(readFileSync(resolve('door/sampleClass.json'), 'utf8'));
  const { things } = sample;
  const of = id => things.find(each => each.id === id).fields;
  const made = kinds.map(kind => PARTS[kind]({ of }));
  const files = made
    .flatMap(({ files: ids = [] }) => ids)
    .map(id => {
      const fields = { ...of(id), handin: HANDIN };
      const own = `${HANDIN}-${id}`;
      if (sample.files[id]) sample.files[own] = sample.files[id];
      return { thing: 'file', id: own, fields };
    });
  const fields = { student: STUDENT, work: WORK, version: 1, onPaper: false, isByStudent: true, isLate: false };
  const handin = {
    ...things.find(({ id }) => id === 'demo-rec-sci8a5-st9'),
    id: HANDIN,
    fields: Object.assign(fields, ...made.map(each => each.fields ?? {})),
  };
  const gone = things.filter(each => each.thing === 'handin' && each.fields.work === WORK).map(({ id }) => id);
  Object.assign(of(WORK), { takes: ['photos', 'files', 'writing', 'recording', 'link'] });
  sample.things = [
    ...things.filter(each => !gone.includes(each.id) && !gone.includes(each.fields.handin)),
    handin,
    ...files,
  ];
  return sample;
}

/** Demo Mode opens with this handed in by WHO on PIECE: writing, photos, file, link, recording. */
export const handInTogether = (page, kinds) =>
  page.route(/\/sampleClass[^/]*\.js(on)?(\?|$)/, route =>
    route.fulfill({ contentType: 'text/javascript', body: `export default ${JSON.stringify(classWith(kinds))}` }),
  );
