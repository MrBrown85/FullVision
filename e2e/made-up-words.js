// A transcript made on this computer, with made-up words.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** In place of the worker that writes the words out: the model isn't in a test. */
const WORDS = `self.onmessage = async ({ data: { type, id } }) => {
  if (type === 'prepare') self.postMessage({ type: 'ready' });
  await new Promise(done => setTimeout(done, 700));
  if (type === 'segment') self.postMessage({ type: 'chunks', id, chunks: [
    { s: 0, e: 3, text: 'Plates move slowly.' },
    { s: 4, e: 7, text: 'They meet at boundaries.' },
  ] });
};`;

export async function writesWords(page) {
  const model = readFileSync(resolve('scripts/transcribe-model.json'), 'utf8');
  await page.route('**/shared/transcribe-worker.js', to => to.fulfill({ contentType: 'text/javascript', body: WORDS }));
  await page.route('**/models/transcribe/**', to => to.fulfill({ contentType: 'application/json', body: model }));
}
