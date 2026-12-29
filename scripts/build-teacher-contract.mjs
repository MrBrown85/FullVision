// The contract between the server and the Swift teacher iPhone app (docs/plans/swift-teacher-app-plan.md,
// Stage 1): every database call the teacher phone page makes, written down as an OpenAPI 3.1 file.
//
// The list of calls comes from the feature inventory (scripts/feature-inventory-teacher.mjs): each call the
// phone page reaches, plus seven it cannot see (below). Each call's arguments and answer come from
// types/database.d.ts. The file is committed, and tests/teacher-app-contract.test.js holds the server to it: a
// change that would break an app already installed on a phone fails there.
//
//   node scripts/build-teacher-contract.mjs       writes docs/api/teacher-app.json
//   npm run build:teacher-contract                the same
//
// Run it again whenever the phone page starts to call something new, or a call gains an optional argument. The
// test says so when the file is out of date.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { format, resolveConfig } from 'prettier';
import { teacherInventory } from './feature-inventory-teacher.mjs';
import { readCalls } from './teacher-contract-types.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const OUT = 'docs/api/teacher-app.json';

/** The calls the inventory's reading cannot see. The app names the first three with a variable, not in quotes, and
    reads a quiz's tries through GraderQuiz.load, too plain a name for it to follow. So are TeamRequests.answer and
    restoreAccount, which sign-in offers. */
export const FOUND_BY_HAND = [
  'save_push_subscription',
  'delete_push_subscription',
  'update_observation_follow_up',
  'list_quiz_tries',
  'list_quiz_written',
  'answer_team_request',
  'restore_teacher',
];

export const camel = name =>
  name
    .split('_')
    .filter(Boolean)
    .map((w, i) => (i ? w[0].toUpperCase() + w.slice(1) : w))
    .join('');

/** { calls: sorted RPC names, storage: [{ bucket, operation }] } for the phone page. */
export function phoneCalls(root = ROOT) {
  const inv = teacherInventory({ root });
  const reached = inv.calls.filter(c => c.phone.length);
  const rpc = new Set([...reached.filter(c => c.kind === 'rpc').map(c => c.call), ...FOUND_BY_HAND]);
  const storage = reached
    .filter(c => c.kind === 'storage')
    .map(c => {
      const m = /^storage (.+): (\w+)$/.exec(c.call);
      if (!m) throw new Error(`teacher contract: cannot read the storage call "${c.call}"`);
      return { bucket: m[1], operation: m[2] };
    })
    .sort((a, b) => a.bucket.localeCompare(b.bucket) || a.operation.localeCompare(b.operation));
  return { calls: [...rpc].sort(), storage };
}

const sortKeys = v =>
  Array.isArray(v)
    ? v.map(sortKeys)
    : v && typeof v === 'object'
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map(k => [k, sortKeys(v[k])]),
        )
      : v;

function operation(name, call) {
  const response = call.returns['x-void']
    ? { description: 'Nothing comes back.' }
    : { description: 'The answer.', content: { 'application/json': { schema: call.returns } } };
  return {
    post: {
      operationId: camel(name),
      summary: name,
      requestBody: {
        required: true,
        content: { 'application/json': { schema: { ...call.args, additionalProperties: false } } },
      },
      responses: { 200: response },
    },
  };
}

/** The contract as an object. `dts` is the text of types/database.d.ts. */
export function buildContract({ calls, storage }, dts) {
  const types = readCalls(dts, calls);
  const paths = {};
  const ids = new Map();
  for (const name of calls) {
    if (!types[name]) throw new Error(`teacher contract: ${name} is not in types/database.d.ts`);
    const id = camel(name);
    if (ids.has(id)) throw new Error(`teacher contract: ${name} and ${ids.get(id)} would both be called ${id}`);
    ids.set(id, name);
    paths[`/rpc/${name}`] = operation(name, types[name]);
  }
  return sortKeys({
    openapi: '3.1.0',
    info: {
      title: 'FullVision teacher app: database calls',
      version: '1',
      description:
        'Every database call the teacher phone page makes. Made by scripts/build-teacher-contract.mjs from ' +
        'types/database.d.ts; do not edit by hand. A call here only ever gains optional arguments and new answer ' +
        'fields (docs/plans/swift-teacher-app-plan.md, Decided First, point 3).',
    },
    servers: [
      {
        url: 'https://{project}.supabase.co/rest/v1',
        variables: { project: { default: 'project' } },
      },
    ],
    security: [{ apikey: [], bearer: [] }],
    components: {
      securitySchemes: {
        apikey: { type: 'apiKey', in: 'header', name: 'apikey' },
        bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      },
    },
    paths,
    'x-storage': storage,
  });
}

/** The contract as the text that is committed, formatted as prettier formats JSON. */
export async function contractText(root = ROOT) {
  const dts = readFileSync(resolve(root, 'types/database.d.ts'), 'utf8');
  const json = JSON.stringify(buildContract(phoneCalls(root), dts));
  const file = resolve(root, OUT);
  return format(json, { ...(await resolveConfig(file)), parser: 'json', filepath: file });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const text = await contractText();
  writeFileSync(resolve(ROOT, OUT), text);
  console.log(`wrote ${OUT}: ${Object.keys(JSON.parse(text).paths).length} calls`);
}
