// Before the run: the database and its class. What it answers with takes it away again, after.
import { makeDatabase } from './local-database.js';
import { seed } from './new/seed.js';

export default async () => {
  const stop = makeDatabase();
  try {
    await seed();
  } catch (error) {
    stop();
    throw error;
  }
  return stop;
};
