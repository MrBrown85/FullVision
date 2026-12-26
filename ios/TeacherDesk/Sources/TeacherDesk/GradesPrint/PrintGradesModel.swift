import Foundation
import Observation
import TeacherKit

/// Print Grades while it is open: what the teacher chose, and what the page rules say of it. The words, the pages and
/// their count are theirs (features/grades-print, `readPrintBox`).
@MainActor @Observable
final class PrintGradesModel: Identifiable {
  /// As tall as the web's picture of a page, in points.
  static let pictureHeight: CGFloat = 400

  private let classId: Door.ClassId
  /// The work the Gradebook's filters leave. Nil when none is on.
  private let shown: [Door.AssessmentId]?
  var choices: Rules.PrintChoices?
  private(set) var box: Rules.PrintBox?
  private(set) var paper: SheetPaper?
  /// The page in the picture.
  private(set) var page = 0
  /// The Mac's print window has the pages: they stay as they are.
  private(set) var isPrinting = false
  /// The last read didn't work, so the pages may be out of date. They aren't printed.
  private(set) var hasFailed = false
  /// The choices as they were last kept for the class.
  @ObservationIgnored private var kept: Rules.PrintChoices?

  /// The box opening: its choices, and the page it draws on.
  @ObservationIgnored private var opening: Task<Void, Never>?

  init(_ classId: Door.ClassId, shown: [Door.AssessmentId]?) {
    self.classId = classId
    self.shown = shown
  }

  /// Reads the box as the teacher has chosen it, and keeps what they changed. An answer to an older question is dropped.
  func read(_ desk: Desk) async {
    let rules = desk.door.rules
    if choices == nil {
      // Once, however often it is asked before that is done: a change on its way reads the box again, and a second page
      // would be the one printed while the first is the one in the window. In no window, it prints nothing.
      let first = opening ?? Task { await open(desk) }
      opening = first
      await first.value
      if choices == nil { opening = nil }
    }
    guard let asked = choices else { return }
    if asked != kept {
      kept = asked
      try? await rules.keepPrintChoices(classId, choices: asked)
    }
    let read = try? await rules.readPrintBox(classId, choices: asked, shown: shown)
    guard asked == choices else { return }
    hasFailed = read == nil
    guard let box = read else { return }
    self.box = box
    await turn(to: min(page, max(0, box.pages.count - 1)))
  }

  private func open(_ desk: Desk) async {
    kept = try? await desk.door.rules.openPrintBox(classId)
    paper = await SheetPaper.open(desk.resources)
    choices = kept
  }

  func turn(to page: Int) async {
    guard let box else { return }
    self.page = page
    await paper?.put(box, showing: page, scale: Self.pictureHeight / (box.paper.height * 96))
  }

  /// Prints the class as it is now. Answers whether it was sent.
  func print(_ desk: Desk, in panel: PrintPanel) async -> Bool {
    isPrinting = true
    defer { isPrinting = false }
    await read(desk)
    guard !hasFailed, let box, let paper else { return false }
    return await paper.print(box, in: panel)
  }
}
