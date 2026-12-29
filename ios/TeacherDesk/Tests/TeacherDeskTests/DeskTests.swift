import AppKit
import SwiftUI
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The open app on Demo Mode's class, with the door as the app packs it (ios/test-mac.sh builds it first).
@MainActor @Suite(.inTime)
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
    let before = desk.version
    try await desk.door.setRosterOrder(classId, order: .firstName)
    await desk.keepList(open: false)
    try await until { desk.version > before }

    let (again, sameClass) = try await opened()
    #expect(sameClass == classId)
    #expect(try await Sidebar.Roster(again.door, classId).order == .firstName)
    #expect(!again.isListOpen)
  }

  @Test func resettingDemoModeBringsTheClassBack() async throws {
    let (desk, classId) = try await opened()
    let one = try #require(try await desk.door.readRoster(classId).first)
    let piece = try #require(try await desk.door.readAssessments(classId).first)
    let cell = Door.Cell(classId: classId, studentId: one.id, assessmentId: piece.id)
    #expect(try await desk.door.setComment(cell, comment: "Mine").saved)
    await desk.resetDemo()
    #expect(desk.classId == classId)
    #expect(try await desk.door.readMark(cell).comment != "Mine")
    // H9: Demo Mode sends nothing to an account.
    #expect(mac.server.requests.isEmpty && mac.server.lines.isEmpty)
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
