import CoreGraphics
import FullVisionKit
import StudentAPI
import Testing

@testable import StudentApp

@MainActor @Suite struct MarksTests {
  @Test func demoModesLabCameBackWithMsRiverasMarksOnItsPage() async throws {
    let server = DemoServer()
    let me = SignedIn(token: "demo", enrollment: "e")
    let given = try DemoClass.markup()
    let lab = try #require(given.first { $0.value.contains { $0.marks?.marks.isEmpty == false } }?.key)
    let reply = try await server.markup(lab, me)
    let marking = Marking(try #require(reply.files.first?.marks?.marks))
    #expect(reply.files.first?.file_id == "sample-1")
    #expect(marking.notes.map(\.number) == [1, 2, 3] && marking.notes[0].text.hasPrefix("Careful drawing"))
    #expect(marking.lines.map(\.highlight) == [false, true] && marking.signs.map(\.tick) == [true])
  }

  @Test func marksTurnWithThePageAndOnesOffThePageAreLeftOut() {
    let note = Mark(_type: .note, x: 0.2, y: 0.1, text: "Here")
    #expect(Marking([note], turn: 90).notes.first?.at == CGPoint(x: 0.9, y: 0.2))
    #expect(Marking([note], turn: 180).notes.first?.at == CGPoint(x: 0.8, y: 0.9))
    #expect(Marking([note], turn: 270).notes.first?.at == CGPoint(x: 0.1, y: 0.8))
    let off = Mark(_type: .tick, x: 1.4, y: 0.5)
    let empty = Mark(_type: .note, x: 0.5, y: 0.5, text: "  ")
    let short = Mark(_type: .pen, points: [[0.1, 0.1]])
    #expect(Marking([off, empty, short]).isEmpty)
  }

  @Test func seeYourWorkSaysWhatWasMarked() {
    #expect(FeedbackView.marksLine(MarksCount(pages: 1, notes: 3)) == "1 page · 3 notes on your work")
    #expect(FeedbackView.marksLine(MarksCount(pages: 2, notes: 0)) == "2 pages with marks")
  }
}
