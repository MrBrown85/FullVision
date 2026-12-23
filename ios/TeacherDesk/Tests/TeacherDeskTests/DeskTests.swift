import AppKit
import SwiftUI
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The open app on Demo Mode's class, with the door as the app packs it (ios/test-mac.sh builds it first).
@MainActor
struct DeskTests {
  private let mac: OneMac

  init() throws { mac = try OneMac() }

  private func opened() async throws -> (Desk, Door.ClassId) {
    let desk = try mac.desk()
    await desk.open()
    if desk.phase == .signIn { await desk.startDemo() }
    #expect(desk.phase == .open)
    return (desk, try #require(desk.classId))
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
    // H9: Demo Mode sends nothing to an account.
    #expect(mac.server.requests.isEmpty && mac.server.lines.isEmpty)
  }

  @Test func aClassThatCannotOpenSaysSo() async throws {
    let desk = try mac.desk(resources: Bundle(for: NSString.self))
    await desk.open()
    await desk.startDemo()
    #expect(desk.phase == .failed)
  }

  /// A page hidden behind the toolbar's » is a page a teacher can't find. H4: only Demo Mode has its button.
  @Test(arguments: [DeskWindow.narrowest, PageSwitcher.room - 1, PageSwitcher.room], [true, false])
  func everyToolbarItemFits(_ width: CGFloat, isDemo: Bool) async throws {
    let desk: Desk
    if isDemo { (desk, _) = try await opened() } else { desk = try await mac.signedIn() }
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
    try await until { (window.toolbar?.items.count ?? 0) >= 4 && desk.phase == .open }
    try await Task.sleep(for: .milliseconds(300))
    let toolbar = try #require(window.toolbar)
    let parts = toolbar.items.compactMap(\.view)
    #expect(parts.count == (isDemo ? 6 : 5))
    #expect(parts.allSatisfy { $0.frame.width > 0 && $0.convert($0.bounds, to: nil).maxX <= width })
  }

  /// Each change asks for a look at the open class, and on a busy Mac an early one came back last and closed it.
  @Test func aReadThatComesBackAfterANewerOneIsDropped() {
    var reads = ReadOrder()
    let (early, late) = (reads.start(), reads.start())
    let stands = [reads.take(late), reads.take(early)]
    #expect(stands == [true, false])
    // In the order they started, both stand.
    let (first, second) = (reads.start(), reads.start())
    let inOrder = [reads.take(first), reads.take(second)]
    #expect(inOrder == [true, true])
  }
}
