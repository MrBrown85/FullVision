// A tool that reads tags with a regex that knows only defer, as two of slice 1's did.
export const tags = html => [...html.matchAll(/<script (?:defer )?src="([^"]+)"/g)].map(m => m[1]);
