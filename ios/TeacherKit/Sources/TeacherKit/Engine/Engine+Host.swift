import Foundation
import JavaScriptCore
import Security

/// What the app gives the pack (scripts/teacher-pack/window.mjs and host.mjs): console, localStorage, the timers,
/// crypto, the server's address and key, and FullVisionHost.
extension Engine {
  func install() {
    // Kept for the call it happened in, if one is being asked (`thrown`), and not on the context: there, one from a timer
    // stayed until the next thing asked, and failed that instead.
    context.exceptionHandler = { [weak self, log, failed] _, problem in
      self?.thrown = problem
      log.error("JavaScript: \(problem?.toString() ?? "", privacy: .private)")
      failed(problem?.toString() ?? "")
    }
    installConsole()
    installReports()
    installStorage()
    installTimers()
    installCrypto()
    installNames()
    installHost()
    installLive()
    let env: [String: String] = ["SUPABASE_URL": Server.url.absoluteString, "SUPABASE_KEY": Server.key]
    context.setObject(env, forKeyedSubscript: "__ENV" as NSString)
  }

  private func define(_ name: String, _ block: Any) {
    context.setObject(block, forKeyedSubscript: name as NSString)
  }

  private func installConsole() {
    // What the data layer says goes to the phone's own log, kept private: it can hold a student's name.
    let say: @convention(block) () -> Void = { [log] in
      let words = (JSContext.currentArguments() as? [JSValue] ?? []).map { $0.toString() ?? "" }.joined(separator: " ")
      log.debug("\(words, privacy: .private)")
    }
    define("__say", say)
    context.evaluateScript(
      "globalThis.console = { log: __say, info: __say, warn: __say, error: __say, debug: __say };")
  }

  /// The reports the data layer makes itself, as a write it had to give up (window.Sentry on the web).
  private func installReports() {
    let report: @convention(block) (JSValue) -> Void = { [failed] what in failed(what.toString() ?? "") }
    define("__report", report)
    context.evaluateScript("globalThis.Sentry = { captureMessage: __report, captureException: __report };")
  }

  private func installStorage() {
    let store = self.store
    let get: @convention(block) (String) -> Any = { store.get($0) ?? NSNull() }
    let set: @convention(block) (String, String) -> Bool = { store.set($0, $1) }
    let remove: @convention(block) (String) -> Void = { store.remove($0) }
    let clear: @convention(block) () -> Void = { store.clear() }
    let key: @convention(block) (Int) -> Any = { store.key(at: $0) ?? NSNull() }
    let count: @convention(block) () -> Int = { store.count }
    for (name, block) in [("__lsGet", get), ("__lsSet", set), ("__lsRemove", remove)] as [(String, Any)] {
      define(name, block)
    }
    define("__lsClear", clear)
    define("__lsKey", key)
    define("__lsCount", count)
    context.evaluateScript(
      """
      // What has been read or written, kept here: asking Swift takes microseconds, and drawing a class asks for
      // the same few keys tens of thousands of times. Swift says when one has changed (__lsForget).
      const __lsHeld = new Map();
      globalThis.__lsForget = k => k === null ? __lsHeld.clear() : __lsHeld.delete(k);
      globalThis.localStorage = {
        getItem: k => {
          const key = String(k);
          if (!__lsHeld.has(key)) __lsHeld.set(key, __lsGet(key));
          return __lsHeld.get(key);
        },
        setItem: (k, v) => {
          const [key, value] = [String(k), String(v)];
          if (!__lsSet(key, value)) {
            throw Object.assign(new Error('The disk is full.'), { name: 'QuotaExceededError' });
          }
          __lsHeld.set(key, value);
        },
        removeItem: k => {
          __lsRemove(String(k));
          __lsHeld.delete(String(k));
        },
        clear: () => {
          __lsClear();
          __lsHeld.clear();
        },
        key: i => __lsKey(i | 0),
        get length() { return __lsCount(); },
      };
      """)
    store.onChange { [weak self] key in self?.queue.async { self?.forget(key) } }
  }

  private func forget(_ key: String?) {
    guard !isStopped, context != nil else { return }
    context.objectForKeyedSubscript("__lsForget").call(withArguments: [key ?? NSNull()])
  }

  /// A site's name in code, as browsers write one with letters outside a to z (window.mjs, URL). Null when it has none.
  private func installNames() {
    let write: @convention(block) (String) -> Any = { name in
      URL(string: "https://\(name)/").map { String($0.absoluteString.dropFirst("https://".count).dropLast()) }
        ?? NSNull()
    }
    define("__siteName", write)
  }

  private func installTimers() {
    let start: @convention(block) (JSValue, Double, Bool) -> Int = { [unowned self] fn, ms, repeats in
      let id = nextTimer
      nextTimer += 1
      schedule(id, Box(fn), max(0, ms), repeats)
      return id
    }
    let stop: @convention(block) (Int) -> Void = { [unowned self] id in
      timers.removeValue(forKey: id)?.cancel()
    }
    define("__timer", start)
    define("__stopTimer", stop)
    context.evaluateScript(
      """
      globalThis.setTimeout = (fn, ms, ...a) => __timer(() => fn(...a), Number(ms) || 0, false);
      globalThis.setInterval = (fn, ms, ...a) => __timer(() => fn(...a), Number(ms) || 0, true);
      globalThis.clearTimeout = id => id && __stopTimer(id);
      globalThis.clearInterval = id => id && __stopTimer(id);
      """)
  }

  private func schedule(_ id: Int, _ fn: Box<JSValue>, _ ms: Double, _ repeats: Bool) {
    let item = DispatchWorkItem { [weak self] in
      guard let self, timers[id] != nil else { return }
      if repeats { schedule(id, fn, ms, true) } else { timers[id] = nil }
      fn.value.call(withArguments: [])
    }
    timers[id] = item
    queue.asyncAfter(deadline: .now() + .milliseconds(Int(ms)), execute: item)
  }

  private func installCrypto() {
    let random: @convention(block) (Int) -> [UInt8] = { count in
      var bytes = [UInt8](repeating: 0, count: max(0, count))
      _ = SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes)
      return bytes
    }
    let uuid: @convention(block) () -> String = { UUID().uuidString.lowercased() }
    define("__random", random)
    define("__uuid", uuid)
    context.evaluateScript(
      """
      globalThis.crypto = {
        getRandomValues(a) {
          const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
          const b = __random(u.length);
          for (let i = 0; i < u.length; i++) u[i] = b[i];
          return a;
        },
        randomUUID: () => __uuid(),
      };
      """)
  }
}
