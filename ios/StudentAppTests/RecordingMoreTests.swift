import Foundation
import FullVisionKit
import StudentAPI
import Testing

@testable import StudentApp

/// The rest of recordings, on the web's own Demo Mode presets (#demo-card-rec-<preset>): a group's new parts, moving and
/// splitting, who speaks, a returned recording's comments, a revision recorded again and sent again, and a transcript's
/// lines.
@MainActor @Suite struct RecordingMoreTests {
  private func open(_ sample: DemoClass.RecSample) async throws -> (Session, Piece, Recording) {
    let session = Session(
      live: FakeServer(recording: sample), store: FakeStore(),
      outbox: Outbox(folder: .temporaryDirectory.appending(path: UUID().uuidString)),
      shelf: Shelf(folder: .temporaryDirectory.appending(path: UUID().uuidString)))
    let entry = CardEntry(adding: false)
    entry.typed = "P3R8WDK4"
    await entry.open(session)
    entry.birthday = DemoServer.birthday.date
    await entry.confirm(session)
    let piece = try #require(session.page?.pieces.first { $0.title == "The Conscription Crisis" })
    let recording = try #require(session.recordings?.recording(piece))
    await recording.read()
    return (session, piece, recording)
  }

  @Test func aGroupSeesWhatIsNewAndMovesSplitsAndSaysWhoSpeaks() async throws {
    let (_, _, recording) = try await open(.group)
    #expect(recording.isGroup && recording.parts.count == 11)
    let banner = try #require(recording.newBanner)
    #expect(banner.title == "3 New Parts")
    #expect(banner.from == "Sam, Ines and Ali")
    let first = try #require(recording.parts.first)
    #expect(recording.speakers(first).map(recording.fullName) == ["You", "Jordan Kim"])

    await recording.move(first, by: 1)
    #expect(recording.parts[1].id == first.id)
    await recording.move(recording.parts[1], by: -1)
    #expect(recording.parts[0].id == first.id)

    #expect(await recording.split(first, at: 40_000))
    #expect(recording.parts.count == 12 && Recording.keptMs(recording.parts[0]) == 40_000)
    #expect(Recording.keptMs(recording.parts[1]) == 70_000 && recording.parts[1].name == nil)

    let mine = recording.parts[0]
    await recording.setSpeakers(mine, ["st1", "st3"])
    #expect(recording.parts[0].speakers == ["st1", "st3"])
  }

  @Test func aReturnedRecordingHasCommentsAtTheirMoments() async throws {
    let (_, _, recording) = try await open(.returned)
    let feedback = try #require(await recording.readFeedback())
    #expect(feedback.comments.count == 2 && feedback.marks.isEmpty)
    #expect(feedback.moment("communicating") == 134_000)
    #expect(feedback.active(at: 200_000)?.id == "dc-1" && feedback.active(at: 100_000) == nil)
    #expect(feedback.name("creative") == "Creative Thinking")
    // The first comment falls in Part 1 (3:40 long), the second in Part 2.
    #expect(feedback.on(0, 220_000, last: false).map(\.id) == ["dc-1"])
    #expect(!recording.canChange)
  }

  @Test func aRevisionIsRecordedAgainAndSentAgain() async throws {
    let (session, piece, recording) = try await open(.revise)
    #expect(piece.stand == .revise && recording.isRevising && recording.canChange)
    #expect(recording.rec?.revise?.what_to_fix?.hasPrefix("Say more about why") == true)
    let feedback = try #require(await recording.readFeedback())
    #expect(feedback.marks.map(\.id) == ["mk-dc-3"] && feedback.moment("communicating") == 412_000)

    let old = try #require(recording.parts.last)
    let file = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString + ".m4a")
    try Data(repeating: 1, count: 100).write(to: file)
    await recording.add(Take(file: file, ms: 5000, peaks: [50], bytes: 100), replacing: old.id)
    #expect(recording.parts.count == 3 && recording.parts.last?.id != old.id)
    #expect(recording.parts.last.map(Recording.keptMs) == 5000)

    await recording.send()
    #expect(recording.status == "sent" && recording.rec?.revise == nil)
    #expect(session.page?.piece(piece.id)?.stand != .revise)
  }

  @Test func wordsBecomeLinesAcrossTheWholeRecording() {
    let words = [
      HeardWord(text: "In", begin: 500, end: 700), HeardWord(text: "1917", begin: 700, end: 1200),
      HeardWord(text: "conscription.", begin: 1200, end: 1900), HeardWord(text: "Quebec", begin: 2000, end: 2400),
      HeardWord(text: "said", begin: 2400, end: 2600), HeardWord(text: "no.", begin: 4000, end: 4300),
      HeardWord(text: "Cut", begin: 9000, end: 9300),
    ]
    let lines = Transcriber.lines(words, part: "p2", from: 500, to: 8000, start: 60_000)
    #expect(lines.map(\.text) == ["In 1917 conscription.", "Quebec said", "no."])
    #expect(lines.map(\.at) == [60_000, 61_500, 63_500])
    #expect(Transcriber.language(forClass: "Sciences humaines 9 (French Immersion)") == "fr")
  }
}
