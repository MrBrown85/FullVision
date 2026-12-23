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
    let page = try await AssignmentsInWindow.demo(mac)
    defer { page.close() }
    let list = try await page.rules()
    try await page.shows(try #require(list.folders.last).name)
    #expect(list.folders.count > 1 && list.folders.contains { !$0.cards.isEmpty })
    let said = page.spoken.words
    for folder in list.folders {
      #expect(said.contains(folder.name) && said.contains(folder.count))
      #expect(page.spoken.isOpen(folder.name) == folder.isOpen)
      for card in folder.cards where folder.isOpen {
        #expect(said.contains(card.title) && (card.dates.isEmpty || said.contains(card.dates)))
        for chip in card.chips + card.counts {
          let words = chip.tip.isEmpty ? chip.name : "\(chip.name), \(chip.about): \(chip.tip)"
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
    let page = try await AssignmentsInWindow.demo(mac)
    defer { page.close() }
    let cards = try await page.rules().folders.filter(\.isOpen).flatMap(\.cards)
    let open = try await page.rules(open: cards.map(\.id)).folders.flatMap(\.cards)
    let card = try #require(open.first { !$0.isDraft && !$0.body.isEmpty })
    try await page.shows(card.title)
    let tall = try #require(page.spoken.places[card.title]?.height)
    #expect(!page.has(card.body) && !page.spoken.canPress(Labels.openInTodays))
    try await page.fold(card.title, open: true)
    try await page.shows(card.body)
    #expect(page.spoken.places[card.title]?.height == tall)
    try page.spoken.press(Labels.openInTodays)
    let course = try #require(page.desk.classId).rawValue
    #expect(page.opened == ["https://fullvision.ca/assignments?course=\(course)&open=\(card.id.rawValue)"])
    try await page.fold(card.title, open: false)
    #expect(!page.has(card.body))
  }

  @Test func aClosedFolderIsStillClosedOnTheWayBack() async throws {
    let page = try await AssignmentsInWindow.demo(mac)
    defer { page.close() }
    let folder = try #require(try await page.rules().folders.first { $0.isOpen && !$0.cards.isEmpty })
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
    let page = try await AssignmentsInWindow.demo(mac)
    defer { page.close() }
    let folder = try #require(try await page.rules().folders.first { $0.isOpen && $0.cards.count > 1 })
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
    let page = try await AssignmentsInWindow.demo(mac)
    defer { page.close() }
    let folder = try #require(try await page.rules().folders.first { $0.isOpen && $0.cards.count > 1 })
    try await page.shows(folder.cards[1].title)
    let model = AssignmentsModel(page.desk, try #require(page.desk.classId))
    await model.read()
    func now() -> Rules.WorkFolder? { model.shown?.folders.first { $0.key == folder.key } }
    model.press(folder.cards[0])
    model.press(folder.cards[1])
    try await until { now()?.cards.filter(\.isOpen).count == 2 }
    // Closed, then open again: the second press is not a second closing.
    model.press(folder)
    model.press(folder)
    try await until { now()?.isOpen == true && now()?.cards.contains(where: \.isOpen) == false }
  }

  @Test func theKeyboardGoesDownTheHeadingsAndOpensThem() async throws {
    let page = try await AssignmentsInWindow.demo(mac)
    defer { page.close() }
    let folder = try #require(try await page.rules().folders.first)
    try #require(folder.isOpen && !folder.cards.isEmpty)
    try await page.shows(folder.cards[0].title)
    try await until { page.spoken.hasKeyboard.contains(folder.name) }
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

  @Test func aClassWithNoneOffersToMakeTheFirst() async throws {
    let page = try await signedIn([])
    defer { page.close() }
    let empty = try #require(try await page.rules().empty)
    try await page.shows(empty.title)
    #expect(page.has(empty.hint) && !page.spoken.canPress(Shared.tryAgain))
    try page.spoken.press("+ \(Labels.newAssessment)")
    let course = try #require(page.desk.classId).rawValue
    #expect(page.opened == ["https://fullvision.ca/assignments?course=\(course)&new=1"])
    #expect(page.spoken.canPress("+ \(Labels.newQuiz)") == (try await page.rules().mayMakeQuiz))
  }

  @Test func aClassThatDidNotLoadIsNeverCalledEmptyAndCanBeTriedAgain() async throws {
    try serve(["Here at Last"])
    mac.server.refuse("get_class_bundle", 500, #"{"message":"Failed to fetch"}"#)
    let page = AssignmentsInWindow(try await mac.signedIn())
    defer { page.close() }
    try await page.shows("Assignments Didn’t Load")
    #expect(!page.has("No Assessments Yet"))
    mac.server.allow("get_class_bundle")
    try page.spoken.press(Shared.tryAgain)
    try await page.shows("Here at Last")
    #expect(!page.has("Didn’t Load"))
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
    mac.server.letGo("get_class_bundle")
    await opening.value
    try await page.shows("Only in the Second")
    #expect(!page.has("Only in the First"))
  }

  @Test func offlineItShowsWhatThisMacHas() async throws {
    let page = try await signedIn(["Kept on This Mac"])
    defer { page.close() }
    try await page.shows("Kept on This Mac")
    mac.goOffline()
    try await until { page.desk.isOffline }
    try await page.fold("Kept on This Mac", open: true)
    #expect(page.spoken.canPress(Labels.openInTodays))
  }

  /// 60 pieces for 30 students, the page's largest: opened, then one card opened on it.
  @Test func aFullClassIsQuick() async throws {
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
    #expect(shown < .seconds(2) && opened < .seconds(1))
  }

  private func signedIn(_ titles: [String], students: Int? = nil, hasOther: Bool = false) async throws
    -> AssignmentsInWindow
  {
    try serve(titles, students: students, hasOther: hasOther)
    return AssignmentsInWindow(try await mac.signedIn())
  }

  /// The stand-in server's class with this work in no module, each piece scored for every student.
  private func serve(_ titles: [String], students: Int? = nil, hasOther: Bool = false) throws {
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
    one.book["tag_rows"] = [Any]()
    one.book["score_rows"] = (0..<count).flatMap { student in
      titles.indices.map { [student, $0, 3, NSNull(), ""] as [Any] }
    }
    one.serve(mac, others: hasOther ? [one.another(2, "Another Class")] : [])
  }
}
