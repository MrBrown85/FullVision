// Saves, in a real browser's storage: a tab closed offline, two tabs, and two teachers on one computer.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { chromium } from '@playwright/test';
import { makeDatabase } from '../throwaway.mjs';
import { server } from './server.mjs';
import { addAdult, level, makeWorld, stored } from './world.mjs';

const LAYER = join(import.meta.dirname, '../../layer');
const SITE = 'https://layer.test';
let stop = () => {};
let browser, mine, computer;
before(async () => {
  stop = makeDatabase();
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  stop();
});

/** Answers the layer's own files, and nothing else: there is no site here, only its storage. */
async function serve(route) {
  const { pathname } = new URL(route.request().url());
  if (!pathname.endsWith('.ts')) return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
  const body = stripTypeScriptTypes(readFileSync(join(LAYER, pathname), 'utf8'));
  return route.fulfill({ contentType: 'text/javascript', body });
}

test.beforeEach(async () => {
  ({ mine } = await makeWorld());
  computer = await browser.newContext();
  await computer.route('**', serve);
  await computer.exposeFunction('exchange', (person, sent) => server.exchange(person, sent));
  await computer.exposeFunction('classes', person => server.classes(person));
});
test.afterEach(() => computer.close());

/** A tab with the class open, and its owner or someone else signed in. */
async function tabFor(person) {
  const page = await computer.newPage();
  await page.goto(SITE);
  await page.evaluate(
    async ({ person, classId }) => {
      const [{ openChanges }, { browserStore }, { openClassList }] = await Promise.all(
        ['/changes.ts', '/browser-store.ts', '/class-list.ts'].map(file => import(file)),
      );
      const server = {
        exchange: ask => (window.isOffline ? Promise.reject(new Error('no internet')) : window.exchange(person, ask)),
        classes: () => window.classes(person),
      };
      const store = await browserStore(person);
      const changes = openChanges({ server, store, now: () => Date.now(), newId: () => crypto.randomUUID() });
      await changes.open(classId);
      window.app = changes;
      window.store = store;
      window.list = await openClassList({ teacher: person, server, store, changes });
    },
    { person, classId: mine.id },
  );
  const see = student =>
    page.evaluate(
      ([classId, key]) => Object.values(window.app.read(classId, key).parts).find(each => each.part === 'level')?.put,
      [mine.id, `${student}/${mine.lab}`],
    );
  return {
    page,
    see,
    give: edit => page.evaluate(([classId, each]) => void window.app.add(classId, [each]), [mine.id, edit]),
    setOffline: isOffline => page.evaluate(is => void (window.isOffline = is), isOffline),
    send: () =>
      page.evaluate(() =>
        window.app.send().then(
          () => 'sent',
          () => 'no answer',
        ),
      ),
    refreshList: () => page.evaluate(() => window.list.refresh()),
    listed: () => page.evaluate(() => window.list.read().map(each => each.id)),
    waiting: () => page.evaluate(() => window.app.saving().waiting),
  };
}
const three = { level: 3, sign: 0 };

test('a mark typed offline is there after the tab is closed, and is stored once the internet is back', async () => {
  const tab = await tabFor(mine.owner);
  await tab.refreshList();
  await tab.setOffline(true);
  await tab.give(level(mine, mine.ada, 3));
  assert.equal(await tab.send(), 'no answer');
  await tab.page.close();
  const again = await tabFor(mine.owner);
  assert.deepEqual(await again.listed(), [mine.id]);
  assert.deepEqual(await again.see(mine.ada), three);
  assert.equal(await again.send(), 'sent');
  assert.deepEqual(await stored(mine, mine.ada, 'level'), three);
  assert.equal(await (await tabFor(mine.owner)).waiting(), 0);
});

test('a page added offline is still kept after the tab is closed, and is let go only when it is told to', async () => {
  const tab = await tabFor(mine.owner);
  const id = randomUUID();
  const file = ([key, classId]) =>
    window.store.keepFiles([{ id: key, classId, data: new Blob(['a page']), small: null }]);
  await tab.page.evaluate(file, [id, mine.id]);
  await tab.page.close();
  const { page } = await tabFor(mine.owner);
  const kept = () => page.evaluate(() => window.store.files());
  assert.deepEqual(await kept(), [{ id, classId: mine.id }]);
  assert.equal(await page.evaluate(key => window.store.file(key).then(({ data }) => data.text()), id), 'a page');
  await page.evaluate(key => window.store.dropFile(key), id);
  assert.deepEqual(await kept(), []);
});

test('what the server refused is still there to be dealt with after the tab is closed', async () => {
  const tab = await tabFor(mine.owner);
  const refused = page => page.evaluate(classId => window.app.refused(classId).map(({ change }) => change.id), mine.id);
  const id = await tab.page.evaluate(
    ([classId, handin]) => {
      const edit = { thing: 'file', id: crypto.randomUUID(), part: 'handin', put: handin };
      return window.app.add(classId, [{ ...edit, part: 'here', put: true }, edit], { staysIfRefused: true });
    },
    [mine.id, randomUUID()],
  );
  assert.equal(await tab.send(), 'sent');
  await tab.page.close();
  const { page } = await tabFor(mine.owner);
  assert.deepEqual(await refused(page), [id]);
  await page.evaluate(([classId, key]) => window.app.letGo(classId, [key]), [mine.id, id]);
  assert.deepEqual([await refused(page), await refused((await tabFor(mine.owner)).page)], [[], []]);
});

test('two tabs show each other what was typed, and send it all', async () => {
  const [one, two] = [await tabFor(mine.owner), await tabFor(mine.owner)];
  await one.give(level(mine, mine.ada, 3));
  await two.give(level(mine, mine.ben, 4));
  await assert.doesNotReject(async () => {
    for (let tries = 0; !(await two.see(mine.ada)) || !(await one.see(mine.ben)); tries++) {
      if (tries > 100) throw new Error("a tab never showed the other's mark");
      await new Promise(done => setTimeout(done, 20));
    }
  });
  await Promise.all([one.send(), two.send()]);
  assert.deepEqual(await stored(mine, mine.ada, 'level'), three);
  assert.deepEqual(await stored(mine, mine.ben, 'level'), { level: 4, sign: 0 });
});

test('marks one teacher left waiting on a shared computer wait for them, whoever signs in next', async () => {
  const first = await tabFor(mine.owner);
  await first.setOffline(true);
  await first.give(level(mine, mine.ada, 3));
  await first.send();
  await first.page.close();
  const next = await tabFor(await addAdult(mine, 'edit'));
  assert.equal(await next.see(mine.ada), undefined);
  await next.send();
  assert.equal(await stored(mine, mine.ada, 'level'), null);
  await (await tabFor(mine.owner)).send();
  assert.deepEqual(await stored(mine, mine.ada, 'level'), three);
});
