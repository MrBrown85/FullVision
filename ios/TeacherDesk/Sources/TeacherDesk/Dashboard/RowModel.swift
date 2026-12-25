import Foundation
import Observation
import SwiftUI
import TeacherKit

/// The Dashboard's middle row as it is on screen: the Inbox or Recent Assessments, Bulletins and Competencies. How it
/// fits the window and every word in it are the page rules' (features/dashboard/model/middleRow.ts), in one answer.
@MainActor @Observable
final class RowModel {
  /// What the row has to fit in.
  struct Room: Hashable {
    var windowHeight: CGFloat
    /// Where the row starts with the page scrolled to its top.
    var top: CGFloat
    var width: CGFloat
    var isStacked: Bool
  }

  /// What it is read for. Any of it changing reads it again.
  struct Asked: Hashable {
    let version: Int
    let room: Room?
    let open: Door.AssessmentId?
    let isAdding: Bool
    let isOver: Bool
  }

  let page: DashboardModel
  let pictures: WorkPictures
  private(set) var shown: Rules.MiddleRow?
  var room: Room?
  /// Add Work was pressed: the Inbox is the assessments to choose from.
  private(set) var isAdding = false
  /// Add Work has just been opened or shut, and the tiles glide to their new heights. What comes by itself is there at
  /// once, as on the web (features/dashboard/web/useInbox.ts, `useGlide`).
  private(set) var isGliding = false
  @ObservationIgnored private var glides = 0
  /// Why the last press or drop added nothing.
  private(set) var said = ""
  /// The stack just closed: the keyboard goes back to its card.
  private(set) var closed: Door.AssessmentId?
  /// Files are held over the Inbox.
  var isOver = false
  /// The place they are over.
  var overPlace: Door.AssessmentId?
  /// Where each place is, in the Inbox.
  @ObservationIgnored var places: [Door.AssessmentId: CGRect] = [:]
  /// When the teacher last looked, for the dots on new work. A look ends as they leave the page or the class.
  @ObservationIgnored private var seen: String?
  @ObservationIgnored private var groupsAsked = Date.distantPast

  init(_ page: DashboardModel) {
    self.page = page
    pictures = WorkPictures(page.desk.door, page.classId)
    shown = page.desk.dashboard.last(in: page.classId)?.row
  }

  var desk: Desk { page.desk }
  private var door: Door { page.desk.door }
  private var classId: Door.ClassId { page.classId }
  private var rules: Rules { page.desk.door.rules }

  var asked: Asked {
    Asked(
      version: desk.version, room: room, open: desk.dashboard.stack(in: classId), isAdding: isAdding, isOver: isOver)
  }

  func read(_ asked: Asked) async {
    guard !desk.isLocked, let room = asked.room else { return }
    if seen == nil { await startLook() }
    let now = try? await rules.readMiddleRow(
      classId,
      asked: Rules.RowAsked(
        windowHeight: room.windowHeight, top: room.top, width: room.width, isStacked: room.isStacked,
        seen: seen ?? "", open: asked.open, isAdding: asked.isAdding, isOver: asked.isOver))
    guard let now, !Task.isCancelled else { return }
    if shown != now { shown = now }
    // Opened afresh, nobody is adding work.
    if !asked.isAdding, !asked.isOver { desk.dashboard.keep(in: classId) { $0.row = now } }
    page.has(.row)
    pictures.askAgain()
    await lookForGroups()
  }

  /// A first look starts the time: nothing is new until then.
  private func startLook() async {
    seen = (try? await door.readClassChoice(.inboxSeen, classId: classId)) ?? ""
    if seen == "" { await endLook() }
  }

  func endLook() async {
    try? await door.keepClassChoice(.inboxSeen, classId: classId, choice: Date.now.ISO8601Format())
  }

  /// Groups can ask at any moment: read again as the class changes, at most every 30 seconds.
  private func lookForGroups() async {
    guard shown?.inbox != nil, page.canLook, Date.now.timeIntervalSince(groupsAsked) >= 30 else { return }
    groupsAsked = .now
    try? await door.lookForGroupsAsking(classId)
  }

  // MARK: What a press does

  func show(_ mode: Rules.InboxView) { keep(.inboxView, mode.rawValue) }

  func pickRoll(_ id: Door.AssessmentId) { keep(.inboxRollpiece, id.rawValue) }

  func showRoll(on id: Door.AssessmentId) {
    pickRoll(id)
    show(.rollcall)
  }

  private func keep(_ kind: Door.ClassChoiceKind, _ choice: String) {
    Task { [door, classId] in try? await door.keepClassChoice(kind, classId: classId, choice: choice) }
  }

  /// Spreads a stack open, or with nil closes the one that is.
  func open(_ stack: Door.AssessmentId?) {
    if stack == nil, let was = desk.dashboard.stack(in: classId) {
      closed = was
      Task {
        try? await Task.sleep(for: .milliseconds(600))
        if closed == was { closed = nil }
      }
    }
    desk.dashboard.open(stack, in: classId)
  }

  /// Opens the Grader on one page of an open stack, then the rest of it.
  func grade(_ student: Door.StudentId, in stack: Door.AssessmentId) {
    Task {
      guard let ask = try? await rules.startAt(classId, assessmentId: stack, studentId: student) else { return }
      await page.openGrader(ask)
    }
  }

  /// Opens the Grader from Roll Call, or to add a scan for someone with nothing in.
  func gradeFromRoll(_ student: Door.StudentId, on assessment: Door.AssessmentId) {
    Task {
      if await page.desk.opensQuiz(classId, assessment, on: student) { return }
      guard let ask = try? await rules.gradeFrom(classId, assessmentId: assessment, studentId: student) else { return }
      await page.openGrader(ask)
    }
  }

  func markOnPaper(_ student: Door.StudentId, on assessment: Door.AssessmentId) {
    Task { try? await door.markOnPaper(classId, assessmentId: assessment, studentId: student) }
  }

  // MARK: Adding work

  func startAdding() { add(true) }
  func stopAdding() { add(false) }

  private func add(_ isAdding: Bool, saying said: String = "") {
    (self.isAdding, self.said, isGliding) = (isAdding, said, true)
    glides += 1
    let mine = glides
    Task {
      try? await Task.sleep(for: .seconds(Look.durationFast))
      if glides == mine { isGliding = false }
    }
  }

  /// An assessment can stop taking work while its place is on screen.
  func add(to id: Door.AssessmentId, files: [URL] = []) {
    Task {
      if (try? await rules.isTaking(classId, assessmentId: id)) == true { return page.addWork(to: id, files: files) }
      typealias Labels = Rules.DashboardLabels
      add(true, saying: files.isEmpty ? Labels.stopped : Labels.stoppedFiles)
    }
  }

  /// Files let go at a point of the Inbox: on one of its places, or anywhere on Roll Call, which has one for them all.
  func place(at point: CGPoint) -> Door.AssessmentId? {
    guard let inbox = shown?.inbox else { return nil }
    if inbox.mode == .rollcall { return inbox.dropOn }
    let here = Set(inbox.targets.map(\.assessmentId))
    return places.first { here.contains($0.key) && $0.value.contains(point) }?.key
  }
}
