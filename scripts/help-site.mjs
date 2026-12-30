#!/usr/bin/env node
/**
 * Serves a build of fullvision.ca as it is since the switch (the new web app laid over today's build), for the Help
 * tools: scripts/help-walk.mjs and scripts/help-video/build.mjs play each article's steps in its Demo Mode.
 *
 *   FV_SITE=new SUPABASE_URL=https://e2e-test.supabase.co SUPABASE_KEY=k bash scripts/build.sh test-results/help-site
 *   node scripts/help-site.mjs [folder] [port]      default: test-results/help-site on 8600
 *
 * It answers the addresses in the build's own _redirects, and sends no policy: the pictures don't depend on one.
 */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const KINDS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.mp4': 'video/mp4',
  '.csv': 'text/csv; charset=utf-8',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
};

/** @param {string} folder @param {number} port */
export async function helpSite(folder, port) {
  const rewrites = new Map();
  const lines = await readFile(join(folder, '_redirects'), 'utf-8').catch(() => '');
  for (const line of lines.split('\n')) {
    const [from, to, status] = line.trim().split(/\s+/);
    if (from && to && status === '200') rewrites.set(from, to);
  }
  const fileAt = async path => {
    const file = join(folder, path);
    if (!file.startsWith(folder)) return null;
    const is = await stat(file).catch(() => null);
    if (is?.isDirectory()) return fileAt(join(path, 'index.html'));
    if (is) return file;
    return extname(path)
      ? null
      : stat(file + '.html').then(
          () => file + '.html',
          () => null,
        );
  };
  const server = createServer(async (req, res) => {
    const { pathname } = new URL(req.url, 'http://localhost');
    const bare = pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname;
    const file = await fileAt(rewrites.get(bare) ?? decodeURIComponent(pathname));
    if (!file) return void res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
    res.writeHead(200, {
      'Content-Type': KINDS[extname(file)] ?? 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(await readFile(file));
  });
  await new Promise(ok => server.listen(port, ok));
  return {
    base: 'http://localhost:' + server.address().port,
    stop: () => (server.closeAllConnections(), server.close()),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const site = await helpSite(
    resolve(root, process.argv[2] || 'test-results/help-site'),
    Number(process.argv[3]) || 8600,
  );
  console.log('Help site at ' + site.base);
}
