// The new app in the Firefox a teacher has, driven by geckodriver, with the accessibility check that takes Playwright's down.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
const D = 'http://127.0.0.1:4444',
  APP = 'http://localhost:9347';
spawn('geckodriver', ['--port', '4444'], { stdio: 'ignore' });
await new Promise(r => setTimeout(r, 2000));
const ask = async (method, path, body) => {
  const res = await fetch(D + path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  const { value } = await res.json();
  if (value?.error) throw new Error(value.error + ': ' + value.message);
  return value;
};
const made = await ask('POST', '/session', {
  capabilities: {
    alwaysMatch: {
      'moz:firefoxOptions': { args: ['-headless', '--width=1440', '--height=900'] },
      timeouts: { script: 60000 },
    },
  },
});
console.log('STOCK Firefox', made.capabilities.browserVersion);
const S = '/session/' + made.sessionId;
const run = (script, args = []) => ask('POST', S + '/execute/async', { script, args });
const go = async url => {
  await ask('POST', S + '/url', { url: APP + url });
  await new Promise(r => setTimeout(r, 4000));
};
const axe = readFileSync('node_modules/axe-core/axe.min.js', 'utf8');
const twice = `const d = document.createElement('div'); d.innerHTML = '<b id=n>name</b><i aria-labelledby=n>x</i>'; document.body.append(d);
  const i = d.querySelector('i'); const a = i.ariaLabelledByElements, b = i.ariaLabelledByElements; d.remove(); return [String(a && a.length), a === b];`;
await go('/health.html').catch(() => {});
console.log(
  'STOCK twice',
  JSON.stringify(
    await ask('POST', S + '/execute/sync', { script: twice, args: [] }).catch(e => 'WENT DOWN ' + e.message),
  ),
);
await go('/login.html?demo=1');
await new Promise(r => setTimeout(r, 8000));
console.log(
  'STOCK open',
  JSON.stringify(
    await ask('POST', S + '/execute/sync', {
      script: 'return [location.href, document.body.innerText.slice(0, 300), document.querySelectorAll("*").length]',
      args: [],
    }),
  ),
);
for (const path of ['/dashboard', '/class-settings', '/class-settings?tab=students', '/reports', '/assignments/new'])
  for (let i = 0; i < 3; i++) {
    try {
      await go(path);
      await ask('POST', S + '/execute/sync', { script: axe + ';window.axe = axe;', args: [] });
      const n = await run(
        'const done = arguments[0]; axe.run(document, { runOnly: ["wcag2a", "wcag2aa"] }).then(r => done([location.href, document.querySelectorAll("*").length, r.violations.length, r.passes.length]), e => done(String(e)));',
      );
      console.log('STOCK', path, JSON.stringify(n));
    } catch (e) {
      console.log('STOCK', path, 'WENT DOWN', e.message);
    }
  }
await ask('DELETE', S).catch(() => {});
process.exit(0);
