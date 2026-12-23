// Live changes on the Mac and iPad: a change made on another device arrives on its own, as on the web page. The web's
// own supabase-js listens (vendor/supabase.min.js, its RealtimeClient): it joins, keeps the line alive, passes on new
// tokens and joins again after a drop. Its WebSocket is the app's. What a change does is shared/data.ts's
// (_subscribeCourseSyncCursor). The iPhone app has none of this and keeps host.mjs's empty channel.
//
// FullVisionHost.live, from the app:
//   open(address, heard)  a line to FullVision's own server. Answers its number. heard(what, words): 'open',
//                         'message' with the words, and 'close' once, last.
//   say(line, words)
//   hangUp(line)
const g = globalThis;
const live = () => g.FullVisionHost.live;

// The one use the listener has for it: a plain list of settings at the end of an address.
g.URLSearchParams =
  g.URLSearchParams ||
  class URLSearchParams {
    constructor(all) {
      this.all = Object.entries(all);
    }
    toString() {
      return this.all.map(pair => pair.map(encodeURIComponent).join('=')).join('&');
    }
  };

const [CONNECTING, OPEN, CLOSING, CLOSED] = [0, 1, 2, 3];

/** The part of a browser's WebSocket the listener uses. */
class Line {
  readyState = CONNECTING;

  constructor(address) {
    // The listener is given the server's https address: window.mjs's URL reads no other kind.
    this.number = live().open(address.replace(/^http/, 'ws'), (what, words) => {
      if (what === 'open') {
        this.readyState = OPEN;
        this.onopen?.();
      } else if (what === 'message') {
        this.onmessage?.({ data: words });
      } else {
        this.readyState = CLOSED;
        this.onclose?.({ code: 1006, reason: '' });
      }
    });
  }

  send(words) {
    if (this.readyState === OPEN) live().say(this.number, words);
  }

  close() {
    if (this.readyState >= CLOSING) return;
    this.readyState = CLOSING;
    live().hangUp(this.number);
  }
}

const { createClient, RealtimeClient } = g.supabase;

g.supabase.createClient = (url, key, options) => {
  const client = createClient(url, key, options);
  const listener = new RealtimeClient(url + '/realtime/v1', {
    params: { apikey: key },
    transport: Line,
    // Asked as a line opens and every 25 seconds after. The server drops a line whose token has run out, and a Mac left
    // open sends nothing else that would renew it.
    accessToken: async () => {
      const { session } = (await client.auth.getSession()).data;
      if (!session || session.expires_at * 1000 - Date.now() > 60_000) return session?.access_token ?? null;
      return (await client.auth.refreshSession()).data.session?.access_token ?? session.access_token;
    },
  });
  client.channel = name => listener.channel(name);
  client.removeChannel = channel => listener.removeChannel(channel);
  return client;
};
