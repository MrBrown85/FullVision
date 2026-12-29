// The new database's files are all in one bucket, "work", each as <class>/<file> (and <class>/<file>-small). The routes
// name files in the layout today's buckets have, and check it. So this stands between them: the database says what each
// name is stored as (student_submit.stored_as; database/functions/student-names.sql), and a name it doesn't know reaches
// no file. The pieces of a recording saved as it is made (student-take.sql) keep the bucket and the names they have today.
import { TAKE_BUCKET, WORK_BUCKET } from './storage-rest.ts';
import type { Store } from './storage-rest.ts';

type StoredAs = (names: readonly string[]) => Promise<Readonly<Record<string, string | null>>>;

export function workStore(store: Store, storedAs: StoredAs): Store {
  async function named(paths: readonly string[]): Promise<string[]> {
    const names = await storedAs(paths);
    return paths.map(path => {
      const name = names[path];
      if (!name) throw new TypeError('file');
      return name;
    });
  }
  const one = async (path: string): Promise<string> => (await named([path]))[0];
  return {
    signUpload: async (path, bucket) =>
      bucket === TAKE_BUCKET ? store.signUpload(path, bucket) : store.signUpload(await one(path), WORK_BUCKET),
    async signDownloads(paths, seconds, bucket) {
      if (!paths.length) return {};
      if (bucket === TAKE_BUCKET) return store.signDownloads(paths, seconds, bucket);
      const names = await named(paths);
      const links = await store.signDownloads([...new Set(names)], seconds, WORK_BUCKET);
      return Object.fromEntries(paths.map((path, at) => [path, links[names[at]]]));
    },
    read: async (path, most, _bucket, head) => store.read(await one(path), most, WORK_BUCKET, head),
    overwrite: async (path, bytes) => store.overwrite(await one(path), bytes, WORK_BUCKET),
    // What is to go is named as it is stored: by then no row says what its other name was.
    remove: store.remove,
  };
}
