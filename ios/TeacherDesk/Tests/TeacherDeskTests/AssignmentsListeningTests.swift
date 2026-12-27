import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.AssignmentsLabels

/// Listen to All, on the sample class's card with two students' recordings still to grade (shared/seed-recordings.ts).
@MainActor @Suite(.inTime, .serialized)
struct AssignmentsListeningTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  @Test("Listen to All plays the recording of the student it names, and one read too late is not put on")
  func playsWhoItNames() async throws {
    let (page, deck) = try await PageInWindow.listening(try await PageInWindow.demoDesk(mac))
    defer { page.close() }
    let reels = try #require(deck.all?.reels)
    try #require(reels.count == 2)
    let students = try await page.desk.door.readStudents(reels[0].cell.classId, order: .lastName)
    let sound = { (reel: CardDeck.Reel) in await deck.page?.file(reel.sound.parts[0].id.rawValue) }
    for (place, reel) in reels.enumerated() {
      let name = try #require(students.first { $0.id == reel.cell.studentId }).name
      try await until { page.listenBar.contains(name) && page.listenBar.contains("\(place + 1) of 2") }
      try await until { await sound(reel) != nil }
      #expect(await sound(reels[1 - place]) == nil)
      if place == 0 {
        try page.spoken.press(Labels.nextOne)
        deck.pause()
      }
    }
    let player = try #require(deck.page)
    #expect(await !player.open(reels[0].cell, isFirst: false, page.desk.door, isWanted: { false }))
    #expect(await sound(reels[0]) == nil)
  }
}

extension PageInWindow {
  /// Assignments with that card open and Listen to All pressed, then paused before it is heard.
  static func listening(_ desk: Desk, look: NSAppearance.Name = .aqua) async throws -> (PageInWindow, CardDeck) {
    let classId = Door.ClassId(rawValue: "sci8")
    desk.workLink = WorkLink(classId: classId, open: Door.AssessmentId(rawValue: "sci8a22"))
    let model = AssignmentsModel(desk, classId)
    let page = PageInWindow(desk, showing: AssignmentsPage(model: model), look: look)
    try await until { page.spoken.canPress(Labels.listenToAll) }
    try page.spoken.press(Labels.listenToAll)
    try await until { model.deck.all != nil }
    model.deck.pause()
    return (page, model.deck)
  }

  /// The words in the bar over the page.
  var listenBar: [String] {
    let bar = spoken.parts(of: spoken.front).first {
      SpokenWindow.asked($0, "accessibilityLabel") as? String == Labels.listenToAll
        && SpokenWindow.asked($0, "accessibilityRole") as? String != "AXButton"
    }
    return bar.map(spoken.parts(of:))?.flatMap { part in
      ["accessibilityLabel", "accessibilityValue"].compactMap { SpokenWindow.asked(part, $0) as? String }
    } ?? []
  }
}
