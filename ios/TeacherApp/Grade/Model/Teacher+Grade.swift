import Foundation
import os

private let log = Logger(subsystem: "ca.fullvision.teacher", category: "grade")

extension Teacher {
  /// One of the grader's functions (Pack/grade.mjs), on the class on screen: its answer, or nil when it has none or
  /// it failed. Every string, in arrays and dictionaries too, goes through `current`, so an id the server has replaced
  /// since is never sent.
  func grade<Answer: Decodable & Sendable>(_ name: String, _ arguments: Any?...) async -> Answer? {
    try? await call(name, arguments)
  }

  /// The same, but a failed read throws, so the screen keeps what it shows instead of taking it for nothing there.
  func read<Answer: Decodable & Sendable>(_ name: String, _ arguments: Any?...) async throws -> Answer? {
    try await call(name, arguments)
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

  private func call<Answer: Decodable & Sendable>(_ name: String, _ arguments: [Any?]) async throws -> Answer? {
    guard let classID else { throw GradeError.noClass }
    let all = [classID] + arguments.map(fresh)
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

extension Teacher {
  fileprivate func fresh(_ value: Any?) -> Any {
    switch value {
    case let text as String: current(text)
    case let list as [Any]: list.map(fresh)
    case let map as [String: Any]: map.mapValues(fresh)
    case let value?: value
    case nil: NSNull()
    }
  }
}

private enum GradeError: Error { case noClass, unreadable }

extension Teacher {
  /// After a level, + or −, points or completion mark is set: a shake offers to put it back (Pack/undo.mjs). Only a
  /// change the pack kept for Undo (it changed a score and was not refused) is offered, so the two lists agree.
  func canUndo(_ answer: String?, _ undo: UndoManager?, _ what: String) async {
    let kept: Bool? = await grade("undoKept")
    guard answer == "", kept == true, let undo else { return }
    undo.registerUndo(withTarget: self) { teacher in Task { await teacher.mark("undoMark") } }
    undo.setActionName(what)
  }

  /// The grader closed or the class changed: nothing left to shake back, here or in the pack.
  func clearUndo(_ undo: UndoManager?) async {
    undo?.removeAllActions()
    let _: String? = await grade("undoClear")
  }
}

extension Grading {
  /// Says what a change answered; a failed one (nil) shows only on the sync dot.
  func say(_ words: String?) {
    if let words { say(words) }
  }
}
