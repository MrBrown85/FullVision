// Where the browser tests find the new web app (app/): the port after today's app's, served by playwright.config.js.
export const NEW_APP_PORT = Number(process.env.PORT || 8347) + 1000;
export const NEW_APP = `http://localhost:${NEW_APP_PORT}`;
