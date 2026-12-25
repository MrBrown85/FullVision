import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// A change made on another device, arriving on this Mac on its own.
@MainActor @Suite(.inTime)
struct LiveTests {
  private let mac: OneMac

  init() throws { mac = try OneMac() }

  private var line: StandInLine? { mac.server.lines.last }
  private var loads: Int { mac.server.count("get_class_bundle") }

  /// Signed in, with the open class listened to.
  private func listening() async throws -> Desk {
    let desk = try await mac.signedIn()
    try await until { line?.topic?.hasSuffix("course-sync-\(desk.classId!.rawValue)") == true }
    return desk
  }

  /// The levels of the class's every mark, as the pages read them.
  private func levels(_ desk: Desk) async throws -> [Int] {
    let classId = try #require(desk.classId)
    var all: [Int] = []
    for student in try await desk.door.readStudents(classId, order: .lastName) {
      for piece in try await desk.door.readAssessments(classId) {
        let cell = Door.Cell(classId: classId, studentId: student.id, assessmentId: piece.id)
        let mark = try await desk.door.readMark(cell)
        all += piece.rows.map { mark.levels[$0.id]?.level ?? 0 }
      }
    }
    return all
  }

  @Test func aMarkFromAnotherDeviceShows() async throws {
    let desk = try await listening()
    let (before, version, count) = (try await levels(desk), desk.version, loads)
    line?.tell(version: mac.server.markElsewhere(1))
    try await until { try await zip(before, levels(desk)).count { $0 != $1 } == 1 }
    #expect(loads == count + 1)
    #expect(desk.version > version)
  }

  /// The sync dot's own changes reach no page. Between them a mark still does, and a page never stays on an old one.
  @Test func whatThePagesShowKeepsUpWhileSavesComeAndGo() async throws {
    let desk = try await listening()
    let classId = try #require(desk.classId)
    let piece = try #require(try await desk.door.readAssessments(classId).first)
    let row = try #require(piece.rows.first).id
    var (shown, told) = (try await levels(desk), desk.version)
    for (at, student) in try await desk.door.readStudents(classId, order: .lastName).enumerated() {
      let cell = Door.Cell(classId: classId, studentId: student.id, assessmentId: piece.id)
      let now = try await desk.door.readMark(cell).levels[row]?.level
      let level = Door.Level(level: now == 2 ? 3 : 2, plusMinus: 0)
      #expect(try await desk.door.setLevel(cell, rowId: row, level: level).saved)
      if at == 2 { line?.tell(version: mac.server.markElsewhere(1)) }
    }
    try await until { desk.saving?.state == .saved }
    // What a page does: it reads again when it is told to, and only then.
    try await until {
      if desk.version != told { (told, shown) = (desk.version, try await levels(desk)) }
      return try await shown == levels(desk)
    }
    #expect(desk.dot?.state == .saved)
  }

  @Test func aMarkFromAnotherDeviceReachesTheOpenPage() async throws {
    let desk = try await listening()
    let page = try await GradebookWindow(desk)
    defer { page.close() }
    try await until { page.sheet != nil }
    let (before, classId) = (page.sheet, try #require(desk.classId))
    line?.tell(version: mac.server.markElsewhere(1))
    try await until { page.sheet != before }
    let rules = desk.door.rules
    #expect(try await page.sheet == rules.readSheet(classId, choices: rules.firstChoices()))
  }

  /// The sync dot's own changes are not told to the pages one by one, but what a save came back with reaches them.
  @Test func thePagesReadAgainOnceTheSavesAreDone() async throws {
    let desk = try await listening()
    let classId = try #require(desk.classId)
    let student = try #require(try await desk.door.readStudents(classId, order: .lastName).last)
    let piece = try #require(try await desk.door.readAssessments(classId).last)
    let cell = Door.Cell(classId: classId, studentId: student.id, assessmentId: piece.id)
    let row = try #require(piece.rows.first).id
    mac.server.hold("upsert_tag_score")
    #expect(try await desk.door.setLevel(cell, rowId: row, level: Door.Level(level: 2, plusMinus: 1)).saved)
    try await until { mac.server.count("upsert_tag_score") == 1 && desk.dot?.state == .saving }
    try await Task.sleep(for: .seconds(2))
    let version = desk.version
    mac.server.letGo("upsert_tag_score")
    try await until { desk.dot?.state == .saved }
    try await until { desk.version > version }
  }

  @Test func aMarkMadeHereMeanwhileIsKept() async throws {
    let desk = try await listening()
    let classId = try #require(desk.classId)
    let student = try #require(try await desk.door.readStudents(classId, order: .lastName).last)
    let piece = try #require(try await desk.door.readAssessments(classId).last)
    let cell = Door.Cell(classId: classId, studentId: student.id, assessmentId: piece.id)
    let row = try #require(piece.rows.first).id
    mac.server.hold("upsert_tag_score")
    let count = loads
    let mine = Door.Level(level: 2, plusMinus: 1)
    #expect(try await desk.door.setLevel(cell, rowId: row, level: mine).saved)
    line?.tell(version: mac.server.markElsewhere(1))
    // The class is read again only once the mark has gone.
    try await until { mac.server.count("upsert_tag_score") == 1 }
    try await Task.sleep(for: .seconds(1))
    #expect(loads == count)
    #expect(try await desk.door.readMark(cell).levels[row] == mine)
    mac.server.letGo("upsert_tag_score")
    try await until { loads > count }
  }

  @Test func aDroppedLineComesBackAndCatchesUp() async throws {
    let desk = try await listening()
    let (version, count) = (desk.version, loads)
    mac.goOffline()
    _ = mac.server.markElsewhere(1)  // No one is told.
    mac.goOffline(false)
    try await until { mac.server.lines.count > 1 && line?.topic != nil }
    try await until { loads > count && desk.version > version }
  }

  @Test func signingOutHangsUpAndDemoModeNeverCalls() async throws {
    let desk = try await listening()
    let old = try #require(line)
    await desk.leave()
    try await until { await old.hear() == nil }
    let count = mac.server.lines.count
    await desk.startDemo()
    try await Task.sleep(for: .milliseconds(500))
    #expect(mac.server.lines.count == count)
  }
}
