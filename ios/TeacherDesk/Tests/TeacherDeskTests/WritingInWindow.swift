import AppKit
import SwiftUI
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Write Comments on one student of Demo Mode's class, in a window, every box open.
@MainActor
final class WritingInWindow {
  static let sci8 = Door.ClassId(rawValue: "sci8")
  let model: WriteCommentsModel
  let page: PageInWindow
  let student: Door.StudentId

  private init(_ model: WriteCommentsModel, _ page: PageInWindow, _ student: Door.StudentId) {
    (self.model, self.page, self.student) = (model, page, student)
  }

  private struct Writing: View {
    let model: WriteCommentsModel

    var body: some View {
      if let shown = model.page?.shown, let writing = model.shown {
        WritingPage(shown: shown, writing: writing, model: model)
          .reads(model.asked) { [asked = model.asked] in try await model.read(asked) }
      }
    }
  }

  /// `student`: an expression for their id.
  static func open(_ mac: OneMac, _ student: String = "getStudents('sci8')[0].id", setUp: String? = nil) async throws
    -> WritingInWindow
  {
    let desk = try await PageInWindow.demoDesk(mac, setUp: setUp)
    let id = Door.StudentId(rawValue: try #require(try await desk.door.engine.value(String.self, student)))
    desk.commentOn = id
    let model = WriteCommentsModel(desk, sci8)
    model.open = Set(Rules.BoxKey.allCases)
    await model.load()
    try await model.read(model.asked)
    try #require(model.shown != nil && model.student?.id == id)
    return WritingInWindow(model, PageInWindow(desk, showing: Writing(model: model)), id)
  }

  /// The page as it now is.
  func read() async throws { try await model.read(model.asked) }

  /// The comment as the engine has it.
  func comment() async throws -> Door.StudentComment {
    let all = try await model.desk.door.readComments(Self.sci8, report: try #require(model.page?.report))
    return try #require(all.first { $0.studentId == student })
  }
  func saved() async throws -> String { try await comment().text ?? "" }

  /// The box to type in that has these words now, once it is there.
  func box(_ words: String) async throws -> NSTextField {
    var found: NSTextField?
    try await until {
      found = page.spoken.window.contentView?.all(NSTextField.self).first { $0.isEditable && $0.stringValue == words }
      return found != nil
    }
    return try #require(found)
  }

  /// Types in place of all a box has.
  func type(_ words: String, in box: NSTextField) async throws {
    try await TypingTurn.take(page.spoken.window)
    page.spoken.window.makeFirstResponder(box)
    let editor = try #require(box.currentEditor() as? NSTextView)
    editor.selectAll(nil)
    editor.insertText(words, replacementRange: editor.selectedRange())
    // SwiftUI hears where the keyboard is a moment later. An Escape before that goes nowhere.
    try await Task.sleep(for: .milliseconds(300))
  }
}
