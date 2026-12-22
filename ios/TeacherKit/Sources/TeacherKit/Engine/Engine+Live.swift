import Foundation
import JavaScriptCore

/// A line held open to the server, which speaks down it when something changes.
public protocol LiveLine: Sendable {
  /// Whether the server picked up.
  func open() async -> Bool
  /// What it says next. Nil once the line is down.
  func hear() async -> String?
  func say(_ words: String)
  func hangUp()
}

/// The real one: a WebSocket.
struct ServerLine: LiveLine {
  private let task: URLSessionWebSocketTask

  /// Nil for any address but FullVision's own server.
  init?(_ address: URL, over session: URLSession, server: URL = Server.url) {
    let isSafe = address.scheme == (server.scheme == "https" ? "wss" : "ws")
    guard isSafe, address.host() == server.host(), address.port == server.port else { return nil }
    task = session.webSocketTask(with: address)
  }

  func open() async -> Bool {
    task.resume()
    let isAnswered = Locked(false)
    return await withCheckedContinuation { done in
      task.sendPing { problem in
        // Foundation can answer one ping twice as a line drops.
        if !isAnswered.swap(true) { done.resume(returning: problem == nil) }
      }
    }
  }

  func hear() async -> String? {
    while let message = try? await task.receive() {
      if case .string(let words) = message { return words }
    }
    return nil
  }

  func say(_ words: String) { task.send(.string(words)) { _ in } }  // One that fails takes the line down.
  func hangUp() { task.cancel(with: .goingAway, reason: nil) }
}

/// FullVisionHost.live (scripts/teacher-pack/live.mjs).
extension Engine {
  func installLive() {
    let open: @convention(block) (String, JSValue) -> Int = { [unowned self] address, heard in
      nextLine += 1
      let (number, heard) = (nextLine, Box(heard))
      guard let line = URL(string: address).flatMap({ host?.line(to: $0) }) else {
        answer(heard, ["close", ""])
        return number
      }
      lines[number] = line
      Task { [weak self] in
        if await line.open() {
          self?.answer(heard, ["open", ""])
          while let words = await line.hear() { self?.answer(heard, ["message", words]) }
        }
        self?.answer(heard, ["close", ""])
        self?.queue.async { self?.lines[number] = nil }
      }
      return number
    }
    let say: @convention(block) (Int, String) -> Void = { [unowned self] in lines[$0]?.say($1) }
    let hangUp: @convention(block) (Int) -> Void = { [unowned self] in lines[$0]?.hangUp() }
    context.setObject(open, forKeyedSubscript: "__liveOpen" as NSString)
    context.setObject(say, forKeyedSubscript: "__liveSay" as NSString)
    context.setObject(hangUp, forKeyedSubscript: "__liveHangUp" as NSString)
    context.evaluateScript("FullVisionHost.live = { open: __liveOpen, say: __liveSay, hangUp: __liveHangUp };")
  }
}
