// Before the run: the database, and on the new layer its class. What it answers with takes it away again, after.
import { makeDatabase } from './local-database.js';
import { seed } from './new/seed.js';
import { IS_NEW } from './where.js';

export default async () => {
  const stop = makeDatabase();
  if (!IS_NEW) return stop;
  try {
    await seed();
  } catch (error) {
    stop();
    throw error;
  }
  return stop;
};
