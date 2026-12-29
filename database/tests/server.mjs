// The server the tests ask: the new database, or with FV_SERVER=demo the stand-in Demo Mode has for it. The same tests
// hold both to the same rules. Who can see what is the database's alone: access.test.mjs.
const { server: chosen } =
  process.env.FV_SERVER === 'demo' ? await import('./server-demo.mjs') : await import('./server-database.mjs');

export const server = chosen;
