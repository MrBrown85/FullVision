import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.AssignmentsLabels

/// The Assignments page on the Mac: the class's work, and what opens in it (docs/plans/assignments-parity.md). One at a
/// time: each reads its whole window as VoiceOver would, and would hold up what another is timing.
@MainActor @Suite(.serialized)
struct AssignmentsTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  @Test func thePageSaysWhatTheRulesGive() async throws {
    let page = try await PageInWindow.demo(mac, at: .page(.assignments))
    defer { page.close() }
    try await page.shows(try #require(try await page.workList().folders.last).name)
    // The sample class makes a group of two students a moment after it opens.
    try await page.shows("Group")
    let list = try await page.workList()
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

  @Test func aCardOpensOnItsWordsAndItsStudents() async throws {
    let page = try await signedIn(["Lab 1"], students: 2)
    defer { page.close() }
    try await page.shows("Lab 1")
    let card = try #require(try await page.workList().cards.first)
    let open = try #require(try await page.workList(open: [card.id]).cards.first)
    #expect(!open.means.isEmpty && !page.spoken.words.contains(open.means))
    try await page.fold("Lab 1", open: true)
    try await until { page.spoken.words.contains(open.means) }
    let blocks = try await page.block(of: open)
    #expect(blocks.count == 2)
    for block in blocks { try await page.shows(block.name) }
    try await page.fold("Lab 1", open: false)
    #expect(!page.spoken.words.contains(open.means))
  }

  // On the title, VoiceOver's button is over the heading. The pointer goes through it, or one click would fold it and
  // unfold it again. A click made in a test never reaches the heading's own tap, so what is under the pointer is asked.
  @Test func aPressOnATitleCountsOnce() async throws {
    let page = try await signedIn(["Lab 1"], modules: ["Unit 1"], students: 2)
    defer { page.close() }
    try await page.shows("Lab 1")
    for (name, opens) in [("Lab 1", true), ("Unit 1", false)] {
      #expect(try !(page.under(name, across: 60, down: 20) is FoldButton.Button))
      try page.spoken.press(name)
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
    let page = try await signedIn(["Lab 1", "Lab 2"], modules: ["Unit 1"], students: 2)
    defer { page.close() }
    try await page.shows("Lab 2")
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
    let page = try await signedIn(["Lab 1", "Lab 2"], modules: ["Unit 1"], students: 2)
    defer { page.close() }
    try await page.shows("Lab 2")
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
    let page = try await signedIn(["Lab 1", "Lab 2"], modules: ["Unit 1"], students: 2)
    defer { page.close() }
    try await page.shows("Lab 2")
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
    #expect(page.spoken.isOpen(card.title) == true)
    try await until { page.spoken.hasKeyboard.contains(card.title) }
    try await page.fold(card.title, open: false)
  }

  @Test func theKeyboardGoesDownTheHeadingsAndOpensThem() async throws {
    let page = try await signedIn(["Lab 1", "Lab 2"], modules: ["Unit 1"], students: 2)
    defer { page.close() }
    try await page.shows("Lab 2")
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
    #expect(!page.spoken.canPress("+ \(Labels.makeAssessment)"))
    mac.server.allow("get_class_bundle")
    try page.spoken.press(Shared.tryAgain)
    try await page.shows("No Assessments Yet")
    let list = try await page.workList()
    #expect(page.has(try #require(list.empty).hint) && !page.spoken.canPress(Shared.tryAgain))
    #expect(page.spoken.canPress("+ \(Labels.quiz)") == list.mayMakeQuiz)
    try page.spoken.press("+ \(Labels.makeAssessment)")
    try await until { page.desk.making != nil }
    #expect(page.desk.making?.classId == page.desk.classId)
  }

  @Test func anotherClassShowsNothingOfTheLastAndIsNotCalledEmptyOnItsWay() async throws {
    let page = try await signedIn(["Only in the First"], hasOther: true)
    defer { page.close() }
    try await page.shows("Only in the First")
    try serve(["Only in the Second"], hasOther: true)
    mac.server.hold("get_class_bundle")
    let next = try #require(page.desk.classes.map(\.id).first { $0 != page.desk.classId })
    // The class on screen stays until the next is ready (Colin, Dec 24 2026): never one's work under the other's name.
    let asked = mac.server.count("get_class_bundle")
    let opening = Task { await page.desk.openClass(next) }
    try await until { mac.server.count("get_class_bundle") > asked }
    #expect(page.desk.classId != next && page.has("Only in the First") && !page.has("No Assessments Yet"))
    mac.server.letGo("get_class_bundle")
    // On every look until the new work shows. A look can come before the page is drawn again, so it is looked at twice.
    var isUnderTheNext = false
    try await until {
      if page.desk.classId == next, page.has("Only in the First") {
        try await Task.sleep(for: .milliseconds(20))
        isUnderTheNext = isUnderTheNext || page.has("Only in the First")
      }
      return page.has("Only in the Second")
    }
    await opening.value
    #expect(!isUnderTheNext && page.desk.classId == next && !page.has("No Assessments Yet"))
    // What is typed in Search Students stays there, and a space opens no card.
    try await TypingTurn.take(page.spoken.window)
    defer { TypingTurn.end(page.spoken.window) }
    page.spoken.window.makeFirstResponder(try #require(page.search))
    try page.spoken.key("a", 0)
    try await page.shows("Only in the Second")
    #expect(!page.has("Only in the First"))
    try page.spoken.key(" ", 49)
    try page.spoken.key("b", 11)
    #expect(page.search?.stringValue == "a b" && page.spoken.isOpen("Only in the Second") == false)
    // Offline, what this Mac has is still there to open.
    mac.goOffline()
    try await until { page.desk.isOffline }
    try await page.fold("Only in the Second", open: true)
    try await page.shows("Overall comment")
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

  private func signedIn(
    _ titles: [String], modules: [String] = [], students: Int? = nil, hasOther: Bool = false
  ) async throws -> PageInWindow {
    try serve(titles, modules: modules, students: students, hasOther: hasOther)
    return PageInWindow(try await mac.signedIn(), at: .page(.assignments))
  }

  /// The stand-in server's class with this work, in the first module when there is one, each piece scored for every student.
  private func serve(
    _ titles: [String], modules: [String] = [], students: Int? = nil, hasOther: Bool = false
  ) throws {
    var one = try OneClassChanged()
    let (work, people) = (try #require(one.list("assessments").first), one.list("students"))
    func id(_ group: Int, _ index: Int) -> String { String(format: "0a%06d-0000-4000-8000-%012d", group, index) }
    one.book["assessments"] = titles.enumerated().map { index, title in
      let module: Any = modules.isEmpty ? NSNull() : id(4, 0)
      return work.merging(["id": id(1, index), "title": title, "display_order": index, "module_id": module]) { $1 }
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

extension Rules.WorkList {
  /// Every card, in its folder or in none.
  fileprivate var cards: [Rules.WorkCard] { folders.flatMap(\.cards) + loose }
}

/// What the tests of Assignments ask of its window.
extension PageInWindow {
  /// What the rules say of the open class's work now, with these cards open.
  func workList(open: [Door.AssessmentId] = []) async throws -> Rules.WorkList {
    try await desk.door.rules.readWorkList(
      try #require(desk.classId), asked: asking(open))
  }

  private func asking(_ open: [Door.AssessmentId]) -> Rules.WorkAsked {
    var asked = Rules.WorkAsked.nothing
    asked.open = open
    return asked
  }

  /// A card's blocks now, as the rules give them.
  func block(of card: Rules.WorkCard) async throws -> [Rules.WorkBlock] {
    let open = try await desk.door.rules.readOpenCard(
      try #require(desk.classId), assessmentId: card.id, asked: asking([card.id]), shown: nil)
    return try #require(open).blocks
  }

  var search: NSTextField? {
    spoken.window.contentView?.all(NSTextField.self).first { $0.placeholderString == "Search Students" }
  }

  /// The view under the pointer, so far across a heading from its left and down from its top.
  func under(_ name: String, across: CGFloat, down: CGFloat) throws -> NSView? {
    let (window, box) = (spoken.window, try #require(spoken.places[name]))
    let at = window.convertPoint(fromScreen: NSPoint(x: box.minX + across, y: box.maxY - down))
    let view = try #require(window.contentView)
    return view.hitTest(view.superview?.convert(at, from: nil) ?? at)
  }

  /// Presses a folder's or a card's heading, and waits for it to be open or closed.
  func fold(_ name: String, open: Bool) async throws {
    try spoken.press(name)
    try await until { spoken.isOpen(name) == open }
  }
}
