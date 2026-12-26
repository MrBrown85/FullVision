// scripts/prove/vitest-reporter.mjs: writes what each test did, and the error it failed on, to FV_PROVE_REPORT.
//
// Vitest's own JSON reporter keeps only an error's text. It drops the error's kind and its cause, so an assertion
// inside a fast-check property reads the same as a crash inside one.
import fs from 'node:fs';

const plain = error => {
  const chain = [];
  for (let e = error; e && chain.length < 5; e = e.cause)
    chain.push({ name: e.name, message: String(e.message), stack: String(e.stack ?? '') });
  return chain;
};

export default class {
  onTestRunEnd(modules, unhandled) {
    const tests = modules.flatMap(m =>
      [...m.children.allTests()].map(t => {
        const { state, errors } = t.result();
        return { name: t.fullName, title: t.name, state, errors: (errors ?? []).map(plain) };
      }),
    );
    const suites = modules.flatMap(m => [...m.children.allSuites()]);
    const errors = [...[...modules, ...suites].flatMap(s => s.errors()), ...unhandled].map(plain);
    fs.writeFileSync(/** @type {string} */ (process.env.FV_PROVE_REPORT), JSON.stringify({ tests, errors }));
  }
}
