import Foundation
import os

private let log = Logger(subsystem: "ca.fullvision.teacher", category: "grade")

extension Teacher {
  /// One of the grader's functions (Pack/grade.mjs), on the class on screen: its answer, or nil when it has none.
  /// Strings go through `current`, so an id the server has replaced since is never sent.
  func grade<Answer: Decodable & Sendable>(_ name: String, _ arguments: Any?...) async -> Answer? {
    await ask(name, arguments)
  }

  /// A change, after which the screens read again. Its answer is what to say when it was refused, or what was done;
  /// nil when it failed, so the screen keeps what the teacher entered. The sync dot shows a failed change (grade.mjs).
  @discardableResult
  func mark(_ name: String, _ arguments: Any?...) async -> String? {
    defer { changed() }
    do {
      let said: String? = try await call(name, arguments)
      return said ?? ""
    } catch {
      return nil
    }
  }

  private func ask<Answer: Decodable & Sendable>(_ name: String, _ arguments: [Any?]) async -> Answer? {
    try? await call(name, arguments)
  }

  private func call<Answer: Decodable & Sendable>(_ name: String, _ arguments: [Any?]) async throws -> Answer? {
    guard let classID else { throw GradeError.noClass }
    let all = [classID] + arguments.map { ($0 as? String).map(current) ?? $0 ?? NSNull() }
    guard let list = String(bytes: try JSONSerialization.data(withJSONObject: all), encoding: .utf8) else {
      throw GradeError.unreadable
    }
    do {
      guard let text = try await engine.call("FVGrade.\(name)(...\(list))"), text != "null" else { return nil }
      return try JSONDecoder().decode(Answer.self, from: Data(text.utf8))
    } catch {
      log.error("\(name, privacy: .public): \(String(describing: error), privacy: .public)")
      throw error
    }
  }
}

private enum GradeError: Error { case noClass, unreadable }

extension Grading {
  /// Says what a change answered; a failed one (nil) shows only on the sync dot.
  func say(_ words: String?) {
    if let words { say(words) }
  }
}
