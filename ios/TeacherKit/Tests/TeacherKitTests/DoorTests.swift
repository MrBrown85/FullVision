import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherKit

/// The door the teachers' iPhone app carries, in Apple's own engine. tests/phone-new-layer.test.js proves what it does; these
/// prove that Swift asks it rightly and reads what it answers, and that what a teacher did outlives the app.
@Suite(.inTime)
struct DoorTests {
  @Test(.timeLimit(.minutes(1))) func aMarkIsSavedOnceAndIsThereAfterARestartWithNoInternet() async throws {
    let (store, server) = (Pack.freshStore(), try OneClass())
    let (changes, tell) = AsyncStream.makeStream(of: Void.self)
    let door = try await Pack.open(store, host: server) { _, _ in tell.yield() }
    let classId = try #require(try await door.openSignedIn())
    let student = try #require(try await door.readStudents(classId, order: .lastName).first)
    let piece = try #require(try await door.readAssessments(classId).first)
    let row = try #require(piece.rows.first).id
    let cell = Door.Cell(classId: classId, studentId: student.id, assessmentId: piece.id)
    let level = Door.Level(level: 2, plusMinus: 1)
    #expect(try await door.setLevel(cell, rowId: row, level: level).saved)
    // Nothing here asks again on a timer: the one signal says when to look.
    for await _ in changes where try await door.readSaving().state == .saved && !server.marks.isEmpty { break }
    #expect(server.marks.count == 1)
    let sent = try #require(server.marks.first)
    #expect(sent["student"] as? String == student.id.rawValue && sent["work"] as? String == piece.id.rawValue)
    #expect(sent["put"] as? [String: Int] == ["level": 2, "sign": 1])

    server.goOffline()
    let again = try await Pack.open(store, host: server)
    #expect(try await again.openSignedIn() == classId)
    #expect(try await again.readMark(cell).levels[row] == level)
    // The server has all of it, so the dot has nothing to say until there is something it can't send.
    #expect(try await again.readSaving().state == .saved)
    let next = Door.Level(level: 4, plusMinus: 0)
    #expect(try await again.setLevel(cell, rowId: row, level: next).saved)
    #expect(try await again.readMark(cell).levels[row] == next)
    #expect(try await again.readSaving().state == .problem)
    #expect(server.marks.count == 1)
  }

  @Test func aSaveThatIsRefusedSaysWhy() async throws {
    let door = try await Pack.open(Pack.freshStore(), host: nil)
    let classId = try #require(try await door.openDemo())
    let nobody = Door.StudentId(rawValue: "nobody")
    let piece = try #require(try await door.readAssessments(classId).first)
    let cell = Door.Cell(classId: classId, studentId: nobody, assessmentId: piece.id)
    let answer = try await door.setComment(cell, comment: "A “quote”, a \\ and\na new line")
    #expect(!answer.saved)
    #expect(answer.why == .notFound)
  }

  /// Swift leaves out what is nil, and the door asks `rowId !== null`: a cell with no row of its own looked unscored.
  @Test func aNilIsHandedOverAsNullAndAShapeThatIsNotThereIsLeftOut() async throws {
    let door = try await Pack.open(Pack.freshStore(), host: nil)
    let classId = try #require(try await door.openDemo())
    let student = try #require(try await door.readRoster(classId).first)
    let piece = try #require(try await door.readAssessments(classId).first { !$0.onRubric && $0.scoring == .levels })
    let cell = Door.Cell(classId: classId, studentId: student.id, assessmentId: piece.id)
    #expect(try await door.typeLevel(cell, level: 3).saved)
    let whole = Door.RowCell(classId: classId, studentId: student.id, assessmentId: piece.id, rowId: nil)
    #expect(try await door.hasScore(whole))

    // Which shape a change is: `'change' in undoes`.
    _ = try await door.engine.call("FullVisionRules = { has: (name, given) => name in given }, 0")
    let taking = Rules.Undoes(change: nil, takingBack: cell)
    #expect(try await !door.rules.ask("has", "change", taking))
    #expect(try await door.rules.ask("has", "takingBack", taking))
  }

  @Test func theDataLayersReportsReachTheApp() async throws {
    let (words, tell) = AsyncStream.makeStream(of: String.self)
    let engine = Engine(
      store: Pack.freshStore(), host: nil, resources: Bundle(path: Pack.folder.path)!, pack: Pack.name,
      failed: { tell.yield($0) })
    try await engine.start()
    _ = try await engine.call("window.Sentry.captureMessage('Missing RPC: x', 'error')")
    _ = try await engine.call("setTimeout(() => { throw new Error('thrown') }, 0)")
    var heard = words.makeAsyncIterator()
    #expect(await heard.next() == "Missing RPC: x")
    #expect(await heard.next() == "Error: thrown")
  }

  /// A screen asks with `try?`, so a rule that fails would look like a key that did nothing.
  @Test(.timeLimit(.minutes(1))) func aCallThatFailsReachesTheAppByItsNameAndASaveSaysSo() async throws {
    let (words, tell) = AsyncStream.makeStream(of: String.self)
    let engine = Engine(
      store: Pack.freshStore(), host: nil, resources: Bundle(path: Pack.folder.path)!, pack: Pack.name,
      failed: { tell.yield($0) }, saved: { tell.yield("\($0) \($1 ? "kept" : "lost")") })
    try await engine.start()
    _ = try await engine.call(
      """
      FullVisionDoor = { offline() { throw new TypeError('Failed to fetch') }, setStatus() { throw new Error('Ana') },
        odd: () => 'x' }, FullVisionRules = { broken: () => null.id }, 0
      """
    )
    await #expect(throws: Engine.Failure.self) { try await Door(engine).tell("offline") }
    await #expect(throws: Engine.Failure.self) { try await Door(engine).tell("setStatus") }
    await #expect(throws: DecodingError.self) { let _: Int = try await Door(engine).ask("odd") }
    await #expect(throws: Engine.Failure.self) { try await Rules(engine).tell("broken") }
    var heard = words.makeAsyncIterator()
    // No connection is no fault, and a failure's own words can hold a student's.
    #expect(await heard.next() == "FullVisionDoor.setStatus: Error")
    #expect(await heard.next() == "setStatus lost")
    #expect(await heard.next() == "FullVisionDoor.odd: the answer is not Int")
    #expect(await heard.next()?.hasPrefix("FullVisionRules.broken: TypeError") == true)
  }

  /// A timer that fails is its own failure: the next thing asked, as opening the Grader, is answered.
  @Test(.timeLimit(.minutes(1))) func aTimerThatFailsLeavesTheNextQuestionAlone() async throws {
    let (words, tell) = AsyncStream.makeStream(of: String.self)
    let engine = Engine(
      store: Pack.freshStore(), host: nil, resources: Bundle(path: Pack.folder.path)!, pack: Pack.name,
      failed: { tell.yield($0) })
    try await engine.start()
    _ = try await engine.call("setTimeout(() => { throw new Error('late') }, 0)")
    var heard = words.makeAsyncIterator()
    #expect(await heard.next() == "Error: late")
    #expect(try await engine.call("1 + 1") == "2")
    // One that fails itself still names its own.
    await #expect(throws: Engine.Failure.self) { try await engine.call("one two") }
    #expect(await heard.next()?.hasPrefix("SyntaxError") == true)
  }

  /// Every read, on Demo Mode's class: each answer is the shape Door+Made.swift says.
  @Test func everyReadIsUnderstood() async throws {
    let door = try await Pack.open(Pack.freshStore(), host: nil)
    let classId = try #require(try await door.openDemo())
    #expect(try await door.isDemo())
    #expect(try await !door.isLocked())
    #expect(try await door.openClassId() == classId)
    #expect(try await door.accessTo(classId) == .manage)
    #expect(try await door.readClass(classId)?.id == classId)
    #expect(try await door.readPicker(classId).map(\.id).contains(classId))
    #expect(try await !door.readCategories(classId).isEmpty)
    let terms = try await door.readTerms(classId)
    try await door.showTerm(classId, term: terms.first?.number)
    #expect(try await door.readTermShown(classId) == terms.first?.number)
    try await door.showTerm(classId, term: nil)
    #expect(try await door.readTermShown(classId) == nil)
    let roster = try await door.readRoster(classId)
    #expect(roster.count == 27)
    for student in roster {
      _ = try await door.readGrade(classId, studentId: student.id)
      _ = try await door.readOverall(classId, studentId: student.id)
      _ = try await door.readRosterBadges(classId, studentId: student.id)
      for piece in try await door.readAssessments(classId) {
        let cell = Door.Cell(classId: classId, studentId: student.id, assessmentId: piece.id)
        _ = try await door.readCellShown(classId, studentId: student.id, assessmentId: piece.id)
        _ = try await door.readMark(cell)
      }
    }
    for piece in try await door.readAssessments(classId) {
      _ = try await door.readClassAverage(classId, assessmentId: piece.id)
    }
    #expect(try await door.readClassOverall(classId).level > 0)
    try await door.setRosterOrder(classId, order: .firstName)
    #expect(try await door.readRosterOrder(classId) == .firstName)
    #expect(try await door.readRosterShows(classId).contains(try await door.readRosterShow(classId)))
  }
}
