import AVFoundation
import Foundation
import Testing

@testable import StudentApp

/// A take in 10-second pieces: the pieces joined are one file that plays, and piece 0 alone already does.
struct SegmenterTests {
  /// `seconds` of a quiet tone at 48 kHz, in the microphone's own sizes, with a stereo second channel to drop.
  static func tone(_ seconds: Double, into segmenter: Segmenter) async throws {
    let format = try #require(AVAudioFormat(standardFormatWithSampleRate: 48_000, channels: 2))
    var made = 0.0
    while made < seconds {
      let buffer = try #require(AVAudioPCMBuffer(pcmFormat: format, frameCapacity: 4800))
      buffer.frameLength = 4800
      for at in 0..<4800 {
        let value = Float(sin(Double(at) * 2 * .pi * 440 / 48_000) * 0.2)
        buffer.floatChannelData![0][at] = value
        buffer.floatChannelData![1][at] = value
      }
      segmenter.append(buffer)
      made += 0.1
      try await Task.sleep(for: .milliseconds(2))
    }
  }

  final class Pieces: @unchecked Sendable {
    private let lock = NSLock()
    private var kept: [Segmenter.Piece] = []
    func add(_ piece: Segmenter.Piece) { lock.withLock { kept.append(piece) } }
    var all: [Segmenter.Piece] { lock.withLock { kept } }
  }

  static func plays(_ data: Data) async throws -> Double {
    let file = URL.temporaryDirectory.appending(path: UUID().uuidString + ".m4a")
    try data.write(to: file)
    defer { try? FileManager.default.removeItem(at: file) }
    return try await AVURLAsset(url: file).load(.duration).seconds
  }

  @Test func piecesJoinIntoOneFileThatPlays() async throws {
    let pieces = Pieces()
    let segmenter = try Segmenter(rate: 48_000) { pieces.add($0) }
    try await Self.tone(25, into: segmenter)
    await segmenter.finish()
    let all = pieces.all
    #expect(all.map(\.seq) == [0, 1, 2])
    #expect(all.allSatisfy { $0.data.count < 256 * 1024 })
    #expect(String(bytes: all[0].data[4..<8], encoding: .ascii) == "ftyp")
    #expect(abs(all.reduce(0) { $0 + $1.ms } - 25_000) < 300)
    let whole = all.reduce(Data()) { $0 + $1.data }
    #expect(abs(try await Self.plays(whole) - 25) < 0.3)
    // What landed before the app was closed still plays.
    #expect(abs(try await Self.plays(all[0].data) - 10) < 0.3)
  }

  /// A busy phone's writer falls behind the microphone. What it can't take yet is held, not dropped: here the sound
  /// comes all at once, in many recordings, so every writer falls behind.
  @Test func aWriterThatFallsBehindLosesNoSound() async throws {
    let format = try #require(AVAudioFormat(standardFormatWithSampleRate: 48_000, channels: 2))
    let buffer = try #require(AVAudioPCMBuffer(pcmFormat: format, frameCapacity: 4800))
    buffer.frameLength = 4800
    let takes = try (0..<20).map { _ in
      let pieces = Pieces()
      return (pieces: pieces, segmenter: try Segmenter(rate: 48_000) { pieces.add($0) })
    }
    for take in takes { for _ in 0..<250 { take.segmenter.append(buffer) } }
    for take in takes { await take.segmenter.finish() }
    for take in takes {
      #expect(abs(take.pieces.all.reduce(0) { $0 + $1.ms } - 25_000) < 300, "\(take.segmenter.problem ?? "")")
    }
  }
}
