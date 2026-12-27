// The files students send, kept in memory and answered as Supabase's file storage does: the server's key makes links, a
// link takes or gives one file, and a teacher is given a link only to a file the database's own rule lets them read.
import { randomUUID } from 'node:crypto';
import { ask, quoted } from './local-database.js';

const files = new Map(); // "bucket/path" -> { type, bytes }
const links = new Map(); // token -> what it does, and to which file

const API = '/storage/v1/object/';
const said = (status, body) => ({ status, type: 'application/json', body: Buffer.from(JSON.stringify(body)) });
const missing = () => said(404, { statusCode: '404', error: 'not_found', message: 'Object not found' });

function linkTo(act, name) {
  const token = randomUUID();
  links.set(token, `${act}/${name}`);
  return `/object/${act}/${name}?token=${token}`;
}

const given = name => {
  const file = files.get(name);
  return file ? { status: 200, type: file.type, body: file.bytes } : missing();
};

/** `putRow` adds the file's row, for the rule on who may read it and the check on what came. False when that is refused. */
async function keep(name, file, putRow) {
  if (files.has(name)) return said(409, { statusCode: '409', error: 'Duplicate', message: 'Already exists' });
  const [bucket, ...path] = name.split('/');
  const about = { size: file.bytes.length, mimetype: file.type };
  await ask(`grant select, insert on storage.objects to authenticated;
    insert into storage.buckets (id, name) values (${quoted(bucket)}, ${quoted(bucket)}) on conflict do nothing`);
  const row = `insert into storage.objects (bucket_id, name, metadata)
    values (${quoted(bucket)}, ${quoted(path.join('/'))}, ${quoted(JSON.stringify(about))})`;
  if (!(await putRow(row))) return said(400, { statusCode: '403', error: 'Unauthorized', message: 'Not allowed' });
  files.set(name, file);
  return said(200, { Key: name });
}

/** What a stored file holds. @param {string} name "bucket/path" */
export const stored = name => files.get(name)?.bytes ?? null;

/** A teacher's own upload of one file, sent as a form. `putRow` asks the database as them. Null for anything else. */
export async function uploadFromTeacher({ method, url, type, bytes }, putRow) {
  const at = new URL(url).pathname.slice(API.length);
  if (method !== 'POST' || !type?.startsWith('multipart/form-data') || !bytes) return null;
  const form = await new Response(bytes, { headers: { 'content-type': type } }).formData();
  const file = [...form.values()].find(value => value instanceof Blob);
  return keep(at, { type: file.type, bytes: Buffer.from(await file.arrayBuffer()) }, putRow);
}

/** What a browser asks of a link it was given. Null when it is not one. */
export async function openLink({ method, url, type, bytes }) {
  const { pathname, searchParams } = new URL(url);
  const at = pathname.slice(API.length);
  if (!pathname.startsWith(API) || links.get(searchParams.get('token')) !== at) return null;
  if (method === 'PUT') return keep(at.replace('upload/sign/', ''), { type, bytes }, row => ask(row).then(() => true));
  return given(at.replace('sign/', ''));
}

/** A teacher's own request for a link to one file. `mayRead` asks the database. Null for anything else. */
export async function linkForTeacher({ method, url }, mayRead) {
  const [, name] = /\/object\/sign\/([^/]+\/.+)$/.exec(new URL(url).pathname) ?? [];
  if (method !== 'POST' || !name) return null;
  const [bucket, ...path] = name.split('/');
  return (await mayRead(bucket, path.join('/'))) ? said(200, { signedURL: linkTo('sign', name) }) : missing();
}

/** The storage as the server reaches it, with its key: a `fetch` for storageRest. */
export async function serverFetch(url, { method, body }) {
  const at = new URL(url).pathname.slice(API.length);
  const answer = () => {
    if (method === 'POST' && at.startsWith('upload/sign/'))
      return said(200, { url: linkTo('upload/sign', at.replace('upload/sign/', '')) });
    if (method === 'POST') {
      const bucket = at.replace('sign/', '');
      const { paths } = JSON.parse(body);
      return said(
        200,
        paths.map(path => ({ path, signedURL: linkTo('sign', `${bucket}/${path}`) })),
      );
    }
    if (method === 'GET') return given(at.replace('authenticated/', ''));
    for (const path of JSON.parse(body).prefixes) files.delete(`${at}/${path}`);
    return said(200, []);
  };
  const { status, type, body: bytes } = answer();
  return new Response(bytes, { status, headers: { 'content-type': type } });
}
