import Foundation
import Observation
import SwiftUI
import TeacherKit

/// One class's Write Comments as it is on screen: whose comment is open, for which report. Every word is the page rules'
/// (features/reporting/model). Who is open is the desk's, since the student list opens them too.
@MainActor @Observable
final class WriteCommentsModel {
  /// What the page is read for. Any of it changing reads it again.
  struct Asked: Equatable {
    let version: Int
    let student: Door.StudentId?
    let tab: String
  }

  let desk: Desk
  let classId: Door.ClassId
  private(set) var page: Rules.WriteCommentsPage?
  private(set) var card: Rules.CommentOnCard?
  /// This report's own words. '' while an earlier report's show, and until any are written.
  var words: String {
    guard card?.earlier.isEmpty == true else { return "" }
    return page?.shown?.comment.text?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
  }
  /// Those that can be copied: not while their pronouns may be out of date.
  var copies: String { page?.shown?.comment.mayHaveOldPronouns == true ? "" : words }
  /// The report whose comment shows on the card. '' for the one worked on.
  var tab = ""
  private(set) var isCopied = false
  /// The student and report the card is for: nothing open or copied carries over to another's.
  @ObservationIgnored private var cardFor = ""

  init(_ desk: Desk, _ classId: Door.ClassId) { (self.desk, self.classId) = (desk, classId) }

  var asked: Asked { Asked(version: desk.version, student: desk.commentOn, tab: tab) }

  /// This page in today's FullVision, at the same student.
  var today: URL {
    let kind = desk.isPrintingReports ? "progress" : "questionnaire"
    guard !desk.isPrintingReports, let student = page?.shown?.student.id else {
      return classId.today("/reports", ["tab": kind])
    }
    return classId.today("/reports", ["tab": kind, "student": student.rawValue])
  }

  func read() async throws {
    let (rules, asked) = (desk.door.rules, desk.commentOn)
    let now = try await rules.readWriteComments(classId, asked: asked?.rawValue ?? "")
    let who = now.shown.map { "\($0.student.id.rawValue)|\(now.report)" } ?? ""
    let tab = who == cardFor ? tab : ""
    var card: Rules.CommentOnCard?
    if let shown = now.shown {
      card = try await rules.cardOf(shown.comment, reports: now.reports, tab: tab)
    }
    guard !Task.isCancelled, asked == desk.commentOn else { return }
    if who != cardFor { (cardFor, self.tab, isCopied) = (who, "", false) }
    if page != now { page = now }
    if self.card != card { self.card = card }
    if now.isSettled, !now.hasCourses, let student = now.shown?.student.id {
      if desk.commentOn != student { desk.commentOn = student }
      try? await desk.door.keepLastStudent(classId, studentId: student)
    }
  }

  func step(to student: Door.StudentId?, orPrint: Bool = false) -> KeyPress.Result {
    if let student {
      desk.commentOn = student
    } else if orPrint {
      desk.isPrintingReports = true
    }
    return .handled
  }

  func tryAgain() { Task { try? await desk.door.trySavingAgain() } }

  func copy() {
    guard !copies.isEmpty, Clipboard.put(copies) else { return }
    isCopied = true
    Task {
      try? await Task.sleep(for: .milliseconds(1600))
      isCopied = false
    }
  }
}
