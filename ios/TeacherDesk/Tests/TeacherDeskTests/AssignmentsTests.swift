import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.AssignmentsLabels

/// The Assignments page on the Mac, its first step: the class's work to look at (docs/plans/assignments-parity.md).
@MainActor
struct AssignmentsTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  @Test func thePageSaysWhatTheRulesGive() async throws {
    let page = try await PageInWindow.demo(mac, at: .page(.assignments))
    defer { page.close() }
    let list = try await page.workList()
    try await page.shows(try #require(list.folders.last).name)
    #expect(list.folders.count > 1 && list.folders.contains { !$0.cards.isEmpty })
    let said = page.spoken.words
    for folder in list.folders {
      #expect(said.contains(folder.name) && said.contains(folder.count))
      #expect(page.spoken.isOpen(folder.name) == folder.isOpen)
      for card in folder.cards where folder.isOpen {
        #expect(said.contains(card.title) && (card.dates.isEmpty || said.contains(card.dates)))
        for chip in card.chips + card.counts {
          let words = chip.spoken.isEmpty ? chip.name : chip.spoken
          #expect(said.contains(words), "\(words) of \(card.title)")
        }
      }
    }
    // Down the page in the rules' own order.
    let titles = list.folders.filter(\.isOpen).flatMap(\.cards).map(\.title)
    let tops = titles.compactMap { page.spoken.places[$0]?.maxY }
    #expect(tops.count == titles.count && tops == tops.sorted(by: >))
  }

  @Test func aCardOpensOnItsWordsAndItsOwnLink() async throws {
    let page = try await PageInWindow.demo(mac, at: .page(.assignments))
    defer { page.close() }
    let cards = try await page.workList().folders.filter(\.isOpen).flatMap(\.cards)
    let open = try await page.workList(open: cards.map(\.id)).folders.flatMap(\.cards)
    let card = try #require(open.first { !$0.isDraft && !$0.body.isEmpty && !$0.means.isEmpty })
    try await page.shows(card.title)
    let tall = try #require(page.spoken.places[card.title]?.height)
    #expect(!page.has(card.body) && !page.has(card.means) && !page.spoken.canPress(Labels.openInTodays))
    try await page.fold(card.title, open: true)
    try await page.shows(card.body)
    #expect(page.has(card.means))
    #expect(page.spoken.places[card.title]?.height == tall)
    try page.spoken.press(Labels.openInTodays)
    let course = try #require(page.desk.classId).rawValue
    #expect(page.opened == ["https://fullvision.ca/assignments?course=\(course)&open=\(card.id.rawValue)"])
    try await page.fold(card.title, open: false)
    #expect(!page.has(card.body))
  }

  // On the title, where the heading and VoiceOver's button are both under the pointer.
  @Test func aClickOnATitleCountsOnce() async throws {
    let page = try await PageInWindow.demo(mac, at: .page(.assignments))
    defer { page.close() }
    let folder = try #require(try await page.workList().folders.first { $0.isOpen && !$0.cards.isEmpty })
    let card = folder.cards[0].title
    try await page.shows(card)
    for (name, down, opens) in [(card, 22.0, true), (folder.name, 15.0, false)] {
      try page.click(name, down: down)
      try await until { page.spoken.isOpen(name) == opens }
      try await Task.sleep(for: .milliseconds(300))
      #expect(page.spoken.isOpen(name) == opens)
    }
  }

  // This Mac has the class from last time, and the server hasn't said whether it still has none.
  @Test func aClassStillBeingCheckedCountsNothing() async throws {
    try serve([], modules: ["Unit 1"])
    let before = PageInWindow(try await mac.signedIn(), at: .page(.assignments))
    try await before.shows("Unit 1")
    try await until { mac.kept.contains { mac.store.get($0)?.contains("Unit 1") == true } }
    before.close()
    mac.server.hold("get_class_bundle")
    let page = PageInWindow(try mac.desk(), at: .page(.assignments))
    defer { page.close() }
    try await page.shows(Labels.checking)
    #expect(page.has("Unit 1") && !page.has("0 Assignments") && !page.has("No Assessments Yet"))
    mac.server.letGo("get_class_bundle")
    try await page.shows("No Assessments Yet")
    #expect(page.has("0 Assignments") && !page.has(Labels.checking))
  }

  @Test func aClosedFolderIsStillClosedOnTheWayBack() async throws {
    let page = try await PageInWindow.demo(mac, at: .page(.assignments))
    defer { page.close() }
    let folder = try #require(try await page.workList().folders.first { $0.isOpen && !$0.cards.isEmpty })
    let card = folder.cards[0]
    try await page.shows(card.title)
    try await page.fold(card.title, open: true)
    // Closing it closes the card open in it, so nothing holds it open.
    try await page.fold(folder.name, open: false)
    #expect(!page.has(card.title))
    page.desk.place = .page(.dashboard)
    try await until { page.spoken.isOpen(folder.name) == nil }
    page.desk.place = .page(.assignments)
    try await until { page.spoken.isOpen(folder.name) == false }
    try await page.fold(folder.name, open: true)
    #expect(page.spoken.isOpen(card.title) == false)
  }

  // Closed on another computer, it stays open here until its card is closed.
  @Test func anOpenCardKeepsItsFolderOpen() async throws {
    let page = try await PageInWindow.demo(mac, at: .page(.assignments))
    defer { page.close() }
    let folder = try #require(try await page.workList().folders.first { $0.isOpen && $0.cards.count > 1 })
    let card = folder.cards[0]
    try await page.shows(card.title)
    try await page.fold(card.title, open: true)
    try await page.desk.door.keepFolderClosed(try #require(page.desk.classId), key: folder.key, isClosed: true)
    try await page.fold(folder.cards[1].title, open: true)
    #expect(page.spoken.isOpen(folder.name) == true)
    try await page.fold(folder.cards[1].title, open: false)
    try page.spoken.press(card.title)
    try await until { page.spoken.isOpen(folder.name) == false }
  }

  @Test func twoQuickPressesBothCount() async throws {
    let page = try await PageInWindow.demo(mac, at: .page(.assignments))
    defer { page.close() }
    let folder = try #require(try await page.workList().folders.first { $0.isOpen && $0.cards.count > 1 })
    let (first, second) = (folder.cards[0].title, folder.cards[1].title)
    try await page.shows(second)
    try page.spoken.press(first)
    try page.spoken.press(second)
    try await until { page.spoken.isOpen(first) == true && page.spoken.isOpen(second) == true }
    // Closed, then open again: the second press is not a second closing.
    try page.spoken.press(folder.name)
    try page.spoken.press(folder.name)
    try await until { page.spoken.isOpen(first) == false && page.spoken.isOpen(second) == false }
    #expect(page.spoken.isOpen(folder.name) == true)
  }

  // Made on this Mac a moment ago, it has an id of its own until the server answers.
  @Test func anOpenCardStaysOpenWhenTheServerNamesItsWork() async throws {
    let page = try await PageInWindow.demo(mac, at: .page(.assignments))
    defer { page.close() }
    let card = try #require(try await page.workList().folders.first { $0.isOpen && !$0.cards.isEmpty }?.cards[0])
    try await page.shows(card.title)
    try await page.fold(card.title, open: true)
    let (course, named) = (try #require(page.desk.classId).rawValue, "e2e00000-0000-4000-8000-000000000009")
    _ = try await page.desk.door.engine.call("_rekey('\(course)', 'assessment', '\(card.id.rawValue)', '\(named)')")
    try await until { try await page.workList().folders.flatMap(\.cards).contains { $0.id.rawValue == named } }
    try await until {
      try page.spoken.press(Labels.openInTodays)
      return page.opened.last?.hasSuffix("open=\(named)") == true
    }
    #expect(page.spoken.isOpen(card.title) == true && page.spoken.hasKeyboard.contains(card.title))
    try await page.fold(card.title, open: false)
  }

  @Test func theKeyboardGoesDownTheHeadingsAndOpensThem() async throws {
    let page = try await PageInWindow.demo(mac, at: .page(.assignments))
    defer { page.close() }
    let folder = try #require(try await page.workList().folders.first)
    try #require(folder.isOpen && !folder.cards.isEmpty)
    try await page.shows(folder.cards[0].title)
    // The page leaves the keyboard where the teacher has it. Tab brings it in.
    #expect(!page.spoken.hasKeyboard.contains(folder.name))
    try await until {
      if !page.spoken.hasKeyboard.contains(folder.name) { try page.spoken.key("\t", 48) }
      return page.spoken.hasKeyboard.contains(folder.name)
    }
    try page.spoken.key("\u{F701}", 125)
    try await until { page.spoken.hasKeyboard.contains(folder.cards[0].title) }
    try page.spoken.key("\r", 36)
    try await until { page.spoken.isOpen(folder.cards[0].title) == true }
    try page.spoken.key(" ", 49)
    try await until { page.spoken.isOpen(folder.cards[0].title) == false }
    try page.spoken.key("\u{F700}", 126)
    try await until { page.spoken.hasKeyboard.contains(folder.name) }
    try page.spoken.key("\r", 36)
    try await until { page.spoken.isOpen(folder.name) == false }
  }

  // Not called empty until it is known to be, and then it offers to make the first.
  @Test func aClassThatDidNotLoadCanBeTriedAgainAndOneWithNoneSaysSo() async throws {
    try serve([])
    mac.server.refuse("get_class_bundle", 500, #"{"message":"Failed to fetch"}"#)
    let page = PageInWindow(try await mac.signedIn(), at: .page(.assignments))
    defer { page.close() }
    try await page.shows("Assignments Didn’t Load")
    #expect(!page.has("No Assessments Yet"))
    #expect(!page.spoken.canPress("+ \(Labels.newAssessment)"))
    mac.server.allow("get_class_bundle")
    try page.spoken.press(Shared.tryAgain)
    try await page.shows("No Assessments Yet")
    let list = try await page.workList()
    #expect(page.has(try #require(list.empty).hint) && !page.spoken.canPress(Shared.tryAgain))
    #expect(page.spoken.canPress("+ \(Labels.newQuiz)") == list.mayMakeQuiz)
    try page.spoken.press("+ \(Labels.newAssessment)")
    let course = try #require(page.desk.classId).rawValue
    #expect(page.opened == ["https://fullvision.ca/assignments?course=\(course)&new=1"])
  }

  @Test func anotherClassShowsNothingOfTheLastAndIsNotCalledEmptyOnItsWay() async throws {
    let page = try await signedIn(["Only in the First"], hasOther: true)
    defer { page.close() }
    try await page.shows("Only in the First")
    try serve(["Only in the Second"], hasOther: true)
    mac.server.hold("get_class_bundle")
    let next = try #require(page.desk.classes.map(\.id).first { $0 != page.desk.classId })
    let opening = Task { await page.desk.openClass(next) }
    try await until { page.desk.classId == next && !page.has("Only in the First") }
    #expect(!page.has("No Assessments Yet"))
    // What is being typed in Search Students goes on there as the work comes.
    try await TypingTurn.take(page.spoken.window)
    defer { TypingTurn.end(page.spoken.window) }
    page.spoken.window.makeFirstResponder(try #require(page.search))
    try page.spoken.key("a", 0)
    mac.server.letGo("get_class_bundle")
    await opening.value
    try await page.shows("Only in the Second")
    #expect(!page.has("Only in the First"))
    try page.spoken.key(" ", 49)
    try page.spoken.key("b", 11)
    #expect(page.search?.stringValue == "a b" && page.spoken.isOpen("Only in the Second") == false)
    // Offline, what this Mac has is still there to open.
    mac.goOffline()
    try await until { page.desk.isOffline }
    try await page.fold("Only in the Second", open: true)
    #expect(page.spoken.canPress(Labels.openInTodays))
  }

  /// Prints how long the page's largest takes, 60 pieces for 30 students. It checks no speed, so it runs only when asked,
  /// with the pictures.
  @Test(.enabled(if: GradebookPictures.folder != nil)) func timesAFullClass() async throws {
    let page = try await signedIn((1...60).map { "Piece \($0)" }, students: 30)
    defer { page.close() }
    try await page.shows("Piece 60")
    page.desk.place = .page(.bulletins)
    try await until { !page.has("Piece 60") }
    let clock = ContinuousClock()
    let shown = try await clock.measure {
      page.desk.place = .page(.assignments)
      try await until { page.spoken.isOpen("Piece 60") != nil }
    }
    let opened = try await clock.measure { try await page.fold("Piece 30", open: true) }
    print("Assignments, 60 pieces: shown in \(shown), a card opened in \(opened)")
  }

  private func signedIn(_ titles: [String], students: Int? = nil, hasOther: Bool = false) async throws
    -> PageInWindow
  {
    try serve(titles, students: students, hasOther: hasOther)
    return PageInWindow(try await mac.signedIn(), at: .page(.assignments))
  }

  /// The stand-in server's class with this work in no module, each piece scored for every student.
  private func serve(
    _ titles: [String], modules: [String] = [], students: Int? = nil, hasOther: Bool = false
  ) throws {
    var one = try OneClassChanged()
    let (work, people) = (try #require(one.list("assessments").first), one.list("students"))
    func id(_ group: Int, _ index: Int) -> String { String(format: "0a%06d-0000-4000-8000-%012d", group, index) }
    one.book["assessments"] = titles.enumerated().map { index, title in
      work.merging(["id": id(1, index), "title": title, "display_order": index]) { $1 }
    }
    let count = students ?? people.count
    one.book["students"] = (0..<count).map { index in
      index < people.count
        ? people[index] : people[0].merging(["id": id(2, index), "enrollment_id": id(3, index)]) { $1 }
    }
    one.book["modules"] = modules.enumerated().map { ["id": id(4, $0), "name": $1, "color": "#6366f1"] }
    one.book["tag_rows"] = [Any]()
    one.book["score_rows"] = (0..<count).flatMap { student in
      titles.indices.map { [student, $0, 3, NSNull(), ""] as [Any] }
    }
    one.serve(mac, others: hasOther ? [one.another(2, "Another Class")] : [])
  }
}

/// What the tests of Assignments ask of its window.
extension PageInWindow {
  /// What the rules say of the open class's work now, with these cards open.
  func workList(open: [Door.AssessmentId] = []) async throws -> Rules.WorkList {
    try await desk.door.rules.readWorkList(
      try #require(desk.classId), asked: Rules.WorkAsked(open: open, isUngroupedShown: false))
  }

  var search: NSTextField? {
    spoken.window.contentView?.all(NSTextField.self).first { $0.placeholderString == "Search Students" }
  }

  /// Clicks a heading's title, so far down from its top, with the mouse.
  func click(_ name: String, down: CGFloat) throws {
    let (window, box) = (spoken.window, try #require(spoken.places[name]))
    let at = window.convertPoint(fromScreen: NSPoint(x: box.minX + 60, y: box.maxY - down))
    for type in [NSEvent.EventType.leftMouseDown, .leftMouseUp] {
      window.sendEvent(
        try #require(
          NSEvent.mouseEvent(
            with: type, location: at, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime,
            windowNumber: window.windowNumber, context: nil, eventNumber: 0, clickCount: 1, pressure: 1)))
    }
  }

  /// Presses a folder's or a card's heading, and waits for it to be open or closed.
  func fold(_ name: String, open: Bool) async throws {
    try spoken.press(name)
    try await until { spoken.isOpen(name) == open }
  }
}
