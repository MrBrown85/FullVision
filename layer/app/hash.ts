// The app has the bytes, so it works this out itself (../hash.ts is a browser's).
import { shelf } from './shelf.ts';

export async function hashOf(data: Blob): Promise<string> {
  const hash = shelf().hashOf(data);
  if (hash === null) throw new Error('The file is gone.');
  return hash;
}
