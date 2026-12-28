import Foundation
import TeacherKit
import UIKit

extension Teacher {
  /// A page's picture, whole or small, which the engine then lets go of.
  func picture(_ page: GradePage, _ id: Door.PageId, _ size: Door.PictureSize) async -> UIImage? {
    guard let openClass else { return nil }
    return await picture(
      Door.Cell(classId: openClass, studentId: page.student, assessmentId: page.assessment), id, size)
  }

  func picture(_ cell: Door.Cell, _ id: Door.PageId, _ size: Door.PictureSize) async -> UIImage? {
    guard let address = (try? await door.openPicture(cell, pageId: id, size: size)) ?? nil else { return nil }
    let data = door.picture(address)
    try? await door.letGo(address)
    return data.flatMap(UIImage.init(data:))
  }
}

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
