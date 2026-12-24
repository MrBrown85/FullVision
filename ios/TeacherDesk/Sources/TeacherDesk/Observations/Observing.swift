import AppKit
import Observation
import TeacherKit

/// Add Observation while it is open: the note, and what the page rules say of it (features/observations/model). The note
/// is kept on this Mac at every key, so it waits through Escape, another class or quitting.
@MainActor @Observable
final class Observing: Identifiable {
  private(set) var draft: Rules.Draft
  private(set) var shown: Rules.NoteShown
  /// Whom and what it was opened on, in words.
  let about: String
  /// Where the caret goes when the rules change the words.
  private(set) var caret: Int
  /// What the shorthand at the caret could be, and the line Return picks.
  private(set) var offers: Rules.Offers?
  private(set) var lit: Int?
  /// Why it wasn't added.
  private(set) var problem = ""
  private(set) var isBlank = false
  /// After a concern: who can be flagged, and who has been.
  private(set) var toFlag: [Door.Student] = []
  private(set) var flagged: [Door.Student] = []
  private(set) var isDone = false
  /// The list of students is open: Return was pressed with nobody chosen, or the teacher asked for it.
  var isPicking = false
  /// Goes up to give the note the keyboard.
  private(set) var turns = 0
  /// It is the box on a page, which is there for the next note.
  let staysOpen: Bool
  /// My Sentence Starters is open over the note.
  var isEditingStarters = false

  @ObservationIgnored private let desk: Desk
  @ObservationIgnored private let store: Store
  @ObservationIgnored private let key: String
  @ObservationIgnored private var turn: Task<Void, Never>?
  @ObservationIgnored private var line: Door.RowId?

  private var rules: Rules { desk.door.rules }

  /// What the keys of the notes that wait start with.
  static let begun = "unsent-note|"

  /// Opens it on a new note, or on the one that waited. `staysOpen` is for a box that is part of a page. `line` is the
  /// competency each new one starts linked to, whose notes wait apart from the others.
  static func open(
    _ about: Rules.Subject, _ desk: Desk, staysOpen: Bool = false, on line: Door.RowId? = nil
  ) async -> Observing? {
    let rules = desk.door.rules
    guard let name = try? await rules.keyOf(about) else { return nil }
    let key = begun + name + (line.map { "|on " + $0.rawValue } ?? "")
    let kept = desk.store.get(key).flatMap { try? JSONDecoder().decode(Rules.Draft.self, from: Data($0.utf8)) }
    guard var draft = try? await rules.openDraft(about, kept: kept) else { return nil }
    if kept == nil { draft.note.mapLineId = line }
    guard let shown = try? await rules.noteShown(draft) else { return nil }
    let note = Observing(draft, shown, key, desk, staysOpen)
    note.line = line
    return note
  }

  private init(_ draft: Rules.Draft, _ shown: Rules.NoteShown, _ key: String, _ desk: Desk, _ staysOpen: Bool) {
    (self.draft, self.shown, self.key, self.desk, self.staysOpen) = (draft, shown, key, desk, staysOpen)
    (store, caret, about) = (desk.store, draft.text.utf16.count, shown.about)
  }

  /// Reads the class's students, tags, starters and work as they now are.
  func read() async {
    if let now = try? await rules.noteShown(draft) { shown = now }
  }

  /// Changes the note, and keeps it if it has anything in it.
  func change(_ edit: (inout Rules.Draft) -> Void) {
    edit(&draft)
    guard desk.phase == .open, let kept = try? JSONEncoder().encode(draft) else { return }
    store.set(key, String(bytes: kept, encoding: .utf8) ?? "")
    inTurn { [self] in
      let isBegun = await answer { now in
        // The link it started with is not something to keep.
        var own = now
        if own.note.mapLineId == line { own.note.mapLineId = nil }
        return try await rules.isBegun(own)
      }
      if isBegun == false { store.remove(key) }
    }
  }

  private func put(_ next: Rules.Draft, caret: Double? = nil) {
    self.caret = caret.map { Int($0) } ?? next.text.utf16.count
    offers = nil
    change { $0 = next }
  }

  /// One thing at a time: Return waits for what the keys before it made of the words.
  private func inTurn(_ work: @escaping @MainActor () async -> Void) {
    let last = turn
    turn = Task {
      await last?.value
      await work()
    }
  }

  /// What the rules say of the note. Nil when it has changed since they were asked.
  private func answer<Answer>(_ ask: (Rules.Draft) async throws -> Answer) async -> Answer? {
    let asked = draft
    let answer = try? await ask(asked)
    return asked == draft ? answer : nil
  }

  // MARK: Typing

  /// The words are now these. `isPlain` leaves shorthand alone: it is being composed, or was put back by Undo.
  func typed(_ text: String, caret: Int, isPlain: Bool) {
    (problem, isBlank) = ("", false)
    change { $0.text = text }
    inTurn { [self] in
      let at = Double(caret)
      if !isPlain, let done = await answer({ try await rules.draftTyped($0, caret: at) }), done.caret != nil {
        return put(done.draft, caret: done.caret)
      }
      guard let offers = await answer({ try await rules.offersAt($0, caret: at) }) else { return }
      self.caret = caret
      (self.offers, lit) = (offers, offers?.isReady == true ? 0 : nil)
    }
  }

  func closeOffers() { offers = nil }

  /// ↓ or ↑ in what is offered, round from one end to the other.
  func step(_ by: Int) {
    guard let count = offers?.lines.count else { return }
    lit = ((lit ?? (by > 0 ? -1 : 0)) + by + count) % count
  }

  /// Return adds the note, and Tab goes on, unless a line is lit: then they pick it.
  func pressed(orElse other: @escaping @MainActor () async -> Void) {
    inTurn { [self] in
      if let lit, let line = offers?.lines[lit] { await take(line) } else { await other() }
    }
  }

  /// Students pressed in the class list. Those added here stay when one more is added there (model/draft.ts).
  func press(_ picked: [Door.StudentId], was: [Door.StudentId], isAdding: Bool) {
    inTurn { [self] in
      let now = await answer { try await rules.pickedInto($0, picked: picked, was: was, isAdding: isAdding) }
      if let now { change { $0 = now } }
    }
  }

  func takeKeyboard() { turns += 1 }

  func pick(_ line: Rules.Offer) { inTurn { [self] in await take(line) } }

  private func take(_ line: Rules.Offer) async {
    guard line.id != "edit" else {
      isEditingStarters = true
      return
    }
    if let took = await answer({ try await rules.offerTook($0, caret: Double(caret), id: line.id) }) {
      put(took.draft, caret: took.caret)
    }
  }

  // MARK: Picking

  /// Puts a starter's sentence in place of what is selected.
  func put(_ starter: Door.StarterId, over selected: NSRange) {
    inTurn { [self] in
      let (start, end) = (Double(selected.lowerBound), Double(selected.upperBound))
      if let took = await answer({ try await rules.starterTook($0, id: starter, start: start, end: end) }) {
        put(took.draft, caret: took.caret)
      }
    }
  }

  func makeTag(_ name: String) {
    inTurn { [self] in
      if let tagged = await answer({ try await rules.withNewTag($0, name: name) }) { change { $0 = tagged } }
      await read()
    }
  }

  func newStarter() async -> Rules.NewStarter? { try? await rules.starterOf(draft) }

  func keep(_ starter: Rules.NewStarter) {
    inTurn { [self] in
      guard let kept = await answer({ try await rules.starterKept($0, starter: starter) }) else { return }
      if let kept { change { $0 = kept } } else { await say(.noRoom) }
    }
  }

  // MARK: Adding

  func add() async {
    guard !isDone, let sent = try? await rules.draftAdded(draft, offered: toFlag) else { return }
    toFlag = sent.toFlag
    put(sent.draft)
    guard let added = sent.added else {
      if toFlag.isEmpty { isPicking = true }
      return
    }
    // The next one in this box starts linked to the same competency.
    if added == .added, let line { change { $0.note.mapLineId = line } }
    await say(added)
    isDone = added == .added && toFlag.isEmpty && !staysOpen
  }

  private func say(_ added: Rules.Added) async {
    problem = (try? await rules.refusedWords(added)) ?? ""
    isBlank = added == .noWords
  }

  func flag(_ student: Door.Student) {
    inTurn { [self] in
      try? await desk.door.setFlagged(draft.about.classId, studentId: student.id, flagged: true)
      flagged.append(student)
      toFlag.removeAll { $0.id == student.id }
      isDone = toFlag.isEmpty && !staysOpen
      if toFlag.isEmpty { takeKeyboard() }
    }
  }

  func flagNobody() {
    toFlag = []
    takeKeyboard()
  }

  /// What was said of them has gone.
  func forgetFlagged() { flagged = [] }
}
