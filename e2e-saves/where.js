// Where the save tests save: a throwaway PostgreSQL on this computer, rebuilt from the repo (local-database.js), and never
// the live database.

const LIVE = 'novsfeqjhbleyyaztmlh';

/** Whether the app is built on the new layer (scripts/new-door.mjs), and saves to the new database (new/). */
export const IS_NEW = process.env.FV_LAYER === 'new';

/** The made-up teacher (seed.sql). */
export const TEACHER = 'teacher.saves@example.com';

/** What the app is built with. It takes only an https address: nothing goes out to this one, since the tests answer it
    (local-api.js). */
export const SERVER = notLive({
  url: 'https://local-saves.test',
  key: 'the-local-publishable-key',
  password: 'made-up-for-this-computer',
});

/** Where the web app is served from. Each layer has its own, so a run of each can go at once. */
export const PORT = Number(process.env.PORT) || (IS_NEW ? 9457 : 9447);
/** Where the student page is served from: one door past the web app's. */
export const STUDENT_PORT = PORT + 1;
export const STUDENT_PAGE = `http://localhost:${STUDENT_PORT}`;

/** The same server, or an error that stops the run when it is the live project's. @template {{ url: string }} Server
    @param {Server} server @returns {Server} */
export function notLive(server) {
  if (server.url.includes(LIVE) || !new URL(server.url).hostname.endsWith('.test'))
    throw new Error('The save tests save only to this computer, never to the live database (gradebook-prod).');
  return server;
}
