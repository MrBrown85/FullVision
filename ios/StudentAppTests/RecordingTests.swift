import Foundation
import StudentAPI
import Testing

@testable import StudentApp

/// Recordings, as the web page has them (s/rec.ts, s/rec-link-check.ts), on Demo Mode's The Conscription Crisis: a part
/// is started, its file put and checked, then renamed, trimmed, sent and unsent; a link is checked before it goes.
@MainActor @Suite struct RecordingTests {
  private let server = FakeServer(), store = FakeStore()

  private func signIn() async throws -> (Session, Piece) {
    let session = Session(live: server, store: store)
    let entry = CardEntry(adding: false)
    entry.typed = "P3R8WDK4"
    await entry.open(session)
    entry.birthday = DemoServer.birthday.date
    await entry.confirm(session)
    let piece = try #require(session.page?.pieces.first { $0.title == "The Conscription Crisis" })
    return (session, piece)
  }

  private func take(_ ms: Int) throws -> Take {
    let file = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString + ".m4a")
    try Data(repeating: 1, count: 100).write(to: file)
    return Take(file: file, ms: ms, peaks: [10, 50, 90], bytes: 100)
  }

  @Test func cutSelectionTakesAStretchOutOfTheMiddle() async throws {
    let (session, piece) = try await signIn()
    let recording = try #require(session.recordings?.recording(piece))
    await recording.read()
    await recording.add(try take(10_000))
    let part = try #require(recording.parts.first)
    await recording.cut(part, from: 3000, to: 5000)
    let cut = try #require(recording.parts.first)
    #expect(cut.keep == [[0, 3000], [5000, 10_000]])
    #expect(Recording.keptMs(cut) == 8000)
    #expect(Recording.spans(cut).map { [$0.0, $0.1] } == [[0, 3000], [5000, 10_000]])
    await recording.cut(cut, from: 2000, to: 6000)
    #expect(recording.parts.first?.keep == [[0, 2000], [6000, 10_000]])
  }

  @Test func aPartGoesUpIsChangedSentAndUnsent() async throws {
    let (session, piece) = try await signIn()
    #expect(piece.takesSound && !piece.takesWork)
    await session.recordings?.read()
    #expect(session.recordings?.button(piece.id).words == "Record Work")
    let recording = try #require(session.recordings?.recording(piece))
    await recording.read()
    #expect(recording.takesRecording && recording.takesLink && recording.canChange)

    await recording.add(try take(4200))
    #expect(recording.uploads.isEmpty && recording.parts.count == 1 && recording.status == "draft")
    let asked = await server.asked.filter { $0.hasPrefix("rec-part") || $0 == "put-audio" }
    #expect(asked == ["rec-part-start", "put-audio", "rec-part-finish"])
    #expect(session.recordings?.button(piece.id).words == "Continue Recording")

    let part = try #require(recording.parts.first)
    #expect(recording.name(part) == "Part 1" && Recording.keptMs(part) == 4200)
    await recording.rename(part, "  Opening  ")
    await recording.trim(try #require(recording.parts.first), from: 200, to: 4000)
    let changed = try #require(recording.parts.first)
    #expect(recording.name(changed) == "Opening" && Recording.keptMs(changed) == 3800)

    await recording.send()
    #expect(recording.isSent && !recording.canChange && recording.rec?.can_unsend == true)
    #expect(session.page?.piece(piece.id)?.stand == .handedIn)
    await recording.rename(changed, "Late")
    #expect(recording.message == "This recording is already handed in. Withdraw it to change it.")
    await recording.unsend()
    #expect(recording.status == "draft" && recording.canChange)
  }

  @Test func aLinkIsCheckedThenSent() async throws {
    #expect(Recording.check("") == .failure(.empty))
    #expect(Recording.check("https://drive.google.com/x y") == .failure(.space))
    #expect(Recording.check("http://example.com/talk") == .failure(.http))
    #expect(Recording.check("ftp://example.com/talk") == .failure(.scheme))
    #expect(Recording.check("https://localhost/talk") == .failure(.bad))
    #expect(Recording.check(" https://youtu.be/abc ") == .success("https://youtu.be/abc"))

    let (session, piece) = try await signIn()
    let recording = try #require(session.recordings?.recording(piece))
    await recording.read()
    #expect(await !recording.sendLink("youtu.be/abc"))
    #expect(recording.message.hasPrefix("That does not look like a link."))
    #expect(await recording.sendLink("https://youtu.be/abc"))
    #expect(recording.rec?.link?.url == "https://youtu.be/abc" && recording.isSent)
  }

  @Test func peaksAreAtMostFourHundred() {
    let levels = (0..<1000).map { Double($0 % 10) / 10 }
    let peaks = Recorder.peaks(levels)
    #expect(peaks.count == 400 && peaks.allSatisfy { (0...100).contains($0) })
  }
}
