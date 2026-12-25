import SwiftUI
import TeacherKit

private typealias Labels = Rules.ObservationsLabels

/// Add Observation from any page, and what has just been done to a note, offered back whichever page the teacher goes to
/// (app/DeletedNote.tsx).
struct NotesOverWindow: ViewModifier {
  @Environment(Desk.self) private var desk
  @State private var deleted: Door.Copy?
  @State private var flagged: Flagged?

  private struct Flagged {
    let students: [Door.Student]
    let classId: Door.ClassId
    let words: String
  }

  /// How long Undo is offered for a delete.
  static let lasts = Duration.seconds(6)

  func body(content: Content) -> some View {
    content
      .sheet(item: Bindable(desk).observing) { note in
        AddObservation(note: note).onDisappear { Task { await added(note) } }
      }
      .modifier(AsksPassword(isOverSheet: false))
      .overlay(alignment: .bottom) {
        if let deleted {
          // For good when the message goes, when another takes its place, and as the teacher signs out or quits.
          UndoMessage(words: Labels.deleted) { Task { try? await desk.door.undoDelete() } }
            .task(id: deleted) {
              try? await Task.sleep(for: Self.lasts)
              if !Task.isCancelled { try? await desk.door.deleteForGood() }
            }
        } else if let flagged {
          UndoMessage(words: flagged.words) {
            self.flagged = nil
            Task {
              for one in flagged.students {
                try? await desk.door.setFlagged(flagged.classId, studentId: one.id, flagged: false)
              }
            }
          }
          .task {
            try? await Task.sleep(for: .seconds(10))
            if !Task.isCancelled { self.flagged = nil }
          }
        }
      }
      .animation(.easeOut(duration: Look.durationNormal), value: deleted)
      .spoken(deleted == nil ? nil : Labels.deleted)
      .task(id: desk.version) {
        if let now = try? await desk.door.readDeletedObservation(), !Task.isCancelled {
          deleted = now
        } else if !Task.isCancelled {
          deleted = nil
        }
      }
  }

  private func added(_ note: Observing) async {
    let students = note.flagged
    guard !students.isEmpty, let words = try? await desk.door.rules.flaggedWords(students) else { return }
    flagged = Flagged(students: students, classId: note.draft.about.classId, words: words)
  }
}

/// What another page, or the menu, asks Observations for as it opens.
struct NoteAsked: Equatable {
  /// Their notes alone, with the student in the box.
  var studentId: Door.StudentId?
  /// This one's card, opened to its follow-ups in the middle of the screen.
  var noteId: Door.ObservationId?
}

extension Desk {
  /// Opens Observations on a student, or on one note.
  func openObservations(_ asked: NoteAsked = NoteAsked()) { (noteAsked, place) = (asked, .page(.observations)) }

  /// Add Observation from any page: about the student on screen, or whoever the teacher picks. Observations has its own
  /// box, which takes the keyboard.
  func observe() {
    guard phase == .open, observing == nil, making == nil, let classId else { return }
    if place == .page(.observations) { return noteTurns += 1 }
    let student: Door.StudentId? = if case .student(let id) = place { id } else { nil }
    let about = Rules.Subject(
      classId: classId, studentIds: student.map { [$0] } ?? [], workId: nil, canChange: student == nil)
    Task {
      let note = await Observing.open(about, self)
      if observing == nil, self.classId == classId { observing = note }
    }
  }
}
