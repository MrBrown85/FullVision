#!/usr/bin/env node
/**
 * The pictures an iPhone or iPad shows the moment the FullVision icon on its
 * Home Screen is tapped, before the page has drawn anything (Colin, Dec 6
 * 2026: "it shows this [white] for too long before the fullvision logo
 * appears"). iOS takes them from <link rel="apple-touch-startup-image">, one
 * per screen size, and reads them only when the icon is added: an icon added
 * before them keeps the white until it is added again.
 *
 * Each picture is the loading screen's first frame (shared/loading-screen.css):
 * the logo, its shadow and FullVision in the middle of the page colour, light
 * and dark, so the page's own loading screen takes its place with no jump.
 * The pages draw that same frame before their scripts run (launch.html, the
 * phone app's #m-loading, the desktop's, the student page's #app).
 *
 *   node scripts/launch-images.mjs     write assets/launch/*.png and the
 *                                      link tags between the markers in the pages
 *
 * Run it again after a change to the loading screen's look or a new iPhone size.
 */
import { mkdirSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join, resolve, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { chromium } from '@playwright/test';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'assets', 'launch');

// Screens in CSS points, held upright, with their pixel ratio.
export const PHONES = [
  [440, 956, 3], // iPhone 16 Pro Max, 17 Pro Max
  [420, 912, 3], // iPhone Air
  [402, 874, 3], // iPhone 16 Pro, 17, 17 Pro
  [430, 932, 3], // iPhone 14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus
  [393, 852, 3], // iPhone 14 Pro, 15, 15 Pro, 16, 16e
  [428, 926, 3], // iPhone 12 Pro Max, 13 Pro Max, 14 Plus
  [390, 844, 3], // iPhone 12, 13, 14, 12 Pro, 13 Pro
  [375, 812, 3], // iPhone X, XS, 11 Pro, 12 mini, 13 mini
  [414, 896, 3], // iPhone XS Max, 11 Pro Max
  [414, 896, 2], // iPhone XR, 11
  [414, 736, 3], // iPhone 8 Plus
  [375, 667, 2], // iPhone 8, SE (2nd and 3rd)
];
export const PADS = [
  [1032, 1376, 2], // iPad Pro 13" (M4)
  [1024, 1366, 2], // iPad Pro 12.9"
  [834, 1210, 2], // iPad Pro 11" (M4)
  [834, 1194, 2], // iPad Pro 11"
  [820, 1180, 2], // iPad Air 10.9", iPad 10th
  [810, 1080, 2], // iPad 10.2"
  [768, 1024, 2], // iPad 9.7", mini 5
  [744, 1133, 2], // iPad mini 6 and 7
];
const SCHEMES = { light: '#f5f5f7', dark: '#1c1c1e' };

/** Every picture: [file, width, height, ratio, orientation, scheme]. */
export function pictures() {
  const out = [];
  for (const [kind, list] of [
    ['phone', PHONES],
    ['pad', PADS],
  ]) {
    for (const [w, h, r] of list) {
      const turns = kind === 'pad' ? ['portrait', 'landscape'] : ['portrait'];
      for (const o of turns) {
        for (const scheme of Object.keys(SCHEMES)) {
          const [vw, vh] = o === 'portrait' ? [w, h] : [h, w];
          out.push({ kind, file: `${vw}x${vh}@${r}-${scheme}.png`, w, h, vw, vh, r, o, scheme });
        }
      }
    }
  }
  return out;
}

/** The link tags for `kinds` ('phone', 'pad') and `schemes` (the student page is light only). */
export function linkTags(kinds, schemes, indent) {
  return pictures()
    .filter(p => kinds.includes(p.kind) && schemes.includes(p.scheme))
    .map(p => {
      const scheme = schemes.length > 1 ? ` and (prefers-color-scheme: ${p.scheme})` : '';
      const media =
        `(device-width: ${p.w}px) and (device-height: ${p.h}px) and (-webkit-device-pixel-ratio: ${p.r})` +
        ` and (orientation: ${p.o})${scheme}`;
      return `${indent}<link rel="apple-touch-startup-image" media="${media}" href="/assets/launch/${p.file}" />`;
    })
    .join('\n');
}

// The pages and which pictures each names. The markers keep the list the script's own.
export const PAGES = [
  { page: 'teacher-mobile/index.html', kinds: ['phone'], schemes: ['light', 'dark'] },
  { page: 'teacher/app.html', kinds: ['pad'], schemes: ['light', 'dark'] },
  { page: 's/index.html', kinds: ['phone', 'pad'], schemes: ['light'] },
];
const START = '<!-- launch images: scripts/launch-images.mjs writes these -->';
const END = '<!-- /launch images -->';

/** `html` with the tags between the markers replaced. */
export function withTags(html, entry) {
  const at = html.indexOf(START);
  const end = html.indexOf(END);
  if (at < 0 || end < at) throw new Error(entry.page + ': the launch image markers are missing');
  const indent = html.slice(html.lastIndexOf('\n', at) + 1, at);
  return (
    html.slice(0, at + START.length) +
    '\n' +
    linkTags(entry.kinds, entry.schemes, indent) +
    '\n' +
    indent +
    html.slice(end)
  );
}

// The loading screen's first frame, still: its own stylesheet, with the bars at rest and no line under it.
/* The frame's markup, as shared/loading-screen.js draws it with no line yet. The pages
   carry this same markup so it shows before any script runs (tests/launch-images.test.js). */
export const FRAME =
  '<div class="app-loading-mark" aria-hidden="true">' +
  '<svg class="app-loading-logo" viewBox="0 0 64 64">' +
  '<rect width="64" height="64" rx="15" fill="#0071e3" />' +
  '<rect class="app-loading-bar" x="13" y="38" width="8" height="10" rx="2" fill="#fff" opacity="0.55" />' +
  '<rect class="app-loading-bar" x="23" y="31" width="8" height="17" rx="2" fill="#fff" opacity="0.7" />' +
  '<rect class="app-loading-bar" x="33" y="24" width="8" height="24" rx="2" fill="#fff" opacity="0.85" />' +
  '<rect class="app-loading-bar" x="43" y="17" width="8" height="31" rx="2" fill="#fff" />' +
  '</svg>' +
  '<div class="app-loading-shadow"></div>' +
  '</div>' +
  '<div class="app-loading-title" aria-hidden="true">FullVision</div>' +
  '<div class="app-loading-text" aria-hidden="true"></div>';

function frameHtml(scheme) {
  return `<!doctype html><html><head>
<link rel="stylesheet" href="/shared/fonts.css"><link rel="stylesheet" href="/shared/tokens.css">
<link rel="stylesheet" href="/shared/loading-screen.css">
<style>html,body{margin:0;background:${SCHEMES[scheme]}}.app-loading{background:${SCHEMES[scheme]}}.app-loading-bar{animation:none!important}</style>
</head><body><div class="app-loading">${FRAME}</div></body></html>`;
}

const TYPES = { '.css': 'text/css', '.woff2': 'font/woff2', '.html': 'text/html' };

async function main() {
  if (existsSync(OUT)) rmSync(OUT, { recursive: true });
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const byRatio = new Map();
  for (const p of pictures()) {
    if (!byRatio.has(p.r + p.scheme)) {
      const context = await browser.newContext({ deviceScaleFactor: p.r, colorScheme: p.scheme });
      await context.route('http://launch.local/**', route => {
        const path = new URL(route.request().url()).pathname;
        if (path === '/frame') return route.fulfill({ contentType: 'text/html', body: frameHtml(p.scheme) });
        const file = join(ROOT, path);
        if (!file.startsWith(ROOT) || !existsSync(file)) return route.fulfill({ status: 404 });
        return route.fulfill({
          contentType: TYPES[extname(file)] || 'application/octet-stream',
          body: readFileSync(file),
        });
      });
      const page = await context.newPage();
      await page.goto('http://launch.local/frame');
      await page.evaluate(() => document.fonts.ready);
      byRatio.set(p.r + p.scheme, page);
    }
    const page = byRatio.get(p.r + p.scheme);
    await page.setViewportSize({ width: p.vw, height: p.vh });
    await page.screenshot({ path: join(OUT, p.file) });
  }
  await browser.close();
  for (const entry of PAGES) {
    const path = join(ROOT, entry.page);
    writeFileSync(path, withTags(readFileSync(path, 'utf-8'), entry));
  }
  // The pages as Prettier lays them out, so a run with nothing new changes nothing.
  spawnSync('npx', ['prettier', '--write', ...PAGES.map(e => e.page)], { cwd: ROOT, stdio: 'inherit' });
  console.log(pictures().length + ' launch images written to assets/launch/');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
