// The rules that hold the server to the teacher app's calls (docs/plans/swift-teacher-app-plan.md, Decided First,
// point 3). An installed iPhone app keeps calling what it called the day it was built, so a call may only gain
// optional arguments and new fields in its answer. `problems` is a pure function so the test can prove it.

const WHY =
  'An installed teacher app calls it, and an iPhone keeps its old app until the teacher updates. ' +
  'Make the change a new call beside the old one, and leave the old one as it is (plan, Decided First, point 3).';

const kinds = s => (Array.isArray(s.type) ? s.type : s.type ? [s.type] : []);
const canon = v =>
  Array.isArray(v)
    ? v.map(canon)
    : v && typeof v === 'object'
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map(k => [k, canon(v[k])]),
        )
      : v;
const same = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));

/** An argument's type must stay exactly as the app was built with it. */
const sameArg = (a, b) => same(a, b);

/** What the app was told an answer holds must still be there. Json ({}) says nothing, so nothing is checked. */
function answerProblems(old, now, path) {
  if (!Object.keys(old).length) return []; // Json: the types say nothing about its insides
  if (old['x-void']) return [];
  if (now['x-void']) return [`its answer ${path} is now empty`];
  if (!Object.keys(now).length) return [`its answer ${path} is now untyped`];
  const bare = x =>
    kinds(x)
      .filter(k => k !== 'null')
      .sort();
  if (old.anyOf || now.anyOf) {
    if (!same(old, now)) return [`its answer ${path} changed type`];
  } else if (!same(bare(old), bare(now))) return [`its answer ${path} changed type`];
  const out = [];
  if (kinds(now).includes('null') && !kinds(old).includes('null')) out.push(`its answer ${path} can now be null`);
  if (old.enum && now.enum && old.enum.some(v => !now.enum.includes(v))) out.push(`its answer ${path} lost a value`);
  if (old.enum && !now.enum) out.push(`its answer ${path} is no longer one of a fixed set`);
  if (old.items && now.items) out.push(...answerProblems(old.items, now.items, `${path}[]`));
  if (old.properties) {
    const need = new Set(old.required || []);
    const have = new Set(now.required || []);
    for (const [k, v] of Object.entries(old.properties)) {
      if (!now.properties || !(k in now.properties)) out.push(`its answer lost the field ${path}.${k}`);
      else {
        if (need.has(k) && !have.has(k)) out.push(`its answer field ${path}.${k} is no longer always there`);
        out.push(...answerProblems(v, now.properties[k], `${path}.${k}`));
      }
    }
  }
  return out;
}

/**
 * What is wrong between the committed contract and the types now: a list of plain sentences, empty when the
 * server still honours every call. `now` is what `readCalls` (scripts/teacher-contract-types.mjs) gives for the
 * calls the contract names; a call missing from it is gone.
 */
export function problems(contract, now) {
  const out = [];
  for (const [path, item] of Object.entries(contract.paths || {})) {
    const name = path.replace(/^\/rpc\//, '');
    const old = item.post;
    const cur = now[name];
    const say = what => out.push(`Call ${name}: ${what}. ${WHY}`);
    if (!cur) {
      say('it is gone from the database types');
      continue;
    }
    const oldArgs = old.requestBody.content['application/json'].schema;
    const oldNeed = new Set(oldArgs.required || []);
    const newNeed = new Set(cur.args.required || []);
    for (const [arg, schema] of Object.entries(oldArgs.properties || {})) {
      if (!(arg in cur.args.properties)) say(`the argument ${arg} was removed or renamed`);
      else {
        if (!sameArg(schema, cur.args.properties[arg])) say(`the argument ${arg} changed type`);
        if (!oldNeed.has(arg) && newNeed.has(arg)) say(`the argument ${arg} used to be optional and is now required`);
      }
    }
    for (const arg of Object.keys(cur.args.properties)) {
      if (!(arg in (oldArgs.properties || {})) && newNeed.has(arg))
        say(`it gained the argument ${arg}, which is not optional`);
    }
    const oldRet = old.responses['200'].content?.['application/json']?.schema ?? { 'x-void': true };
    for (const p of answerProblems(oldRet, cur.returns, '')) say(p);
  }
  return out;
}
