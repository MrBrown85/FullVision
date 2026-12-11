// Number With a Unit answers, bodies and keys, with whether shared/calc.js's quizNumberResult has each waiting To
// Assess: the cases quiz_types_finish.py's parity scenario holds fv_private.quiz_number_waits to.
//   node quiz_number_cases.mjs <repo root>   prints [[answer, body, key, waits], ...] as JSON
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { appSource } from '../../tests/helpers/app-source.js';
const root = process.argv[2];
const ctx = {};
ctx.window = ctx; // the modules' bridge lines write to window
vm.createContext(ctx);
vm.runInContext(appSource(root + '/shared/quiz-try-rules.js'), ctx);
vm.runInContext(appSource(root + '/shared/quiz-number.js'), ctx);
const calc = readFileSync(root + '/shared/calc.js', 'utf8');
const fn = name => calc.match(new RegExp('function ' + name + '\\([\\s\\S]*?\\n}\\n'))[0];
vm.runInContext(fn('_onPaper') + fn('quizNumberResult') + ';globalThis.result = quizNumberResult;', ctx);

const SIGMA = 'Σ';
const bodies = [
  { unit: 'cm' },
  { unit: 'cm', fractions: true },
  { unit: 'cups', fractions: true },
  { unit: 'm/s' },
  { unit: 'CM.' },
  { unit: SIGMA + 'x' },
  { fractions: true },
];
const rules = [
  { unit_required: true, missing_unit: 'assess' },
  { unit_required: true, missing_unit: 'assess' },
  { unit_required: true, missing_unit: 'assess' },
  { unit_required: true, missing_unit: 'wrong' },
  { unit_required: false, missing_unit: 'assess' },
  null,
];
const answers = [2.25, 2.25, 2.25, 2.7, 0.3, 1 / 3, 1e12, -2.5, 0, 12.4, 0.1];
const tolerances = [null, 0, 0.05, 0.0500000000005, 1e-13, 0.1, 0.45];
const accepted = [null, ['2.25 cm'], [2.5], ['9/4 CM.'], ['2.25 m', 'x'], [0.30000000000000004]];
const numbers = [
  '2.25',
  '2,25',
  '9/4',
  '2 1/4',
  '2.3',
  '2.2',
  '-2.5',
  '.3',
  '0.30000000000000004',
  '1/3',
  '0.333333333333',
  '1000000000000',
  '1000000000001',
  '12.',
  '0',
  '-0',
  '2.7',
  '2.75',
  '0.1',
  '2 1/4/2',
  '9/0',
  '2.2.5',
  '7/3',
  '12.4',
];
const units = [
  '',
  ' cm',
  'cm',
  ' CM.',
  ' m',
  ' cm ',
  ' c m',
  ' ' + SIGMA + 'x',
  '\tcm',
  ' cm\nx',
  ' 1cm',
  ' /cm',
  'cups',
  ' Cups.',
  ' m/s',
  ' cm',
  ' cm ',
  ' c m',
  ' cm.',
  ' cm..',
];
let seed = 5;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const pick = xs => xs[Math.floor(rnd() * xs.length)];
const out = [];
for (let i = 0; i < 20000; i++) {
  const body = pick(bodies);
  const key = { answer: pick(answers), tolerance: pick(tolerances), accepted: pick(accepted), rules: pick(rules) };
  const typed = rnd() < 0.08 ? pick(answers) : (rnd() < 0.1 ? '  ' : '') + pick(numbers) + pick(units);
  const k = { answer: key.answer, tolerance: key.tolerance, accepted: key.accepted, rules: key.rules };
  const waits = ctx.result({ kind: 'number', body }, typed, k) === 'waiting';
  out.push([typed, body, key, waits]);
}
process.stdout.write(JSON.stringify(out));
