import Foundation
import JavaScriptCore
import os

/// What the engine asks of the rest of the app: the network, and who is signed in.
protocol EngineHost: AnyObject, Sendable {
  /// One request the data layer makes (scripts/teacher-pack/host.mjs, request), as JSON, `file` its body when it is
  /// a file. Status 0: no answer.
  func send(_ json: String, file: Data?) async -> (status: Int, text: String)
  /// The signed-in session as the data layer reads it, { access_token, user: { id, email } }, or nil.
  func sessionJSON() -> String?
  /// A fresh session, or nil.
  func refresh() async -> String?
  func signOut()
}

/// The phone page's own data layer and grade math (scripts/build-teacher-pack.mjs), run in Apple's JavaScript engine,
/// so every read, save, queued save and grade is the web page's own (docs/decisions/
/// 2026-12-19-teacher-app-web-data-layer.md). All of it runs on one queue, as a web page runs on one thread.
final class Engine: @unchecked Sendable {
  enum Failure: Error, Equatable {
    case noPack
    case script(String)
  }

  let queue = DispatchQueue(label: "ca.fullvision.teacher.engine", qos: .userInitiated)
  let store: Store
  let resources: Bundle
  weak var host: EngineHost?
  /// Run before the pack: tests fix the clock here.
  let prelude: String?
  /// What the screens show has changed. With two ids: a new item's local id is now the server's.
  let changed: @Sendable (_ from: String, _ to: String) -> Void
  var context: JSContext!
  var timers: [Int: DispatchWorkItem] = [:]
  var nextTimer = 1
  let log = Logger(subsystem: "ca.fullvision.teacher", category: "engine")

  init(
    store: Store, host: EngineHost?, resources: Bundle = .main, prelude: String? = nil,
    changed: @escaping @Sendable (String, String) -> Void = { _, _ in }
  ) {
    self.changed = changed
    self.store = store
    self.host = host
    self.resources = resources
    self.prelude = prelude
  }

  /// Loads the pack. The data layer then waits to be opened (`FullVisionTeacher.open`).
  func start() async throws {
    guard let url = resources.url(forResource: "teacher-pack", withExtension: "js"),
      let pack = try? String(contentsOf: url, encoding: .utf8)
    else { throw Failure.noPack }
    try await onQueue {
      guard self.context == nil else { return }
      self.context = JSContext()
      self.context.name = "FullVision"
      self.install()
      if let prelude = self.prelude { self.context.evaluateScript(prelude) }
      self.context.evaluateScript(pack, withSourceURL: url)
      if let problem = self.context.exception {
        self.context.exception = nil
        throw Failure.script(problem.toString())
      }
    }
  }

  /// `expression`'s value, awaited if it is a promise, as JSON text (nil for undefined).
  func call(_ expression: String) async throws -> String? {
    let box = try await withCheckedThrowingContinuation { (done: CheckedContinuation<Box<String?>, Error>) in
      queue.async {
        guard self.context != nil else {
          done.resume(throwing: Failure.noPack)
          return
        }
        let wrapped =
          "(async () => { const v = await (\(expression)); return v === undefined ? null : JSON.stringify(v); })()"
        let promise = self.context.evaluateScript(wrapped)
        let ok: @convention(block) (JSValue) -> Void = { value in
          done.resume(returning: Box(value.isNull || value.isUndefined ? nil : value.toString()))
        }
        let bad: @convention(block) (JSValue) -> Void = { error in
          done.resume(throwing: Failure.script(error.toString()))
        }
        promise?.invokeMethod("then", withArguments: [ok, bad])
      }
    }
    return box.value
  }

  /// `expression`'s value decoded as `T`.
  func value<T: Decodable>(_ type: T.Type, _ expression: String) async throws -> T? {
    guard let text = try await call(expression) else { return nil }
    return try JSONDecoder().decode(T.self, from: Data(text.utf8))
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
