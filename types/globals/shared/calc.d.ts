// What shared/calc.js sets for other files to use, as the type check sees it.
interface Window {
  // Set by shared/calc.js for tests and the console. Nothing checked reads it.
  Calc: unknown;
}
