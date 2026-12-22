import AppKit
import SwiftUI
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The open app on Demo Mode's class, with the door as the app packs it (ios/test-mac.sh builds it first).
@MainActor
struct DeskTests {
  private static let pack = URL(filePath: #filePath).appending(path: "../../../../build/door-pack").standardizedFileURL
  private let store = Store(url: .temporaryDirectory.appending(path: "\(UUID().uuidString)/store.sqlite"))!

  private func opened() async throws -> (Desk, Door.ClassId) {
    let desk = Desk(store: store, resources: try #require(Bundle(path: Self.pack.path)))
    await desk.open()
    #expect(desk.phase == .open)
    return (desk, try #require(desk.classId))
  }

  /// Waits for what the one signal brings, up to five seconds.
  private func until(_ isSo: () async throws -> Bool) async throws {
    for _ in 0..<250 where try await !isSo() { try await Task.sleep(for: .milliseconds(20)) }
    #expect(try await isSo())
  }

  @Test func opensOnTheSampleClassAndAgainWithWhatWasChosen() async throws {
    let (desk, classId) = try await opened()
    #expect(desk.classes.map(\.id).contains(classId))
    #expect(!desk.isLocked)
    let first = try await Sidebar.Roster(desk.door, classId)
    #expect(first.rows.count == 27)
    #expect(first.rows.contains { !$0.badges.isEmpty })
    let before = desk.version
    try await desk.door.setRosterOrder(classId, order: .firstName)
    await desk.keepList(open: false)
    try await until { desk.version > before }

    let (again, sameClass) = try await opened()
    #expect(sameClass == classId)
    #expect(try await Sidebar.Roster(again.door, classId).order == .firstName)
    #expect(!again.isListOpen)
  }

  @Test func aWindowOpenedAgainIsWhereItWas() async throws {
    let (desk, _) = try await opened()
    desk.place = .page(.gradebook)
    let before = desk.version
    await desk.open()
    #expect(desk.phase == .open)
    #expect(desk.version == before)
    #expect(desk.place == .page(.gradebook))
  }

  @Test func searchLooksAtEveryPartOfAName() async throws {
    let (desk, classId) = try await opened()
    let roster = try await Sidebar.Roster(desk.door, classId)
    let one = try #require(roster.rows.first).student
    #expect(roster.found("  \(one.firstName.uppercased()) ").contains { $0.id == one.id })
    #expect(roster.found("\(one.firstName) \(one.lastName)").map(\.id) == [one.id])
    #expect(roster.found("zzzz").isEmpty)
    #expect(roster.found(" ").count == 27)
  }

  @Test func resettingDemoModeBringsTheClassBack() async throws {
    let (desk, classId) = try await opened()
    let one = try #require(try await desk.door.readRoster(classId).first)
    let piece = try #require(try await desk.door.readAssessments(classId).first)
    let cell = Door.Cell(classId: classId, studentId: one.id, assessmentId: piece.id)
    #expect(try await desk.door.setComment(cell, comment: "Mine").saved)
    desk.place = .student(one.id)
    await desk.resetDemo()
    #expect(desk.place == .page(.dashboard))
    #expect(desk.classId == classId)
    #expect(try await desk.door.readMark(cell).comment != "Mine")
  }

  @Test func aClassThatCannotOpenSaysSo() async {
    let desk = Desk(store: store, resources: Bundle(for: NSString.self))
    await desk.open()
    #expect(desk.phase == .failed)
  }

  /// A page hidden behind the toolbar's » is a page a teacher can't find.
  @Test(arguments: [DeskWindow.narrowest, PageSwitcher.room - 1, PageSwitcher.room]) func everyToolbarItemFits(
    _ width: CGFloat
  ) async throws {
    let (desk, _) = try await opened()
    let window = NSWindow(
      contentRect: .zero, styleMask: [.titled, .resizable, .fullSizeContentView], backing: .buffered, defer: false)
    window.isReleasedWhenClosed = false
    window.toolbarStyle = .unified
    let screen = NSHostingController(rootView: DeskWindow(desk: desk))
    screen.sizingOptions = []
    window.contentViewController = screen
    window.setContentSize(NSSize(width: width, height: 800))
    window.orderBack(nil)
    defer { window.close() }
    try await until { (window.toolbar?.items.count ?? 0) >= 5 && desk.phase == .open }
    try await Task.sleep(for: .milliseconds(300))
    let toolbar = try #require(window.toolbar)
    let parts = toolbar.items.compactMap(\.view)
    #expect(parts.count == 6)
    #expect(parts.allSatisfy { $0.frame.width > 0 && $0.convert($0.bounds, to: nil).maxX <= width })
  }
}
