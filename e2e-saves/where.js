// Where the save tests save: a throwaway PostgreSQL on this computer, rebuilt from the repo (local-database.js), and never
// the live database.

const LIVE = 'novsfeqjhbleyyaztmlh';

/** The made-up teacher. */
export const TEACHER = 'teacher.saves@example.com';

/** What the app is built with. It takes only an https address: nothing goes out to this one, since the tests answer it
    (local-api.js). */
export const SERVER = notLive({
  url: 'https://local-saves.test',
  key: 'the-local-publishable-key',
  password: 'made-up-for-this-computer',
});

/** Where the web app is served from. */
export const PORT = Number(process.env.PORT) || 9457;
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
