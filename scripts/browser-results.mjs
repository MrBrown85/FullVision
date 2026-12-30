// Reads what Playwright's json reporter wrote.
/** Every test of a report, with its file and its title: "group › title" inside a describe. */
export const testsIn = ({ specs = [], suites = [], title }, path = []) => [
  ...specs.flatMap(spec =>
    spec.tests.map(test => ({
      ...test,
      file: spec.file,
      line: spec.line,
      title: [...path, spec.title].join(' › '),
    })),
  ),
  ...suites.flatMap(suite => testsIn(suite, title === undefined ? path : [...path, suite.title])),
];
