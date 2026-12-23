// The app's files hang their names on `window`. The server has none, so it is the global object there.
globalThis.window = globalThis;
