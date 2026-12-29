import Observation
import SwiftUI
import TeacherKit

private typealias Labels = Rules.ObservationsLabels

/// One student's copy of a note, as its card names it.
struct NoteCopy: Hashable {
  let studentId: Door.StudentId
  let id: Door.ObservationId

  init(_ card: Rules.NoteCard) { (studentId, id) = (card.studentId, card.id) }

  /// What its card goes by (data-api/classObservations.ts, coverOf).
  var key: String { "\(studentId.rawValue)|\(id.rawValue)" }
}

/// What a teacher does to the notes a page lists: shows a private one's words, changes or deletes one, and its follow-ups
/// (web/useEditObservation.tsx). Any page has one of its own, hands it to each `ObservationCard`, and puts `noteWindows` on
/// what holds them.
@MainActor @Observable
final class NoteActs {
  enum Heard {
    /// A follow-up was saved. `isResolved`: it closed a Concern.
    case followedUp(key: String, isResolved: Bool)
    case deleted
    /// A private note's words are about to show, or to be hidden.
    case toggling(Rules.NoteCard)
  }

  /// Deleting one with follow-ups asks first.
  struct Asked {
    let copy: NoteCopy
    let words: Rules.DeleteAsked
  }

  let desk: Desk
  let classId: Door.ClassId
  /// The private notes the teacher is showing, by key. None as the page opens.
  private(set) var uncovered: Set<String> = []
  /// The cards whose follow-ups are showing, for as long as FullVision is open.
  private(set) var openLists: Set<String> { didSet { Self.kept = openLists } }
  private static var kept: Set<String> = []
  var editing: NoteEdit?
  /// A follow-up opened from a card, with no edit window under it.
  var following: FollowingUp?
  var asked: Asked?
  @ObservationIgnored var heard: @MainActor (Heard) -> Void = { _ in }

  init(_ desk: Desk, _ classId: Door.ClassId) {
    (self.desk, self.classId, openLists) = (desk, classId, Self.kept)
  }

  /// The same notes, once the server has named some. A page that lists them asks before it reads.
  func followNames() async {
    let rules = desk.door.rules
    let (shown, open) = (uncovered, openLists)
    if !shown.isEmpty, let now = try? await rules.keysNow(Array(shown)), uncovered == shown, Set(now) != shown {
      uncovered = Set(now)
    }
    if !open.isEmpty, let now = try? await rules.keysNow(Array(open)), openLists == open, Set(now) != open {
      openLists = Set(now)
    }
  }

  /// Covered until the teacher asks, and from the moment they press Hide, whatever the last answer held.
  func isCovered(_ card: Rules.NoteCard) -> Bool {
    card.isCovered || !card.privacy.isEmpty && !uncovered.contains(card.key)
  }

  func toggle(_ card: Rules.NoteCard) {
    heard(.toggling(card))
    uncovered.formSymmetricDifference([card.key])
  }

  func isListOpen(_ card: Rules.NoteCard) -> Bool { openLists.contains(card.key) }
  func toggleList(_ card: Rules.NoteCard) { openLists.formSymmetricDifference([card.key]) }
  func openList(_ key: String) { openLists.insert(key) }

  // MARK: Windows

  func edit(_ card: Rules.NoteCard) {
    let isShown = !isCovered(card)
    Task {
      let edit = await NoteEdit.open(NoteCopy(card), isShown: isShown, classId, desk)
      if editing == nil, following == nil { editing = edit }
    }
  }

  /// `id` is nil for a new one.
  func followUp(_ card: Rules.NoteCard, _ id: Door.FollowUpId?) {
    let isShown = !isCovered(card)
    Task {
      let one = await FollowingUp.open(NoteCopy(card), id, isShown: isShown, classId, desk)
      if editing == nil, following == nil { following = one }
    }
  }

  func saved(_ one: FollowingUp, _ kind: Door.FollowUpKind?) {
    let key = one.copy.key
    openList(key)
    heard(.followedUp(key: key, isResolved: one.open.note.type == .concern && kind == .resolved))
  }

  /// One with follow-ups asks first. Undo is offered over every page (NotesOverWindow.swift).
  func remove(_ copy: NoteCopy, followUps: Int) {
    Task {
      do {
        if let words = try await desk.door.rules.deleteQuestion(Double(followUps)) {
          asked = Asked(copy: copy, words: words)
        } else {
          await delete(copy)
        }
      } catch {}
    }
  }

  func delete(_ copy: NoteCopy) async {
    editing = nil
    try? await desk.door.deleteObservation(
      Door.Copy(classId: classId, studentId: copy.studentId, id: copy.id, isForAll: nil))
    heard(.deleted)
  }
}

extension View {
  /// The edit window, a follow-up's, and the question before a delete, over a page that lists notes.
  func noteWindows(_ acts: NoteActs) -> some View { modifier(NoteWindows(acts: acts)) }
}

/// Whether one is open is read here, and not by the page: that drew every note again as a box opened.
private struct NoteWindows: ViewModifier {
  @Bindable var acts: NoteActs

  func body(content: Content) -> some View {
    content
      .box(item: $acts.editing) { EditNote(edit: $0, acts: acts) }
      .box(item: $acts.following) { one in FollowUpBox(one: one) { acts.saved(one, $0) } }
      .modifier(AsksToDelete(acts: acts, isInWindow: false))
  }
}

/// It is asked over the edit window when that is open: the page under it can't.
struct AsksToDelete: ViewModifier {
  let acts: NoteActs
  let isInWindow: Bool

  func body(content: Content) -> some View {
    let isAsking = Binding {
      acts.asked != nil && (acts.editing != nil) == isInWindow
    } set: {
      if !$0 { acts.asked = nil }
    }
    content.asks(acts.asked?.words.title ?? "", isPresented: isAsking, presenting: acts.asked) { asked in
      Button(Labels.delete, role: .destructive) { Task { await acts.delete(asked.copy) } }
      Button(Shared.cancel, role: .cancel) {}
    } message: {
      Text($0.words.message)
    }
  }
}
