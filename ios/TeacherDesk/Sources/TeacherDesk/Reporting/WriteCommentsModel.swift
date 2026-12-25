import Foundation
import Observation
import SwiftUI
import TeacherKit

/// One class's Write Comments as it is on screen: whose comment is open, for which report. Every word is the page rules'
/// (features/reporting). Who is open is the desk's, since the student list opens them too.
@MainActor @Observable
final class WriteCommentsModel {
  /// What the page is read for. Any of it changing reads it again.
  struct Asked: Equatable {
    let version: Int
    let student: Door.StudentId?
    let tab: String
    let writing: Rules.WritingAsked
  }

  /// What a press did, with Undo when there is one.
  struct Told: Identifiable {
    let id = UUID()
    let words: String
    /// Nil when there is nothing to take back.
    let undo: (@MainActor () -> Void)?
  }

  /// A sheet over the page.
  enum Sheet: Identifiable {
    case sources, review, both
    /// `step`: the Required part a sentence is wanted for, '' for none.
    case bank(Rules.BankPart, gap: Double, step: String = "")

    var id: String {
      switch self {
      case .sources: "sources"
      case .review: "review"
      case .both: "both"
      case .bank: "bank"
      }
    }
  }

  let desk: Desk
  let classId: Door.ClassId
  private(set) var page: Rules.WriteCommentsPage?
  private(set) var card: Rules.CommentOnCard?
  private(set) var shown: Rules.WritingShown?
  /// In place of the boxes while the class or the sentences are on their way.
  private(set) var waits: Rules.NothingToRead?
  /// What is open and typed for the student on screen. Nothing of it carries over to another's.
  private(set) var visit = CommentVisit()
  /// The report whose comment shows on the card. '' for the one worked on.
  var tab = ""
  /// The boxes stay as they were left, from student to student, until the app is opened again.
  var open: Set<Rules.BoxKey> { didSet { Self.left = open } }
  private static var left: Set<Rules.BoxKey> = [.habits]
  /// Where each comment stands, beside the names.
  private(set) var notes: [Door.StudentId: Rules.CommentNote]?
  /// The list shows only the ones with a reason to look.
  var isNarrowed = false
  var told: Told?
  var sheet: Sheet?
  var grading: Grader?
  var editing: StudentEdited?
  private(set) var isCopied = false
  /// What changed last is a sentence or two, which glide to their places.
  @ObservationIgnored private(set) var isGliding = false
  /// How big the page is, for the Grader over it.
  @ObservationIgnored var room = CGSize.zero
  @ObservationIgnored var isOpening = false
  /// The student and report the page is for.
  @ObservationIgnored private var visitFor = ""
  @ObservationIgnored private var looking: Task<Void, Never>?
  /// What was pressed, one after another.
  @ObservationIgnored private var pressed = Task {}

  init(_ desk: Desk, _ classId: Door.ClassId) { (self.desk, self.classId, open) = (desk, classId, Self.left) }

  var rules: Rules { desk.door.rules }
  var student: Door.Student? { page?.shown?.student }
  var studentName: String { student.map { $0.firstName.isEmpty ? $0.name : $0.firstName } ?? "" }
  var place: Rules.CommentPlace? {
    guard let page, let student else { return nil }
    return Rules.CommentPlace(classId: classId, studentId: student.id, report: page.report)
  }

  var asked: Asked {
    Asked(
      version: desk.version, student: desk.commentOn, tab: tab,
      writing: Rules.WritingAsked(
        open: Rules.BoxKey.allCases.filter(open.contains), search: visit.search, showsAll: visit.showsAll,
        added: visit.added))
  }

  // MARK: Reading

  /// What only this page needs. The page is read again as each comes in.
  func load() async { try? await rules.loadWriting(classId) }

  func read(_ asks: Asked) async throws {
    let now = try await rules.readWriteComments(classId, asked: asks.student?.rawValue ?? "")
    let who = now.shown.map { "\($0.student.id.rawValue)|\(now.report)" } ?? ""
    let isSame = who == visitFor
    if !isSame { await leaveTyping() }
    var (card, shown): (Rules.CommentOnCard?, Rules.WritingShown?) = (nil, nil)
    if let student = now.shown {
      card = try await rules.cardOf(student.comment, reports: now.reports, tab: isSame ? asks.tab : "")
      let place = Rules.CommentPlace(classId: classId, studentId: student.student.id, report: now.report)
      if !isSame { try await rules.pronounsSettled(place) }
      let name = student.student.firstName.isEmpty ? student.student.name : student.student.firstName
      shown = try await rules.readWriting(
        place, studentName: name, approvedOn: student.comment.approvedOn,
        asked: isSame
          ? asks.writing
          : Rules.WritingAsked(
            open: asks.writing.open, search: "", showsAll: false, added: ""))
    }
    let waits = shown == nil ? try await rules.readWritingWaits() : nil
    guard !Task.isCancelled, asks.student == desk.commentOn else { return }
    if !isSame { startVisit(who) }
    if page != now { page = now }
    if self.card != card { self.card = card }
    if self.shown != shown {
      let (was, now) = (Set(self.shown?.sentenceKeys ?? []), shown?.sentenceKeys ?? [])
      isGliding = isSame && now.count { !was.contains($0) } <= 2
      self.shown = shown
    }
    if self.waits != waits { self.waits = waits }
    await settle(now)
  }

  /// The one shown is the one opened next time.
  private func settle(_ now: Rules.WriteCommentsPage) async {
    guard now.isSettled, let id = now.shown?.student.id else { return }
    if desk.commentOn != id { desk.commentOn = id }
    try? await desk.door.keepLastOpened(classId, studentId: id)
  }

  private func startVisit(_ who: String) {
    (visitFor, tab, isCopied, sheet) = (who, "", false, nil)
    visit = CommentVisit()
    forget()
  }

  /// Where the comments stand, and then each student's reason to look, one at a time. After a change it starts again once
  /// the changes rest, so a comment being typed isn't kept waiting for the whole class. These are the marks beside the
  /// names alone: what a comment is written from is read as it is asked for.
  func readNotes() {
    looking?.cancel()
    looking = Task {
      if notes != nil { try? await Task.sleep(for: .milliseconds(700)) }
      while !Task.isCancelled {
        let read = try? await rules.readCommentNotes(classId)
        guard !Task.isCancelled else { return }
        let now = read.map { Dictionary($0.map { ($0.studentId, $0) }) { first, _ in first } }
        if notes != now { notes = now }
        try? await Task.sleep(for: .milliseconds(30))
        guard (try? await rules.nextLookWorkedOut(classId)) == true else { return }
      }
    }
  }

  var needingLook: Int { notes?.values.count(where: \.needsLook) ?? 0 }
  func isListed(_ id: Door.StudentId) -> Bool {
    !isNarrowed || id == desk.commentOn || notes?[id]?.needsLook == true
  }

  // MARK: Pressing

  /// Does what was pressed once everything pressed before it is done, and tells what it did.
  @discardableResult
  func press(_ does: @escaping (Rules, Rules.CommentPlace) async throws -> Rules.PressSaid?) -> Task<Void, Never> {
    let (before, place, typing) = (pressed, place, visit.typing)
    pressed = Task {
      await before.value
      // Only what was being typed as it was pressed: what is begun since waits for this.
      if let typing, visit.typing === typing { await endTyping(isKept: true) }
      guard let place else { return }
      if let said = try? await does(rules, place) { tell(said) }
    }
    return pressed
  }

  /// The same, for a press that says nothing.
  @discardableResult
  func does(_ does: @escaping (Rules, Rules.CommentPlace) async throws -> Void) -> Task<Void, Never> {
    press { rules, place in
      try await does(rules, place)
      return nil
    }
  }

  func tell(_ said: Rules.PressSaid) {
    if !said.added.isEmpty {
      let id = said.added
      visit.added = id
      Task {
        try? await Task.sleep(for: .milliseconds(1600))
        if visit.added == id { visit.added = "" }
      }
    }
    guard !said.words.isEmpty else { return }
    if said.canUndo {
      told = Told(words: said.words) { [weak self] in self?.takeBackLast() }
    } else {
      told = Told(words: said.words, undo: nil)
    }
  }

  func takeBack() {
    let last = told
    told = nil
    last?.undo?()
  }

  private func takeBackLast() {
    pressed = Task { [before = pressed] in
      await before.value
      try? await rules.takeBackComment()
    }
  }

  /// The message has gone: what it said can't be taken back any more.
  func forget(_ gone: Told? = nil) {
    guard gone == nil || gone?.id == told?.id else { return }
    if told != nil || gone != nil { Task { try? await rules.commentSaidGone() } }
    told = nil
  }

  // MARK: Typing in the comment

  func beginTyping(_ text: String) {
    guard visit.typing == nil, let place else { return }
    let typing = CommentTyping(place: place, text: text)
    visit.typing = typing
    desk.finish = { [weak self] in await self?.leaveTyping() }
    // After what was pressed before it. What ends the typing waits for this, so its words always have a comment to go to.
    typing.begun = Task { [before = pressed] in
      await before.value
      try? await rules.typingBegun(place)
    }
  }

  /// Saved each time typing rests.
  func typed(_ text: String) {
    guard let typing = visit.typing, typing.text != text else { return }
    typing.text = text
    typing.rest?.cancel()
    typing.rest = Task {
      try? await Task.sleep(for: .milliseconds(600))
      await typing.begun.value
      guard !Task.isCancelled, visit.typing === typing else { return }
      try? await rules.commentTyped(typing.place, text: typing.text)
    }
  }

  /// `isKept`: false for Escape, which puts the comment back as it was.
  func endTyping(isKept: Bool) async {
    guard let typing = visit.typing else { return }
    visit.typing = nil
    typing.rest?.cancel()
    visit.caret = typing.caret
    await typing.begun.value
    do {
      if let said = try await rules.typingEnded(typing.place, text: typing.text, isKept: isKept) { tell(said) }
    } catch {
      guard isKept, visit.typing == nil, place == typing.place else { return }
      beginTyping(typing.text)  // still in the box, to be saved again
    }
  }

  /// The page is going: another student, another page, or the app is quitting. It is saved, and nothing is said.
  func leaveTyping() async {
    guard let typing = visit.typing else { return }
    visit.typing = nil
    typing.rest?.cancel()
    await typing.begun.value
    _ = try? await rules.typingEnded(typing.place, text: typing.text, isKept: true)
    try? await rules.commentSaidGone()
  }

  func copy() {
    guard let words = visit.typing?.text ?? shown?.words, !words.isEmpty, Clipboard.put(words) else { return }
    isCopied = true
    Task {
      try? await Task.sleep(for: .milliseconds(1600))
      isCopied = false
    }
  }
}

/// What is open and typed on one student's comment.
@MainActor @Observable
final class CommentVisit {
  enum Panel: Equatable {
    case skills
    case notes(at: String?)
  }

  var search = ""
  /// Best Piece shows every assignment.
  var showsAll = false
  /// The sentence just put in, ringed for a moment.
  var added = ""
  /// The sentence under the pointer or the keyboard, in its box and in the comment.
  var lit = ""
  /// The box the teacher is in, whose sentences are coloured in the comment.
  var picked: Rules.BoxKey?
  var panel: Panel?
  var noteFilter = Rules.CommentNoteFilter.all
  var noteSearch = ""
  /// The private observations showing, by key.
  var uncovered: Set<String> = []
  var typing: CommentTyping?
  /// Generate has been pressed.
  var isAsked = false
  /// Where the teacher last typed, in characters. -1 for nowhere.
  var caret = -1
  /// A sentence of the comment being put in My Bank, by its place.
  var owning: Double?
  /// The calendar is open, by the switch or by the Deadline part.
  var isPickingDay = false
  /// What an approval stopped at, ringed for a moment.
  var settling = ""
  let drag = SentenceDrag()
}

/// The comment being typed in. What is typed is always saved to the one it was opened on.
@MainActor @Observable
final class CommentTyping {
  let place: Rules.CommentPlace
  @ObservationIgnored var text: String
  @ObservationIgnored var caret = -1
  @ObservationIgnored var rest: Task<Void, Never>?
  /// The engine has the comment as it was when typing began.
  @ObservationIgnored var begun = Task {}
  /// The selected sentence is the teacher's own, and may go in My Bank: its place. Nil when none is.
  var own: Double?

  init(place: Rules.CommentPlace, text: String) { (self.place, self.text) = (place, text) }
}
