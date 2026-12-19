import Foundation
import os

private let log = Logger(subsystem: "ca.fullvision.teacher", category: "grade")

extension Teacher {
  /// One of the grader's functions (Pack/grade.mjs), on the class on screen: its answer, or nil when it has none.
  /// Strings go through `current`, so an id the server has replaced since is never sent.
  func grade<Answer: Decodable & Sendable>(_ name: String, _ arguments: Any?...) async -> Answer? {
    await ask(name, arguments)
  }

  /// A change, after which the screens read again. Its answer is what to say when it was refused, or what was done.
  @discardableResult
  func mark(_ name: String, _ arguments: Any?...) async -> String {
    let said: String? = await ask(name, arguments)
    changed()
    return said ?? ""
  }

  private func ask<Answer: Decodable & Sendable>(_ name: String, _ arguments: [Any?]) async -> Answer? {
    guard let classID else { return nil }
    let all = [classID] + arguments.map { ($0 as? String).map(current) ?? $0 ?? NSNull() }
    guard let data = try? JSONSerialization.data(withJSONObject: all), let list = String(bytes: data, encoding: .utf8)
    else { return nil }
    do {
      guard let text = try await engine.call("FVGrade.\(name)(...\(list))"), text != "null" else { return nil }
      return try JSONDecoder().decode(Answer.self, from: Data(text.utf8))
    } catch {
      log.error("\(name, privacy: .public): \(String(describing: error), privacy: .public)")
      return nil
    }
  }
}
