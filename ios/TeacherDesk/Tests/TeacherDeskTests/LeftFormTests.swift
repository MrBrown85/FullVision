import AppKit
import SwiftUI
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// New Assessment left for a moment, to add a grading category in Class Settings.
@MainActor @Suite(.inTime)
struct LeftFormTests {
  let mac: OneMac
  init() throws { mac = try OneMac() }

  @Test(arguments: [true, false])
  func theFormComesBackAsItWasWithTheNewCategory(_ byItsOwnWayBack: Bool) async throws {
    let page = PageInWindow(try await PageInWindow.demoDesk(mac), at: .page(.assignments))
    defer { page.close() }
    let desk = page.desk
    let classId = try #require(desk.classId)
    // Its form takes the keyboard as it opens, and with it the Undo of the box another test is typing in.
    try await TypingTurn.take(page.spoken.window)
    desk.makeAssessment()
    try await until { desk.making != nil }
    let form = try #require(desk.making)
    form.did(.title, "Half typed")
    try await until { form.shown.title == "Half typed" }
    desk.leaveForCategories(form)
    #expect(desk.making == nil)
    try await until { page.spoken.canPress(form.formName) }
    _ = try await desk.door.engine.call(
      "saveCategories('\(classId.rawValue)', getCategories('\(classId.rawValue)').concat({ id: 'cat-new', name: 'Fieldwork', weight: 0 }))"
    )
    if byItsOwnWayBack {
      try page.spoken.press(form.formName)
    } else {
      desk.place = .page(.gradebook)
    }
    try await until { desk.making === form }
    #expect(desk.leftForm == nil)
    #expect(form.shown.title == "Half typed")
    try await until { form.shown.categories.contains { $0.name == "Fieldwork" } }
  }

  /// Over a page with no Undo of its own. ⌘Z put the old words on screen while the form kept the ones taken back, and
  /// would have saved them.
  @Test func undoInTheFormTakesBackWhatWouldBeSaved() async throws {
    let at = try await titled()
    defer { at.close() }
    let editor = try await typed("Water cycle", at)
    while editor.undoManager?.canUndo == true, !at.box.stringValue.isEmpty { editor.undoManager?.undo() }
    #expect(at.box.stringValue.isEmpty)
    try await until { at.form.shown.title.isEmpty }
    #expect(at.box.stringValue.isEmpty)
  }

  /// The form answers what is typed a moment later. A letter gone before then stayed in it, and would have been saved.
  @Test func aLetterDeletedAtOnceIsNotSaved() async throws {
    let at = try await titled()
    defer { at.close() }
    // How long the form takes to be told, and to answer, differs: one of these falls between the two.
    for gap in [2, 8, 16, 32, 64] {
      var isDeleted = false
      while !isDeleted {
        let editor = try await typed("Water cycle", at)
        editor.insertText("s", replacementRange: editor.selectedRange())
        try await Task.sleep(for: .milliseconds(gap))
        isDeleted = at.box.currentEditor() === editor
        if isDeleted { editor.deleteBackward(nil) }
      }
      try await Task.sleep(for: .milliseconds(700))
      #expect(at.box.stringValue == "Water cycle", "\(gap) ms")
      #expect(at.form.shown.title == "Water cycle", "\(gap) ms")
    }
    try await everyLetterOfABurstIsSaved(at)
  }

  /// Letters as they come from an app that was busy: many at once. The last of them stayed in the box only.
  private func everyLetterOfABurstIsSaved(_ at: Titled) async throws {
    let boxes = at.window.contentView?.all(NSTextField.self) ?? []
    let title = try #require(boxes.firstIndex(of: at.box))
    func burst(_ words: String, in box: NSTextField, every gap: Int) async throws {
      at.window.makeFirstResponder(box)
      try await Task.sleep(for: .milliseconds(100))
      let editor = try #require(box.currentEditor() as? NSTextView)
      editor.insertText("", replacementRange: NSRange(location: 0, length: editor.string.utf16.count))
      for letter in words {
        editor.insertText(String(letter), replacementRange: editor.selectedRange())
        if gap > 0 { try await Task.sleep(for: .milliseconds(gap)) } else { await Task.yield() }
      }
    }
    for gap in [0, 1, 4, 12] {
      for (box, isTitle) in [(at.box, true), (boxes[title + 1], false)] {
        let words = "Test Work \(gap)"
        try await burst(words, in: box, every: gap)
        try await Task.sleep(for: .milliseconds(700))
        #expect(box.stringValue == words)
        #expect((isTitle ? at.form.shown.title : at.form.shown.description) == words, "\(gap) ms, title: \(isTitle)")
      }
    }
    // Create, as soon as the last letter is in.
    try await burst("Straight After", in: at.box, every: 1)
    try await QuizMakingTests.save(at.form, .create, isFirst: true)
    let kept = try await at.page.desk.door.engine.call(
      "JSON.stringify(getAssessments('\(at.form.classId.rawValue)').map(one => one.title).filter(one => one.startsWith('S')))"
    )
    #expect((kept as? String)?.contains("Straight After") == true, "\(String(describing: kept))")
  }

  /// The form is behind: it answers the last words once the teacher is back in the box, and the others before that.
  @Test(arguments: [["Lab", "Lab 1"], ["Lab", "Lab 1", "Lab"]])
  func aBoxComeBackToKeepsTheLastWordsTyped(_ all: [String]) async throws {
    let last = try #require(all.last)
    for _ in 0..<20 {
      guard let (shows, told) = try await comeBack(to: all, last) else { continue }
      #expect(shows == last)
      #expect(told == last)
      return
    }
    throw KeyboardGone()
  }

  /// What the box says after the last answer, and what the form was last told. Nil if another test's form had taken the
  /// keyboard by then: a box nobody is in takes the last answer whatever it did before.
  private func comeBack(to all: [String], _ last: String) async throws -> (shows: String, told: String?)? {
    let at = try await leftSlow(all)
    defer { at.close() }
    let (form, window, box) = (at.form, at.window, at.box)
    for words in all.dropLast() {
      form.saved = words
      try await Task.sleep(for: .milliseconds(300))
    }
    window.makeFirstResponder(box)
    try await Task.sleep(for: .milliseconds(300))
    form.saved = last
    try await Task.sleep(for: .milliseconds(300))
    guard box.currentEditor() != nil else { return nil }
    let shows = box.stringValue
    window.makeFirstResponder(nil)
    try await Task.sleep(for: .milliseconds(300))
    return (shows, form.told.last)
  }

  /// The form answers so quickly that only its last answer is seen. Something else then puts older words in the box, as a
  /// level put in before it does: they show, and are not written over.
  @Test func aBoxWaitsForNoAnswerItMissed() async throws {
    let at = try await leftSlow(["Lab", "Lab 1", "Lab"])
    defer { at.close() }
    let (form, window, box) = (at.form, at.window, at.box)
    form.saved = "Lab"
    form.isCaughtUp = true
    try await Task.sleep(for: .milliseconds(300))
    form.saved = "Lab 1"
    try await Task.sleep(for: .milliseconds(300))
    #expect(box.stringValue == "Lab 1")
    let told = form.told.count
    window.makeFirstResponder(box)
    window.makeFirstResponder(nil)
    try await Task.sleep(for: .milliseconds(300))
    #expect(form.told.count == told)
  }

  /// Each of these typed in a box and told, and the box left, with no answer yet.
  private func leftSlow(_ all: [String]) async throws -> LeftSlow {
    let form = SlowForm()
    let window = TestWindow(
      contentRect: NSRect(x: 0, y: 0, width: 400, height: 120), styleMask: .titled, backing: .buffered, defer: false)
    window.isReleasedWhenClosed = false
    window.contentViewController = NSHostingController(rootView: SlowBox(form: form))
    window.orderBack(nil)
    try await TypingTurn.take(window)
    try await until { window.contentView?.all(NSTextField.self).first != nil }
    let box = try #require(window.contentView?.all(NSTextField.self).first)
    window.makeFirstResponder(box)
    for words in all {
      let editor = try #require(box.currentEditor() as? NSTextView)
      editor.insertText(words, replacementRange: NSRange(location: 0, length: editor.string.utf16.count))
      try await until { form.told.last == words }
    }
    // Leaving tells the form once more, which hasn't answered.
    window.makeFirstResponder(nil)
    try await until { form.told.count == all.count + 1 }
    return LeftSlow(form: form, window: window, box: box)
  }

  @MainActor @Observable fileprivate final class SlowForm {
    var saved = ""
    @ObservationIgnored var told: [String] = []
    /// It has answered all it was told.
    @ObservationIgnored var isCaughtUp = false
    @ObservationIgnored let turns = FormTurns()
    init() {
      turns.last = Task { [weak self] in
        while self?.isCaughtUp == false { try? await Task.sleep(for: .milliseconds(10)) }
      }
    }
  }
  @MainActor private struct LeftSlow {
    let form: SlowForm
    let window: TestWindow
    let box: NSTextField

    func close() {
      TypingTurn.end(window)
      window.close()
    }
  }
  private struct SlowBox: View {
    let form: SlowForm
    var body: some View {
      FormText(label: "Title", saved: form.saved) { form.told.append($0) }.environment(\.formTurns, form.turns)
    }
  }

  @MainActor private struct Titled {
    let page: PageInWindow
    let window: NSWindow
    let form: NewAssessmentModel
    let box: NSTextField

    func empty() {
      window.makeFirstResponder(box)
      let editor = box.currentEditor() as? NSTextView
      editor?.insertText("", replacementRange: NSRange(location: 0, length: editor?.string.utf16.count ?? 0))
    }

    func close() { page.close() }
  }

  /// The words typed in an empty title, the form told, and the keyboard still there. The app has one editor for every box,
  /// so another test's form takes it as it opens, and the box's Undo with it: a teacher has one form at a time.
  private func typed(_ words: String, _ at: Titled) async throws -> NSTextView {
    for _ in 0..<20 {
      at.empty()
      at.window.makeFirstResponder(nil)
      try await until { at.form.shown.title.isEmpty }
      // A moment for the box to have the keyboard before it is typed in, as a teacher's hands give it.
      at.window.makeFirstResponder(at.box)
      try await Task.sleep(for: .milliseconds(100))
      guard let editor = at.box.currentEditor() as? NSTextView else { continue }
      editor.insertText(words, replacementRange: NSRange(location: 0, length: editor.string.utf16.count))
      try await until { at.form.shown.title == words }
      if at.box.currentEditor() === editor { return editor }
    }
    throw KeyboardGone()
  }
  private struct KeyboardGone: Error {}

  /// New Assessment over the Dashboard, its title found.
  private func titled() async throws -> Titled {
    let page = PageInWindow(try await PageInWindow.demoDesk(mac), at: .page(.dashboard))
    try await TypingTurn.take(page.spoken.window)
    page.desk.makeAssessment()
    try await until { page.desk.making != nil }
    var title: NSTextField?
    try await until {
      title = page.spoken.front.contentView?.all(NSTextField.self).first {
        ($0.placeholderAttributedString?.string ?? $0.placeholderString) == Rules.NewAssessmentLabels.titleExample
      }
      return title != nil
    }
    return Titled(page: page, window: page.spoken.front, form: try #require(page.desk.making), box: try #require(title))
  }
}
