import AVFoundation
import Foundation
import StudentAPI
import Testing

@testable import StudentApp

/// A take kept on the server as it is recorded (s/take-sync.ts on the web page): each piece is on the phone first and
/// sent from there, waits through no signal, replaces an older take of the piece, comes back on another phone, and
/// goes once it is kept.
@MainActor @Suite struct KeptTakesTests {
  private let server = FakeServer(), store = FakeStore()

  static func takes(_ name: String = UUID().uuidString) -> KeptTakes {
    let folder = URL.temporaryDirectory.appending(path: "takes-" + UUID().uuidString)
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    return KeptTakes(folder: folder, defaults: UserDefaults(suiteName: name)!)
  }

  private func signIn(_ takes: KeptTakes) async throws -> (Session, Piece) {
    let session = Session(live: server, store: store, takes: takes)
    let entry = CardEntry(adding: false)
    entry.typed = "P3R8WDK4"
    await entry.open(session)
    entry.birthday = DemoServer.birthday.date
    await entry.confirm(session)
    let piece = try #require(session.page?.pieces.first { $0.title == "The Conscription Crisis" })
    return (session, piece)
  }

  private func piece(_ seq: Int) -> Segmenter.Piece {
    Segmenter.Piece(seq: seq, data: Data(repeating: UInt8(seq + 1), count: 1000), ms: 10_000)
  }

  @Test func eachPieceGoesUpAsItIsMade() async throws {
    let takes = Self.takes()
    let (_, piece) = try await signIn(takes)
    let id = try #require(takes.begin(piece.id, mime: Take.mime))
    for seq in 0..<3 { takes.add(self.piece(seq), to: id) }
    await takes.settle(id)
    let held = try #require(await server.takesHeld()[id])
    #expect(held.landed.keys.sorted() == [0, 1, 2])
    #expect(held.ms == [0: 10_000, 1: 10_000, 2: 10_000])
    #expect(await server.asked.filter { $0 == "put-piece" }.count == 3)
    #expect(takes.load(id)?.landed == [0, 1, 2])
  }

  @Test func withNoSignalThePiecesWaitOnThePhone() async throws {
    let takes = Self.takes()
    let (_, piece) = try await signIn(takes)
    await server.refuse("put-piece", "network")
    let id = try #require(takes.begin(piece.id, mime: Take.mime))
    for seq in 0..<2 { takes.add(self.piece(seq), to: id) }
    try await Task.sleep(for: .milliseconds(300))
    #expect(takes.load(id)?.landed.isEmpty == true)
    let joined = try #require(takes.whole(id))
    #expect(try Data(contentsOf: joined) == self.piece(0).data + self.piece(1).data)
    await server.refuse("put-piece", nil)
    await takes.settle(id)
    #expect(try #require(await server.takesHeld()[id]).landed.count == 2)
  }

  @Test func aNewTakeReplacesTheOlderOneOfThePiece() async throws {
    let takes = Self.takes()
    let (_, piece) = try await signIn(takes)
    let first = try #require(takes.begin(piece.id, mime: Take.mime))
    takes.add(self.piece(0), to: first)
    await takes.settle(first)
    let second = try #require(takes.begin(piece.id, mime: Take.mime))
    takes.add(self.piece(0), to: second)
    await takes.settle(second)
    #expect(Array(await server.takesHeld().keys) == [second])
  }

  @Test func anotherPhoneFindsWhatLandedOnceThisOneStops() async throws {
    let takes = Self.takes()
    let (session, piece) = try await signIn(takes)
    let id = try #require(takes.begin(piece.id, mime: Take.mime))
    for seq in 0..<2 { takes.add(self.piece(seq), to: id) }
    await takes.settle(id)
    let other = Self.takes()
    other.use(server, try #require(session.signedIn))
    // Still being recorded on the first phone: not offered.
    #expect(await other.left(piece.id, skipping: []) == nil)
    await server.age(id, by: 120)
    let found = try #require(await other.left(piece.id, skipping: []))
    #expect(found == KeptTakes.Left(take: id, ms: 20_000))
    let joined = try #require(other.whole(id))
    #expect(try Data(contentsOf: joined) == self.piece(0).data + self.piece(1).data)
  }

  @Test func aTakeKeptGoesFromTheServerAndThePhone() async throws {
    let takes = Self.takes()
    let (_, piece) = try await signIn(takes)
    let id = try #require(takes.begin(piece.id, mime: Take.mime))
    takes.add(self.piece(0), to: id)
    await takes.settle(id)
    takes.done(id)
    await takes.settle(id)
    #expect(await server.takesHeld().isEmpty)
    #expect(takes.load(id) == nil)
  }

  @Test func recordingStoppedKeepsWhatWasSavedAsAPart() async throws {
    let takes = Self.takes()
    let (session, piece) = try await signIn(takes)
    let id = try #require(takes.begin(piece.id, mime: Take.mime))
    let made = SegmenterTests.Pieces()
    let segmenter = try Segmenter(rate: 48_000) { made.add($0) }
    try await SegmenterTests.tone(12, into: segmenter)
    await segmenter.finish()
    for each in made.all { takes.add(each, to: id) }
    await takes.settle(id)

    let recording = try #require(session.recordings?.recording(piece))
    await recording.read()
    await recording.findLeft()
    let left = try #require(recording.left)
    #expect(left.take == id && abs(left.ms - 12_000) < 300)
    #expect(await recording.keepLeft())
    #expect(recording.left == nil && recording.parts.count == 1)
    #expect(abs((recording.parts.first?.ms ?? 0) - 12_000) < 300)
    await takes.settle(id)
    #expect(await server.takesHeld().isEmpty && takes.load(id) == nil)
  }
}
