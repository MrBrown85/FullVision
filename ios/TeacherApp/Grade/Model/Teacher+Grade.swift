import Foundation
import TeacherKit
import os

private let log = Logger(subsystem: "ca.fullvision.teacher", category: "grade")

extension Teacher {
  /// One of the functions for the work on a card (Pack/grade.mjs), on the class on screen: its answer, or nil when it has none or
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

extension Grading {
  /// After a level, + or −, points or completion mark is set: a shake offers to put it back, newest first. A cell changed
  /// since is left as it is (data-api/undo.ts). Nothing is offered for a press that changed nothing.
  func offerUndo(_ change: Door.ChangeId?, _ undo: UndoManager?, _ what: String) {
    guard let change, let undo else { return }
    undo.registerUndo(withTarget: teacher) { teacher in Task { _ = try? await teacher.door.undoChange(change) } }
    undo.setActionName(what)
  }
}

extension Grading {
  /// One mark, saved: nil when it could not be, which shows on the sync dot. A refusal is said over the bar. The last
  /// thing it is given is whether the piece is being graded by competency.
  func save(
    _ page: GradePage, _ student: Door.StudentId? = nil,
    _ change: (Rules, Rules.Cell, Bool) async throws -> Rules.PhoneSaved
  ) async -> Rules.PhoneSaved? {
    guard let cell = cell(page, student) else { return nil }
    let saved = try? await change(rules, cell, byCompetency.contains(page.assessment))
    if let saved { say(saved, from: page) }
    return saved
  }

  /// The rubric's own comments for a criterion, or with none for the whole piece, with the student's name in them.
  func bank(_ page: GradePage, _ row: Rules.PhoneRow? = nil) async -> [BankComment]? {
    guard let cell = cell(page, row?.studentId) else { return nil }
    guard let bank = try? await rules.bankAt(cell, rowId: row?.rowId, typed: "") else { return nil }
    return bank.levels.flatMap { level in
      let label = level.name.isEmpty ? "Overall" : level.name
      return level.picks.map { BankComment(text: $0.text, label: label, tone: Int(level.level)) }
    }
  }
}
