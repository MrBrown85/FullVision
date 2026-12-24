// Before the run: the local database, unless the environment names a Supabase branch.
import { makeDatabase } from './local-database.js';
import { whereToSave } from './where.js';

export default () => (whereToSave(process.env).isLocal ? makeDatabase() : undefined);
