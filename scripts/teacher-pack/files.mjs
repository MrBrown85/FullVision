// Photos and files on the phone. A web page holds a picture's bytes in a Blob and keeps the ones waiting to go in
// IndexedDB; JavaScriptCore has neither, and no need of them: the app keeps every picture itself (ios/TeacherApp/
// Engine/Store+Files.swift), and here a Blob is only that file's name, its size and its type. So a page never passes
// through JavaScript on its way to the disk or the server.
//
// FullVisionHost.files, from the app. A file is in memory until the photo queue keeps it, then on the disk before
// keep() returns.
//   put(base64, type)   take bytes JavaScript made itself → the file's name
//   read(name)          a file's bytes as base64, or null
//   text(name)          a file's words (UTF-8), or null
//   release(name)       let go of a file in memory; one the queue keeps stays
//   waiting()           the photo queue's records, a JSON list
//   keep(json)          [{ meta, photo, thumb }] (names), all or none → '' or what went wrong ('full': no room)
//   save(json)          one record, changed; nothing if it has gone
//   of(id)              { photo: { file, size, type }, thumb } for a record, or null
//   drop(json)          records (a JSON list of ids) and their files, gone
//   clear()             every record and file, gone
//   hash(name)          a file's SHA-256 in hex, or null
//
// FullVisionHost.rows, from the app: what the new data layer keeps (layer/app/), in the app's own database.
//   read(space)         its rows in the order first written, JSON [[key, value], …], or null when they can't be read
//   write(json)         [{ space, key, value }, { space, key }, { space }, { start }], all or none → '' or what went
//                       wrong ('full': no room). `value` is JSON text. The last three take out a row, a space, and
//                       every space whose name starts so.
const g = globalThis;
const files = () => g.FullVisionHost.files;

const toBytes = base64 => Uint8Array.from(g.atob(base64), c => c.charCodeAt(0));
const toBase64 = bytes => {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return g.btoa(bin);
};
const bytesOf = part => {
  if (typeof part === 'string') return new g.TextEncoder().encode(part);
  if (ArrayBuffer.isView(part)) return new Uint8Array(part.buffer, part.byteOffset, part.byteLength);
  if (part instanceof ArrayBuffer) return new Uint8Array(part);
  if (part instanceof PhoneBlob) return part.bytes();
  throw new TypeError('A file can be made of bytes, text or another file');
};

class PhoneBlob {
  constructor(parts = [], options = {}) {
    this.type = options.type || '';
    const [only] = parts;
    if (parts.length === 1 && only instanceof PhoneBlob) {
      // The same file under another type: still the app's file, its bytes not read.
      this.file = only.file;
      this.held = only.held;
      this.size = only.size;
      return;
    }
    const all = parts.map(bytesOf);
    this.size = all.reduce((n, b) => n + b.length, 0);
    this.held = new Uint8Array(this.size);
    all.reduce((at, b) => (this.held.set(b, at), at + b.length), 0);
  }
  bytes() {
    if (this.held) return this.held;
    const text = files().read(this.file);
    if (text == null) throw new Error('The file is gone');
    return toBytes(text);
  }
  async arrayBuffer() {
    return this.bytes().slice().buffer;
  }
  /** This file's name on the phone, kept there first if JavaScript made it. */
  name() {
    return this.file || (this.file = files().put(toBase64(this.held), this.type));
  }
}
g.Blob = PhoneBlob;
g.File = class File extends PhoneBlob {
  constructor(parts, name, options) {
    super(parts, options);
    // Asked for, it is the app's own name for it, as any Blob's is. As a word it is what the teacher called it.
    const own = () => super.name();
    own.toString = () => String(name);
    this.name = own;
  }
};

/** A file the app already keeps, as the data layer takes a picture. */
function file(name, size, type) {
  const blob = new PhoneBlob([], { type });
  blob.held = null;
  blob.file = name;
  blob.size = size;
  return blob;
}
const found = f => (f ? file(f.file, f.size, f.type) : null);

// What the app calls it. A file the teacher picked has a word for its own `name`, as a browser's has.
const nameOf = blob => PhoneBlob.prototype.name.call(blob);

// The address a screen shows a waiting picture by: the app reads the file itself.
g.URL.createObjectURL = blob => 'fullvision-file:' + nameOf(blob);
g.URL.revokeObjectURL = address => files().release(String(address).replace('fullvision-file:', ''));

function notKept(problem) {
  const error = new Error(problem === 'full' ? 'The phone is full' : problem);
  if (problem === 'full') error.name = 'QuotaExceededError';
  return error;
}

/* The photo queue's store (shared/photo-queue.ts, "A store keeps pages"), kept by the app. One copy of the data layer
   runs, on one thread, so reading a record and writing it back is already one step. */
const photoStore = {
  list: async () => JSON.parse(files().waiting()),
  async putAll(items) {
    const problem = files().keep(
      JSON.stringify(
        items.map(({ meta, photo, thumb }) => ({
          meta,
          photo: nameOf(photo),
          thumb: thumb ? nameOf(thumb) : null,
        })),
      ),
    );
    if (problem) throw notKept(problem);
  },
  async update(id, patch) {
    const meta = JSON.parse(files().waiting()).find(m => m.id === id);
    if (meta) files().save(JSON.stringify(g.PhotoQueue.applyPatch(meta, patch)));
  },
  async blobs(id) {
    const text = files().of(id);
    if (!text) return null;
    const kept = JSON.parse(text);
    return { photo: found(kept.photo), thumb: found(kept.thumb) };
  },
  remove: async ids => files().drop(JSON.stringify(ids)),
  clear: async () => files().clear(),
};

/* Read before shared/offline-queue.ts loads, which lets go of some of what it had failed to save as it does. */
const [queue, dead] = ['fv-sync-queue-v1', 'fv-sync-dead-letter-v1'].map(key => g.localStorage?.getItem(key));

/* What the new data layer keeps (layer/app/shelf.ts). In the app's database before write() returns. */
const shelf = {
  read(space) {
    const text = g.FullVisionHost.rows.read(space);
    if (text == null) throw new Error('What this device kept can’t be read');
    return JSON.parse(text);
  },
  write(writes) {
    const problem = g.FullVisionHost.rows.write(JSON.stringify(writes));
    if (problem) throw notKept(problem);
  },
  files: photoStore,
  hashOf: blob => files().hash(nameOf(blob)),
  outboxAtStart: () => ({ refused: JSON.parse(dead || '[]'), waiting: JSON.parse(queue || '{}').entries || [] }),
};

g.FullVisionTeacher = Object.assign(g.FullVisionTeacher || {}, { file, photoStore, shelf });
