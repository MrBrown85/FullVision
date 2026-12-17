// @ts-check
/* The transcript worker (shared/transcribe.js starts it; docs/plans/audio-submissions-plan.md, A10).

   Runs Whisper on this device with Transformers.js and ONNX Runtime Web,
   all served by fullvision.ca (vendor/transformers/README.md). The audio
   arrives as 16 kHz samples from the page and the words go back to it;
   nothing here sends either anywhere. Every fetch is held to this site's own
   address (guardFetch), so a library default can never reach another host.

   The model is kept in Cache Storage under the version's name. A file enters
   the cache only when it is whole and its SHA-256 is the one the build
   pinned, so a download cut off half way starts that file again next time
   and keeps the ones already done.

   Messages in:  { type: 'prepare', cacheName, files, wasm }
                 { type: 'segment', id, audio: Float32Array, lang }
   Messages out: { type: 'model', loaded, total } while downloading
                 { type: 'ready' }
                 { type: 'chunks', id, chunks: [{ s, e, text }] }   s, e in seconds
                 { type: 'error', id?, code, message } */
(function () {
  /** @type {any} */
  var scope = self;
  /** @type {string} */
  var LIB = '/vendor/transformers/transformers.min.js';
  /** @type {string} */
  var GLUE = '/vendor/transformers/ort-wasm-simd-threaded.js';
  /** @type {any} */
  var asr = null;

  /** @param {any} msg @param {Transferable[]} [move] */
  function post(msg, move) {
    scope.postMessage(msg, move || []);
  }

  /** A fetch that only reaches this site. @param {any} input @param {any} [init] */
  function guardFetch(input, init) {
    var url = new URL(typeof input === 'string' ? input : input.url, scope.location.href);
    if (url.origin !== scope.location.origin) return Promise.reject(new Error('blocked: ' + url.origin));
    return fetch(url.href, init);
  }

  /** @param {ArrayBuffer} buf */
  async function sha256(buf) {
    var hash = new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
    return Array.prototype.map
      .call(hash, function (/** @type {number} */ b) {
        return (b < 16 ? '0' : '') + b.toString(16);
      })
      .join('');
  }

  /** Reads a response's body, reporting bytes as they come. @param {Response} res @param {(n:number)=>void} onBytes */
  async function readAll(res, onBytes) {
    if (!res.body) return res.arrayBuffer();
    var reader = res.body.getReader();
    var parts = [];
    for (;;) {
      var step = await reader.read();
      if (step.done) break;
      parts.push(step.value);
      onBytes(step.value.byteLength);
    }
    return new Blob(parts).arrayBuffer();
  }

  /** Downloads one file into the cache, whole and checked, or not at all. @param {Cache} cache @param {import('../types/strict/L0-04').ModelFile} file @param {(n: number) => void} onBytes */
  async function fetchOne(cache, file, onBytes) {
    var res = await guardFetch(file.url, { cache: 'no-store' });
    if (!res.ok) throw Object.assign(new Error(file.url + ': HTTP ' + res.status), { code: 'download' });
    var got = 0;
    var buf = await readAll(res, function (n) {
      got += n;
      onBytes(n);
    });
    var bad = buf.byteLength !== file.bytes || (file.sha256 && (await sha256(buf)) !== file.sha256);
    if (bad) {
      onBytes(-got);
      throw Object.assign(new Error(file.url + ': not the pinned file'), { code: 'download' });
    }
    var type = /\.wasm$/.test(file.url) ? 'application/wasm' : 'application/octet-stream';
    await cache.put(file.url, new Response(buf, { headers: { 'Content-Type': type } }));
  }

  /** Every file in the cache, downloading what is missing; reports { loaded, total } as it goes. @param {Cache} cache @param {import('../types/strict/L0-04').ModelFile[]} files */
  async function download(cache, files) {
    var total = files.reduce(function (s, f) {
      return s + f.bytes;
    }, 0);
    var loaded = 0;
    var missing = [];
    for (var f of files) {
      if (await cache.match(f.url)) loaded += f.bytes;
      else missing.push(f);
    }
    var last = 0;
    var report = function (/** @type {boolean} */ force) {
      var now = Date.now();
      if (!force && now - last < 200) return;
      last = now;
      post({ type: 'model', loaded: loaded, total: total });
    };
    report(true);
    for (var file of missing) {
      await fetchOne(cache, file, function (n) {
        loaded += n;
        report(false);
      });
    }
    report(true);
  }

  /** Old versions' caches go once a new one is whole. @param {string} keep */
  async function dropOld(keep) {
    var names = await caches.keys();
    await Promise.all(
      names
        .filter(function (n) {
          return n.indexOf('fv-transcribe-') === 0 && n !== keep;
        })
        .map(function (n) {
          return caches.delete(n);
        }),
    );
  }

  /** Points the library at this site and this cache only. @param {import('../types/strict/L0-04').SpeechLib} lib @param {Cache} cache @param {string} wasmUrl */
  async function configure(lib, cache, wasmUrl) {
    var env = lib.env;
    env.allowRemoteModels = false;
    env.allowLocalModels = true;
    env.localModelPath = '/models/transcribe/';
    env.useBrowserCache = false;
    env.useWasmCache = false;
    env.useCustomCache = true;
    env.customCache = {
      match: function (/** @type {any} */ key) {
        return cache.match(new URL(String(key), scope.location.href).href);
      },
      put: function () {
        return Promise.resolve();
      },
    };
    env.fetch = guardFetch;
    var wasm = env.backends.onnx.wasm;
    wasm.wasmBinary = await /** @type {Response} */ (await cache.match(wasmUrl)).arrayBuffer();
    wasm.wasmPaths = { mjs: new URL(GLUE, scope.location.href).href };
    wasm.numThreads = 1;
    wasm.proxy = false;
  }

  /** @param {any} msg */
  async function prepare(msg) {
    var cache = await caches.open(msg.cacheName);
    var abs = function (/** @type {any} */ f) {
      return { url: new URL(f.url, scope.location.href).href, bytes: f.bytes, sha256: f.sha256 };
    };
    var files = msg.files.map(abs);
    var wasm = abs(msg.wasm);
    await download(cache, files.concat([wasm]));
    await dropOld(msg.cacheName).catch(function () {});
    var lib = await import(LIB);
    await configure(lib, cache, wasm.url);
    asr = await lib.pipeline('automatic-speech-recognition', msg.version, { dtype: 'q8', device: 'wasm' });
    post({ type: 'ready' });
  }

  /** @param {any} msg */
  async function segment(msg) {
    var opts = { task: 'transcribe', return_timestamps: true, chunk_length_s: 30, stride_length_s: 5 };
    if (msg.lang) Object.assign(opts, { language: msg.lang });
    var out = await asr(msg.audio, opts);
    var chunks = (out.chunks || [{ timestamp: [0, null], text: out.text }]).map(function (/** @type {any} */ c) {
      return { s: c.timestamp[0] || 0, e: c.timestamp[1], text: String(c.text || '') };
    });
    post({ type: 'chunks', id: msg.id, chunks: chunks });
  }

  /** A plain code for what went wrong. @param {any} err */
  function codeOf(err) {
    if (err && err.code) return err.code;
    var text = String((err && (err.message || err)) || '');
    if (/memory|allocation|RangeError|Aborted|OOM/i.test(text)) return 'device';
    if (/QuotaExceeded|quota/i.test(text)) return 'space';
    if (/fetch|network|Failed to load/i.test(text)) return 'download';
    return 'failed';
  }

  scope.onmessage = function (/** @type {MessageEvent} */ e) {
    var msg = e.data || {};
    var work = msg.type === 'prepare' ? prepare(msg) : msg.type === 'segment' ? segment(msg) : Promise.resolve();
    work.catch(function (err) {
      post({ type: 'error', id: msg.id, code: codeOf(err), message: String((err && err.message) || err) });
    });
  };
})();
