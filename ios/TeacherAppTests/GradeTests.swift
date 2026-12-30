import Foundation
import Testing

@testable import TeacherApp
@testable import TeacherKit

/// What the grader saves is still there when the app opens again.
@MainActor
struct GradeTests {
  private func restarted(_ work: (Engine) async throws -> Void) async throws -> Engine {
    let store = Store(url: FileManager.default.temporaryDirectory.appending(path: "\(UUID().uuidString)/store.sqlite"))!
    let first = Engine(store: store, host: nil)
    try await first.beginDemo()
    try await work(first)
    let again = Engine(store: store, host: nil)
    try await again.openAgain()
    return again
  }

  private func cell(_ assessment: String, _ student: String) -> Door.Cell {
    Door.Cell(
      classId: .init(rawValue: "sci8"), studentId: .init(rawValue: student), assessmentId: .init(rawValue: assessment))
  }

  @Test func marksOnAPageAreKeptThroughARestart() async throws {
    let (cell, page) = (cell("sci8a1", "st1"), Door.PageId(rawValue: "demo-sub-st1-sci8a1-p1"))
    let line = Rules.PhonePageMark(
      id: .new(), kind: .pen, ink: .red, width: 0.004, points: [.init(x: 0.1, y: 0.2), .init(x: 0.5, y: 0.2)],
      text: "")
    let again = try await restarted { engine in
      _ = try #require(try await Rules(engine).phoneMarkingBegun(cell, page: page))
      #expect(try await Rules(engine).phoneMarksKept(page, marks: [line]).said == "")
    }
    #expect(try await Rules(again).phoneMarkingBegun(cell, page: page)?.marks == [line])
  }

  @Test func aWritingCommentIsKeptThroughARestart() async throws {
    let cell = cell("sci8a4", "st8")
    let again = try await restarted { engine in
      let rules = Rules(engine)
      let writing = try #require(try await rules.readPhoneWork(cell)?.writings.first)
      _ = try #require(try await rules.phoneWritingOpened(cell, id: writing.id))
      let typed = Rules.PhonePinTyped(id: nil, start: 0, end: 7, text: "Strong start")
      try await rules.phonePinLeft(writing.id, pin: typed, newId: .init(rawValue: "c-new"))
    }
    let writing = try #require(try await Rules(again).readPhoneWork(cell)?.writings.first)
    let pins = try await Rules(again).phoneWritingOpened(cell, id: writing.id)?.pins
    #expect(pins?.contains { $0.text == "Strong start" && $0.start == 0 && $0.end == 7 } == true)
  }

  /// A comment at a moment of a recording, on the criterion it is about.
  @Test func aRecordingCommentIsKeptThroughARestart() async throws {
    let cell = cell("sci8a22", "st13")
    var about: Rules.RowId?
    let again = try await restarted { engine in
      about = try #require(try await Rules(engine).readPhoneRecording(cell)?.about.first?.rowId)
      let typed = Rules.PhoneMomentTyped(id: nil, at: 2000, rowId: about, text: "Clear here")
      #expect(try await Rules(engine).phoneMomentLeft(cell, typed: typed, newId: .init(rawValue: "rc-new")))
    }
    let kept = try await Rules(again).readPhoneRecording(cell)?.moments.first { $0.text == "Clear here" }
    #expect(kept?.at == 2000)
    #expect(kept?.rowId == about)
  }

  /// Picked in the evening, the day the student is held to is the one picked, though in London it is the next one already.
  @Test func aReviseByPickedInTheEveningIsTheDayPicked() async throws {
    let cell = cell("sci8a1", "st1")
    let bc = try #require(TimeZone(identifier: "America/Vancouver"))
    let evening = DateComponents(timeZone: bc, year: 2027, month: 1, day: 11, hour: 19, minute: 30)
    let picked = try #require(Calendar(identifier: .gregorian).date(from: evening))
    let again = try await restarted { engine in
      let asks = Door.RevisionAsk(whatToFix: "The graph", reviseBy: picked.asDay(in: bc), rowId: nil)
      #expect(try await Door(engine).askForRevision(cell, asks: asks) == "")
    }
    let card = try await Rules(again).readPhoneGradeCard(
      cell.classId, assessmentId: cell.assessmentId, studentId: cell.studentId, byCompetency: false)
    #expect(card?.bar.words.contains("Jan 11") == true, "\(card?.bar.words ?? "no card")")
  }

  /// Return on the To Return list gives every student it names their grade, and they are still returned after a restart.
  @Test func gradesReturnedFromTheListStayReturned() async throws {
    let science = Door.ClassId(rawValue: "sci8")
    var given: [Rules.PhonePieceToReturn] = []
    let again = try await restarted { engine in
      given = try await Rules(engine).readPhoneList(science, asked: .toReturn).returns
      for piece in given {
        _ = try await Door(engine).returnGrades(science, assessmentId: piece.id, studentIds: piece.students)
      }
    }
    #expect(!given.isEmpty)
    for piece in given {
      let returned = try await Door(again).readReturned(science, assessmentId: piece.id, studentIds: piece.students)
      #expect(Set(returned.students) == Set(piece.students), "\(piece.id.rawValue)")
    }
    #expect(try await Rules(again).readPhoneList(science, asked: .toReturn).returns.isEmpty)
  }
}
