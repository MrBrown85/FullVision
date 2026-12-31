// The new web app as the live site builds it, for the browser tests, with one line more: Demo Mode's server takes what a student
// sent, which nobody sends there, so a test can start from a class with hand-ins (e2e/translate/). The live build hasn't it.
import { resolve } from 'node:path';
import app from './vite.app.config.mjs';

const DEMO = resolve(import.meta.dirname, 'data-api/demo.ts');
const BEFORE = "    if ('arrived' in entry)";
const takesSent = {
  name: 'fv-tests-take-sent',
  enforce: /** @type {const} */ ('pre'),
  /** @param {string} code @param {string} id */
  transform(code, id) {
    if (id.split('?')[0] !== DEMO) return null;
    if (code.split(BEFORE).length !== 2)
      throw new Error('vite.e2e.config.mjs: data-api/demo.ts has changed; mend BEFORE');
    return code.replace(
      BEFORE,
      `    if ('took' in entry) return void this.#server.take(classId, entry.took);\n${BEFORE}`,
    );
  },
};

export default async env => {
  const config = typeof app === 'function' ? await app(env) : app;
  return { ...config, plugins: [takesSent, ...(config.plugins ?? [])] };
};
