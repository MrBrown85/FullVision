import AppKit
import Foundation
import SwiftUI
import Testing

@testable import TeacherDesk
@testable import TeacherKit

extension GradebookPictures {
  /// Add Observation by day and by night: from a score, with its shorthand's list open, and from a list after a concern.
  @Test(.enabled(if: folder != nil), arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesAddObservation(_ look: NSAppearance.Name) async throws {
    let desk = try OneMac().desk()
    await desk.open()
    await desk.startDemo()
    let classId = try #require(desk.classId)
    let students = try await desk.door.readStudents(classId, order: .lastName).map(\.id)
    let work = Door.AssessmentId(rawValue: "sci8q12")
    func shown(_ ids: [Door.StudentId], isList: Bool) async throws -> (Observing, NSWindow) {
      let about = Rules.Subject(classId: classId, studentIds: ids, workId: work, canChange: isList)
      let note = try #require(await Observing.open(about, desk))
      let host = NSHostingView(rootView: AddObservation(note: note).environment(desk))
      let window = NSWindow(
        contentRect: NSRect(origin: NSPoint(x: -9000, y: 0), size: host.fittingSize), styleMask: .borderless,
        backing: .buffered, defer: false)
      window.isReleasedWhenClosed = false
      window.appearance = NSAppearance(named: look)
      window.contentView = host
      window.orderBack(nil)
      try await until { window.firstResponder is NoteText }
      return (note, window)
    }
    func typed(_ text: String, _ note: Observing) { note.typed(text, caret: text.utf16.count, isPlain: false) }

    let (one, window) = try await shown([students[0]], isList: false)
    defer { window.close() }
    try take(window, "observe-blank-\(look.rawValue)")
    one.change { $0.note.type = .strength }
    for (words, name) in [("Helped a classmate #re", "tags"), ("Helped a classmate /", "starters")] {
      typed(words, one)
      try await until { one.offers != nil }
      try await Task.sleep(for: .milliseconds(500))
      try take(window, "observe-\(name)-\(look.rawValue)")
      one.closeOffers()
    }
    typed("Helped a classmate set up #respect ", one)
    try await until { one.draft.note.tagIds.count == 1 }
    try await Task.sleep(for: .milliseconds(500))
    try take(window, "observe-written-\(look.rawValue)")

    let (many, list) = try await shown(Array(students.prefix(5)), isList: true)
    defer { list.close() }
    typed("Left early !concern ", many)
    many.pressed { await many.add() }
    try await until { !many.toFlag.isEmpty }
    list.setContentSize(try #require(list.contentView).fittingSize)
    try await Task.sleep(for: .milliseconds(500))
    try take(list, "observe-concern-\(look.rawValue)")
  }
}
