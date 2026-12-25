import AppKit
import Observation
import TeacherKit

/// The calendar's month, what is selected or dragged in it, and what was done, newest last. All but the month is let go
/// when the view is left. Where everything goes is the page rules' (features/assignments/mac/calendar.ts).
@MainActor @Observable
final class CalendarModel {
  /// What the pointer drags: a bar or a handle by some days, or empty days drawn over for a new assessment.
  enum Drag: Equatable {
    case piece(Door.AssessmentId, Rules.MoveKind, by: Int)
    case days(from: Int, to: Int)
  }

  /// The month last looked at in this visit, which stays from class to class.
  private static var lastMonth: String?

  let page: AssignmentsModel
  private(set) var shown: Rules.CalendarShown?
  private(set) var month: String?
  private(set) var selected: Door.AssessmentId?
  private(set) var openWeeks: [Double] = []
  private(set) var drag: Drag?
  /// Escape was pressed in a drag that is still going.
  @ObservationIgnored private var isStopped = false
  @ObservationIgnored private var escape: Any?
  private(set) var made: [Rules.CalendarDone] = []
  /// Said once in place of the last change: an Undo that came too late.
  private(set) var note = ""
  /// Until a Day… has been chosen for this one, and the day is still to be given.
  var givesUntil: Door.AssessmentId?
  /// The handle or the bar to give the keyboard to.
  var focus: CalendarFocus?

  init(_ page: AssignmentsModel) { self.page = page }

  private var rules: Rules { page.rules }
  private var asked: Rules.WorkAsked { page.page?.asked ?? .nothing }
  var words: String { note.isEmpty ? made.last?.words ?? "" : note }

  // MARK: Reading

  struct Asked: Equatable {
    let read: AssignmentsModel.Asked
    let asked: Rules.WorkAsked?
    let month: String?
    let selected: Door.AssessmentId?
    let openWeeks: [Double]
    let drag: Drag?
  }
  var readFor: Asked {
    Asked(
      read: page.readFor, asked: page.page?.asked, month: month, selected: selected, openWeeks: openWeeks, drag: drag)
  }

  func read() async {
    if month == nil {
      month = Self.lastMonth
      if month == nil { month = try? await rules.calendarToday(page.classId) }
    }
    guard let month else { return }
    var held: Rules.CalendarDrag?
    if case .piece(let id, let kind, let by) = drag { held = Rules.CalendarDrag(id: id, kind: kind, by: Double(by)) }
    let wanted = Rules.CalendarWanted(month: month, selected: selected, openWeeks: openWeeks, drag: held)
    let now = try? await rules.readCalendar(page.classId, asked: asked, wanted: wanted)
    if !Task.isCancelled, let now, shown != now { shown = now }
  }

  func look(isOpening: Bool) async {
    try? await page.desk.door.lookForNoSchool(page.classId, isOpening: isOpening)
  }

  static func forgetMonth() { lastMonth = nil }

  func go(by: Int) {
    guard let month else { return }
    Task { if let next = try? await rules.calendarMonth(month, by: Double(by)) { show(next) } }
  }

  func goToday() {
    Task { if let today = try? await rules.calendarToday(page.classId) { show(today) } }
  }

  private func show(_ next: String) { (month, Self.lastMonth, openWeeks) = (next, next, []) }

  func toggle(_ week: Double) {
    if openWeeks.contains(week) { openWeeks.removeAll { $0 == week } } else { openWeeks.append(week) }
  }

  func select(_ id: Door.AssessmentId?) { if selected != id { selected = id } }

  /// Escape, or a press on an empty day.
  func letGo() {
    guard let was = selected else { return }
    selected = nil
    focus = .bar(was)
  }

  // MARK: Dragging

  func drag(_ next: Drag?) {
    guard !isStopped else { return }
    if drag != next { drag = next }
    if drag != nil, escape == nil {
      escape = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { [weak self] key in
        guard key.keyCode == 53 else { return key }
        MainActor.assumeIsolated { self?.stopDrag() }
        return nil
      }
    }
  }

  /// Escape: nothing moves, and nothing more does until the button is up.
  private func stopDrag() { (drag, isStopped) = (nil, true) }

  func drop() {
    let dropped = drag
    (drag, isStopped) = (nil, false)
    if let escape { NSEvent.removeMonitor(escape) }
    escape = nil
    switch dropped {
    case .piece(let id, let kind, let by): move(id, kind, by: by)
    case .days(let from, let to): makeNew(from: from, to: to)
    case nil: break
    }
  }

  // MARK: Changing

  /// Does it, and asks first where it would move grades.
  private func act(_ ask: @escaping @MainActor (Rules, Rules.WorkAsked, Bool) async throws -> Rules.CalendarAnswer) {
    page.inTurn { [self] in
      guard let answer = try? await ask(rules, asked, false) else { return }
      push(answer.done)
      guard let question = answer.question else { return }
      page.askGrades(question) { [self] in push((try? await ask(rules, asked, true))?.done) }
    }
  }

  func move(_ id: Door.AssessmentId, _ kind: Rules.MoveKind, by: Int) {
    act { [classId = page.classId] in
      try await $0.calendarMoved(classId, asked: $1, id: id, kind: kind, by: Double(by), isSure: $2)
    }
  }

  func type(_ day: String, in field: Rules.CalendarField, of id: Door.AssessmentId) {
    act { [classId = page.classId] in
      try await $0.calendarTyped(classId, asked: $1, id: id, field: field, day: day, isSure: $2)
    }
  }

  /// A line of a bar's menu, or a choice of its Late Work.
  func choose(_ line: String, on id: Door.AssessmentId) {
    if line == "open" { return page.desk.editAssessment(id) }
    if line == "giveUntil" { return (selected, givesUntil) = (id, id) }
    if line == "delete" { return page.delete(id) { [weak self] in self?.focus = .today } }
    act { [classId = page.classId] in
      try await $0.calendarChose(classId, asked: $1, id: id, chosen: line, isSure: $2)
    }
  }

  func menu(_ id: Door.AssessmentId) async -> Rules.CalendarMenu? {
    (try? await rules.calendarMenu(page.classId, asked: asked, id: id)) ?? nil
  }

  func hide(_ module: Rules.CalendarFootModule) {
    page.inTurn { [self] in
      try? await rules.calendarModule(page.classId, id: module.id, isHidden: !module.isHidden)
    }
  }

  func toggleNoDue() {
    page.inTurn { [self] in push((try? await rules.calendarNoDue(page.classId)) ?? nil) }
  }

  /// Shows a hidden one again, or every one.
  func show(_ hidden: Rules.CalendarHidden?) {
    let piece = hidden.map { Rules.CalendarHiddenPiece(id: $0.id, title: $0.title) }
    page.inTurn { [self] in push((try? await rules.calendarShown(page.classId, piece: piece)) ?? nil) }
  }

  func makeNew(from: Int, to: Int) {
    Task {
      guard let assigned = try? await rules.calendarIso(Double(from)),
        let due = try? await rules.calendarIso(Double(to))
      else { return }
      page.desk.makeAssessment(assigned: assigned, due: due)
    }
  }

  /// No School on a day, or school again. It may ask about the teacher's other classes.
  func pressNoSchool(_ day: Rules.CalendarDay) {
    Task {
      let title = (try? await rules.calendarDayName(day.day)) ?? ""
      let talking = page.talking
      let tell = talking.tell
      talking.tell = { [weak self] told in
        guard let change = told.change else { return }
        self?.push(Rules.CalendarDone.of(words: told.words, change: change, title: title))
      }
      await talking.follow { [classId = page.classId] in try await $0.noSchoolPressed(classId, day: day.day) }
      talking.tell = tell
    }
  }

  // MARK: Undo

  private func push(_ done: Rules.CalendarDone?) {
    guard let done else { return }
    (note, made) = ("", made + [done])
  }

  /// Back one change at a time, newest first.
  func undo() {
    guard let last = made.popLast() else { return }
    page.inTurn { [self] in
      let stands = (try? await page.desk.door.canUndo(last.change)) ?? false
      _ = try? await page.desk.door.undoChange(last.change)
      note = stands ? "" : "Not undone: “\(last.title)” was changed since."
      if let piece = last.piece {
        selected = piece
        if made.isEmpty { focus = .bar(piece) }
      }
    }
  }
}

/// Where the keyboard is on the month.
enum CalendarFocus: Hashable {
  case today
  case bar(Door.AssessmentId)
  case handle(Rules.MoveKind)
}

extension AssignmentsModel {
  /// Asks before a date moves grades.
  func askGrades(_ question: Rules.CalendarQuestion, yes: @escaping @MainActor () async -> Void) {
    let words = Rules.Question.of(title: question.title, message: question.message, yes: question.yes, isDanger: false)
    asked = MenuQuestion(question: words, yes: yes)
  }
}
