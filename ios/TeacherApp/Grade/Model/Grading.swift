import Foundation
import Observation
import TeacherKit

/// The open grader: its cards and the one on screen, what is typed and not saved yet, and what was just done, with its
/// Undo. The cards, the words and every save are the shared rules' (features/assignments/model/phoneGrader.ts).
@MainActor @Observable
final class Grading {
  /// A line over the bar, with Undo while there is something to undo.
  struct Said: Equatable {
    let id = UUID()
    let text: String
    var change: Door.ChangeId?
    /// The card its Undo goes back to.
    var page: GradePage.ID?
    static func == (one: Said, two: Said) -> Bool { one.id == two.id }
  }

  struct Question {
    let asks: Asks
    let button: String
    var cancel = "Cancel"
    var deletes = false
    let yes: @MainActor () async -> Void
  }

  let teacher: Teacher
  private(set) var pages: [GradePage] = []
  var at: GradePage.ID?
  private(set) var cards: [GradePage.ID: Rules.PhoneGradeCard] = [:]
  /// What came in for each card.
  private(set) var works: [GradePage.ID: Rules.PhoneCardWork] = [:]
  /// The pieces graded by competency, not by the rubric.
  private(set) var byCompetency: Set<Door.AssessmentId> = []
  private(set) var said: Said?
  var question: Question?
  var caughtUp: Rules.PhoneCaughtUp?
  /// Points: the next card's field takes the cursor.
  var typesNext = false
  /// Not-in cards whose rows were opened, and rows whose checklist or comment is open.
  var opened: Set<String> = []
  private var queue = Rules.PhoneQueue.all
  private var students: [Door.StudentId] = []
  /// Words typed and not saved yet, by page and row; each stays until its save works.
  private struct Typed { let id = UUID(), text: String, save: () async -> Bool }
  private var typed: [String: Typed] = [:]
  /// False until the grader's first read worked: until then it shows nothing.
  private(set) var loaded = false
  private var opening: (assessment: Door.AssessmentId, student: Door.StudentId?)?
  private var typing: Task<Void, Never>?

  init(teacher: Teacher) { self.teacher = teacher }

  var index: Int? { pages.firstIndex { $0.id == at } }
  var page: GradePage? { index.map { pages[$0] } }
  var card: Rules.PhoneGradeCard? { at.flatMap { cards[$0] } }
  var isLast: Bool { index == pages.count - 1 }
  var rules: Rules { teacher.door.rules }

  /// Whose mark is saved: the card's own, or on a split card the student whose row it is.
  func cell(_ page: GradePage, _ student: Door.StudentId? = nil) -> Rules.Cell? {
    teacher.openClass.map { Door.Cell(classId: $0, studentId: student ?? page.student, assessmentId: page.assessment) }
  }

  // MARK: The cards

  /// `waiting`: only the work waiting, as it is now. `order`: these students, in this order. `pieces`: one student's
  /// work. Whoever is in the grader when it opens stays in it.
  func open(_ aid: String, at sid: String?, waiting: Bool = false, order: [String]? = nil, pieces: Bool = false) async {
    let student = sid.map(Door.StudentId.init(rawValue:))
    queue = pieces ? .pieces : order != nil ? .these : waiting ? .toGrade : .all
    students = pieces ? [student].compactMap(\.self) : (order ?? []).map(Door.StudentId.init(rawValue:))
    (cards, works) = ([:], [:])
    caughtUp = nil
    opening = (Door.AssessmentId(rawValue: aid), student)
    await tryOpening()
  }

  /// The first read: on a failure nothing shows, and the next change in the data layer tries again.
  private func tryOpening() async {
    guard let (assessment, student) = opening, let now = await list(assessment) else { return }
    pages = now
    if queue == .toGrade { (queue, students) = (.these, pages.map(\.student)) }
    let first = pages.first { page in page.assessment == assessment && student.map(page.students.contains) == true }
    at = first?.id ?? pages.first?.id
    (loaded, opening) = (true, nil)
  }

  private func list(_ assessment: Door.AssessmentId) async -> [GradePage]? {
    guard let openClass = teacher.openClass else { return nil }
    let now = try? await rules.readPhoneGradePages(
      openClass, assessmentId: assessment, queue: queue, students: students)
    return now?.map(GradePage.init)
  }

  /// After a change: who is graded, and the cards when a member of a group came or went.
  func readPages() async {
    guard loaded else { return await tryOpening() }
    guard let page else { return }
    let was = index ?? 0
    guard let now = await list(page.assessment) else { return }
    if queue == .pieces {
      pages = pages.map { old in now.first { $0.id == old.id } ?? old }
    } else if now != pages {
      pages = now
      if self.page == nil { at = pages.isEmpty ? nil : pages[min(was, pages.count - 1)].id }
    }
    if caughtUp != nil { caughtUp = await done(page.assessment) }
  }

  func read(_ page: GradePage) async {
    guard let openClass = teacher.openClass else { return }
    let card = try? await rules.readPhoneGradeCard(
      openClass, assessmentId: page.assessment, studentId: page.student,
      byCompetency: byCompetency.contains(page.assessment))
    if let card = card ?? nil, cards[page.id] != card { cards[page.id] = card }
    guard let cell = cell(page) else { return }
    // A failed read keeps what the card shows; nil is a card that shows no work.
    do {
      let work = try await rules.readPhoneWork(cell)
      if works[page.id] != work { works[page.id] = work }
    } catch { return }
  }

  func switchView(_ page: GradePage) {
    if byCompetency.remove(page.assessment) == nil { byCompetency.insert(page.assessment) }
  }

  // MARK: What is typed

  /// Words typed are saved a moment after the last key, and before anything leaves the card. `key` is the page and
  /// the row, so two rows named alike never share one.
  func type(_ key: String, _ text: String, save: @escaping () async -> Bool) {
    typed[key] = Typed(text: text, save: save)
    typing?.cancel()
    typing = Task {
      try? await Task.sleep(for: .milliseconds(800))
      if !Task.isCancelled { await saveTyped() }
    }
  }

  /// What was typed in this box and not saved yet, so the box shows it again after a swipe away and back.
  func unsaved(_ key: String) -> String? { typed[key]?.text }

  func saveTyped() async {
    for (key, entry) in typed {
      if await entry.save(), typed[key]?.id == entry.id { typed[key] = nil }
    }
  }

  // MARK: Returning

  /// It goes in a few seconds, and until then Undo keeps it back.
  func returnAndNext(isSure: Bool = false) async {
    guard let page, let card, let cell = cell(page) else { return }
    await saveTyped()
    guard let answer = try? await rules.phoneReturned(cell, called: card.called, isSure: isSure), self.page == page
    else { return }
    if let asks = answer.question {
      question = .init(asks: Asks(title: asks.title, message: asks.message), button: asks.yes) { [weak self] in
        await self?.returnAndNext(isSure: true)
      }
      return
    }
    guard let said = answer.said else { return }
    say(said, from: page)
    await moveOn(from: page)
  }

  func next() async {
    guard let page else { return }
    await saveTyped()
    await moveOn(from: page)
  }

  private func moveOn(from page: GradePage) async {
    guard let index, self.page == page else { return }
    if index < pages.count - 1 { at = pages[index + 1].id } else { caughtUp = await done(page.assessment) }
  }

  private func done(_ assessment: Door.AssessmentId) async -> Rules.PhoneCaughtUp? {
    guard let openClass = teacher.openClass else { return nil }
    return try? await rules.readPhoneCaughtUp(openClass, assessmentId: assessment)
  }

  func takeBack() async {
    guard let page, let card, let cell = cell(page) else { return }
    if let said = try? await rules.phoneTakenBack(cell, called: card.called) { say(said, from: page) }
  }

  /// Everything typed is saved, and what is on its way goes now: the grader or the app is being left.
  func leave() async {
    await saveTyped()
    said = nil
    try? await teacher.door.returnNow()
    try? await teacher.door.takeBackNow()
  }

  // MARK: What is said

  func say(_ text: String, for seconds: Double = 6, change: Door.ChangeId? = nil, page: GradePage.ID? = nil) {
    guard !text.isEmpty else { return }
    let new = Said(text: text, change: change, page: page)
    said = new
    Task {
      try? await Task.sleep(for: .seconds(seconds))
      if said == new { said = nil }
    }
  }

  func say(_ saved: Rules.PhoneSaved, from page: GradePage? = nil) {
    say(saved.words, for: saved.lasts / 1000, change: saved.change, page: page?.id)
  }

  func say(_ told: Rules.GraderTold?) {
    if let told { say(told.words, for: told.lasts / 1000, change: told.change) }
  }

  func undo() async {
    guard let undone = said, let change = undone.change else { return }
    said = nil
    _ = try? await teacher.door.undoChange(change)
    if let page = undone.page { (caughtUp, at) = (nil, page) }
  }
}
