import Foundation
import JavaScriptCore
import os

/// What the engine asks of the rest of the app: the network, and who is signed in.
public protocol EngineHost: AnyObject, Sendable {
  /// One request the data layer makes (scripts/teacher-pack/host.mjs, request), as JSON, `file` its body when it is
  /// a file. Status 0: no answer.
  func send(_ json: String, file: Data?) async -> (status: Int, text: String)
  /// The signed-in session as the data layer reads it, { access_token, user: { id, email } }, or nil.
  func sessionJSON() -> String?
  /// A fresh session, or nil.
  func refresh() async -> String?
  func signOut()
  /// Changes to the teacher's own account (Account.swift). Nil once done, or why not.
  func signInAgain(password: String) async -> Auth.Problem?
  func changeAccount(_ json: String) async -> Auth.Problem?
  /// A line to the server for live changes. Nil when there is none to be had.
  func line(to address: URL) -> (any LiveLine)?
  /// What pictures and edge functions are asked over: the same connection as everything else, so nothing a test does goes
  /// past its stand-in server.
  nonisolated var connection: URLSession { get }
}

extension EngineHost {
  public nonisolated var connection: URLSession { .shared }
  public func signInAgain(password: String) async -> Auth.Problem? { Auth.noConnection }
  public func changeAccount(_ json: String) async -> Auth.Problem? { Auth.noConnection }
  public func line(to address: URL) -> (any LiveLine)? { nil }
}

/// The web's own data layer and grade math, packed into one file (the iPhone's by scripts/build-teacher-pack.mjs, the
/// Mac and iPad's by scripts/build-door-pack.mjs), run in Apple's JavaScript engine,
/// so every read, save, queued save and grade is the web page's own (docs/decisions/
/// 2026-12-19-teacher-app-web-data-layer.md). All of it runs on one queue, as a web page runs on one thread.
public final class Engine: @unchecked Sendable {
  public enum Failure: Error, Equatable {
    case noPack
    /// `stop()` ended it.
    case stopped
    case script(String)

    /// The phone has no room for what the data layer had to keep (scripts/teacher-pack/files.mjs, notKept).
    public var isFull: Bool {
      if case .script(let words) = self { words.hasPrefix("QuotaExceededError") } else { false }
    }
  }

  let queue = DispatchQueue(label: "ca.fullvision.teacher.engine", qos: .userInitiated)
  let store: Store
  let resources: Bundle
  /// The packed file's name in `resources`, without .js.
  let pack: String
  weak var host: EngineHost?
  /// Run before the pack: tests fix the clock here.
  let prelude: String?
  /// What the screens show has changed. With two ids: a new item's local id is now the server's.
  let changed: @Sendable (_ from: String, _ to: String) -> Void
  /// Only where the saves are has changed, which the sync dot shows and no page does. Nil: `changed` hears of that too.
  let savesMoved: (@Sendable () -> Void)?
  /// An error inside the data layer, in its own words, for the app's crash reports to scrub and send.
  let failed: @Sendable (_ words: String) -> Void
  /// How a call that saves something of the teacher's went (Saves.swift). One that failed never reached the queue of
  /// changes to send.
  let saved: @Sendable (_ call: String, _ isKept: Bool) -> Void
  var context: JSContext!
  var timers: [Int: DispatchWorkItem] = [:]
  var nextTimer = 1
  /// The lines open for live changes, by number.
  var lines: [Int: any LiveLine] = [:]
  var nextLine = 0
  /// What the call being asked threw, before it had an answer.
  var thrown: JSValue?
  private(set) var isStopped = false
  /// The calls not yet answered.
  private var waiting: [UUID: CheckedContinuation<Box<String?>, Error>] = [:]
  let log = Logger(subsystem: "ca.fullvision.teacher", category: "engine")

  public init(
    store: Store, host: EngineHost?, resources: Bundle = .main, pack: String = "teacher-pack", prelude: String? = nil,
    changed: @escaping @Sendable (String, String) -> Void = { _, _ in },
    savesMoved: (@Sendable () -> Void)? = nil,
    failed: @escaping @Sendable (String) -> Void = { _ in },
    saved: @escaping @Sendable (String, Bool) -> Void = { _, _ in }
  ) {
    self.changed = changed
    self.savesMoved = savesMoved
    self.failed = failed
    self.saved = saved
    self.pack = pack
    self.store = store
    self.host = host
    self.resources = resources
    self.prelude = prelude
  }

  /// Loads the pack. The data layer then waits to be opened (`FullVisionTeacher.open`).
  public func start() async throws {
    guard let url = resources.url(forResource: pack, withExtension: "js"),
      let script = try? String(contentsOf: url, encoding: .utf8)
    else { throw Failure.noPack }
    try await onQueue {
      guard !self.isStopped else { throw Failure.stopped }
      guard self.context == nil else { return }
      self.context = JSContext()
      self.context.name = "FullVision"
      self.install()
      if let prelude = self.prelude { self.context.evaluateScript(prelude) }
      self.thrown = nil
      self.context.evaluateScript(script, withSourceURL: url)
      if let problem = self.thrown {
        self.thrown = nil
        // Only part of it ran, so the next start is a fresh one.
        self.timers.values.forEach { $0.cancel() }
        self.timers = [:]
        self.context = nil
        throw Failure.script(problem.toString())
      }
    }
  }

  /// `expression`'s value, awaited if it is a promise, as JSON text (nil for undefined).
  public func call(_ expression: String) async throws -> String? {
    let box = try await withCheckedThrowingContinuation { (done: CheckedContinuation<Box<String?>, Error>) in
      queue.async {
        guard !self.isStopped, self.context != nil else {
          done.resume(throwing: self.isStopped ? Failure.stopped : Failure.noPack)
          return
        }
        let id = UUID()
        self.waiting[id] = done
        let wrapped =
          "(async () => { const v = await (\(expression)); return v === undefined ? null : JSON.stringify(v); })()"
        self.thrown = nil
        let promise = self.context.evaluateScript(wrapped)
        if let problem = self.thrown {
          self.thrown = nil
          self.waiting.removeValue(forKey: id)?.resume(throwing: Failure.script(problem.toString()))
          return
        }
        let ok: @convention(block) (JSValue) -> Void = { [unowned self] value in
          waiting.removeValue(forKey: id)?
            .resume(returning: Box(value.isNull || value.isUndefined ? nil : value.toString()))
        }
        let bad: @convention(block) (JSValue) -> Void = { [unowned self] error in
          waiting.removeValue(forKey: id)?.resume(throwing: Failure.script(error.toString()))
        }
        promise?.invokeMethod("then", withArguments: [ok, bad])
      }
    }
    return box.value
  }

  /// `expression`'s value decoded as `T`.
  public func value<T: Decodable>(_ type: T.Type, _ expression: String) async throws -> T? {
    guard let text = try await call(expression) else { return nil }
    return try JSONDecoder().decode(T.self, from: Data(text.utf8))
  }

  /// Ends it for good, as closing a web page does: nothing more runs, and no answer on its way writes to the store.
  /// A call not yet answered fails.
  public func stop() async {
    try? await onQueue {
      self.isStopped = true
      self.timers.values.forEach { $0.cancel() }
      self.timers = [:]
      self.waiting.values.forEach { $0.resume(throwing: Failure.stopped) }
      self.waiting = [:]
      self.lines.values.forEach { $0.hangUp() }
      self.lines = [:]
    }
  }

  /// Hands JavaScript an answer from outside, unless the engine has stopped.
  func answer(_ reply: Box<JSValue>, _ values: [Any]) {
    let values = Box(values)
    queue.async { if !self.isStopped { reply.value.call(withArguments: values.value) } }
  }

  func onQueue<T: Sendable>(_ work: @escaping @Sendable () throws -> T) async throws -> T {
    try await withCheckedThrowingContinuation { done in
      queue.async { done.resume(with: Result { try work() }) }
    }
  }
}

/// A value carried across the engine's queue. JavaScriptCore's values are used only on that queue.
struct Box<T>: @unchecked Sendable {
  let value: T
  init(_ value: T) { self.value = value }
}
