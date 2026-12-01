#!/usr/bin/env node
/**
 * Puts the transcript model into the built site (docs/plans/audio-submissions-plan.md,
 * slice A10; shared/transcribe.js).
 *
 * The weights are too big for git, so the build downloads them: one pinned
 * revision of one Hugging Face repository, named with every file's size and
 * SHA-256 in scripts/transcribe-model.json. Each file is checked against
 * those values before it is written into dist/models/transcribe/<version>/.
 * The browser only ever asks fullvision.ca for them; nothing at run time
 * reaches Hugging Face. The library (Transformers.js) comes the same way,
 * from its npm tarball checked against the registry's integrity, into
 * dist/vendor/transformers/ (vendor/transformers/README.md says why).
 *
 * A failed download never fails a release: the script says so loudly, writes
 * no manifest, and exits 0. Without dist/models/transcribe/<version>/manifest.json
 * the app says transcripts are not available yet.
 *
 * Downloads are kept in node_modules/.cache/fv-transcribe/ (Netlify keeps
 * node_modules between builds), so a build after the first copies them.
 *
 *   node scripts/fetch-transcribe-model.mjs dist        fetch, check, copy into dist/
 *   node scripts/fetch-transcribe-model.mjs --pin       write sizes and SHA-256s into the JSON (refreshing only)
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PIN_FILE = join(root, 'scripts/transcribe-model.json');

/** The files the model needs, in the order they download. */
export const MODEL_FILES = [
  'config.json',
  'generation_config.json',
  'preprocessor_config.json',
  'tokenizer.json',
  'tokenizer_config.json',
  'onnx/encoder_model_quantized.onnx',
  'onnx/decoder_model_merged_quantized.onnx',
];

/** @param {string} file */
function sha256Of(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

/** npm's integrity string for a file. @param {string} file */
function integrityOf(file) {
  return 'sha512-' + createHash('sha512').update(readFileSync(file)).digest('base64');
}

/**
 * The library comes from its npm tarball, checked against the registry's
 * integrity, not from git: GitHub's push protection reads a model name in
 * the minified file as a secret and refuses it (vendor/transformers/README.md).
 */
async function fetchLibrary(lib, distDir, cacheRoot) {
  const tgz = join(cacheRoot, 'transformers-' + lib.package.split('@').pop() + '.tgz');
  if (!existsSync(tgz) || integrityOf(tgz) !== lib.integrity) await download(lib.tarball, tgz);
  if (integrityOf(tgz) !== lib.integrity) {
    rmSync(tgz, { force: true });
    throw new Error(lib.package + ': the tarball is not the one npm published');
  }
  const unpacked = join(cacheRoot, 'transformers-unpacked');
  rmSync(unpacked, { recursive: true, force: true });
  mkdirSync(unpacked, { recursive: true });
  execFileSync('tar', ['-xzf', tgz, '-C', unpacked, lib.file]);
  const file = join(unpacked, lib.file);
  if (sha256Of(file) !== lib.sha256) throw new Error(lib.file + ': SHA-256 is not the pinned one');
  mkdirSync(dirname(join(distDir, lib.path)), { recursive: true });
  copyFileSync(file, join(distDir, lib.path));
}

/** @param {{ repo: string, revision: string }} pin @param {string} path */
function sourceUrl(pin, path) {
  return 'https://huggingface.co/' + pin.repo + '/resolve/' + pin.revision + '/' + path;
}

/** Downloads one file to `dest` through a temporary name, so a cut-off download never looks whole. */
async function download(url, dest) {
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(url + ': HTTP ' + res.status);
  const bytes = Buffer.from(await res.arrayBuffer());
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest + '.part', bytes);
  renameSync(dest + '.part', dest);
}

/** The cached copy of one file, downloaded when missing or wrong. @returns {Promise<string>} its path */
async function cached(pin, entry, cacheDir) {
  const file = join(cacheDir, entry.path);
  if (existsSync(file) && sha256Of(file) === entry.sha256) return file;
  await download(sourceUrl(pin, entry.path), file);
  const got = sha256Of(file);
  if (got !== entry.sha256) {
    rmSync(file, { force: true });
    throw new Error(entry.path + ': SHA-256 ' + got + ', expected ' + entry.sha256);
  }
  return file;
}

/** Fetches, checks and copies every file; writes the manifest last. */
export async function fetchModel(distDir, cacheRoot) {
  const pin = JSON.parse(readFileSync(PIN_FILE, 'utf-8'));
  if (!pin.files.length) throw new Error('scripts/transcribe-model.json lists no files');
  await fetchLibrary(pin.library, distDir, cacheRoot);
  const cacheDir = join(cacheRoot, pin.version);
  const outDir = join(distDir, 'models/transcribe', pin.version);
  for (const entry of pin.files) {
    const file = await cached(pin, entry, cacheDir);
    mkdirSync(dirname(join(outDir, entry.path)), { recursive: true });
    copyFileSync(file, join(outDir, entry.path));
  }
  const wasm = join(distDir, pin.runtime.path);
  if (!existsSync(wasm) || sha256Of(wasm) !== pin.runtime.sha256) {
    throw new Error(pin.runtime.path + ' is missing or not ' + pin.runtime.package + ' (scripts/build.sh copies it)');
  }
  const runtime = { path: pin.runtime.path, bytes: pin.runtime.bytes, sha256: pin.runtime.sha256 };
  const manifest = {
    version: pin.version,
    runtime,
    files: pin.files.map(f => ({ path: f.path, bytes: f.bytes, sha256: f.sha256 })),
  };
  writeFileSync(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  return { outDir, bytes: pin.files.reduce((s, f) => s + f.bytes, 0) };
}

/** Refreshing only: downloads each named file and writes its size and SHA-256 into the JSON. */
async function pinFiles(cacheRoot) {
  const pin = JSON.parse(readFileSync(PIN_FILE, 'utf-8'));
  const files = [];
  for (const path of MODEL_FILES) {
    const file = join(cacheRoot, pin.version, path);
    if (!existsSync(file)) await download(sourceUrl(pin, path), file);
    files.push({ path, bytes: readFileSync(file).length, sha256: sha256Of(file) });
  }
  writeFileSync(PIN_FILE, JSON.stringify({ ...pin, files }, null, 2) + '\n');
  console.log('Pinned ' + files.length + ' files for ' + pin.version);
}

async function main() {
  const args = process.argv.slice(2);
  const cacheRoot = process.env.FV_TRANSCRIBE_CACHE || join(root, 'node_modules/.cache/fv-transcribe');
  if (args[0] === '--pin') return pinFiles(cacheRoot);
  const dist = resolve(args[0] || 'dist');
  try {
    const { outDir, bytes } = await fetchModel(dist, cacheRoot);
    console.log('Transcript model ready: ' + outDir + ' (' + (bytes / 1e6).toFixed(1) + ' MB)');
  } catch (err) {
    const line = '='.repeat(72);
    console.error(line);
    console.error('TRANSCRIPT MODEL NOT FETCHED. The build goes on without it;');
    console.error('the app will say transcripts are not available yet.');
    console.error(String(err && err.message ? err.message : err));
    console.error(line);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
