import AVFoundation
import Testing

@testable import StudentApp

/// Choose a File on Your Recording: a sound file becomes one part as the microphone would make it, and a file with no
/// sound says why in plain words.
@Suite struct AudioFileTests {
  private let folder = URL.temporaryDirectory.appending(path: "AudioFileTests-" + UUID().uuidString)

  init() throws { try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true) }

  /// One second of a tone, as a WAV file.
  private func tone() throws -> URL {
    let url = folder.appending(path: "tone.wav")
    let format = try #require(AVAudioFormat(standardFormatWithSampleRate: 44_100, channels: 1))
    let file = try AVAudioFile(forWriting: url, settings: format.settings)
    let buffer = try #require(AVAudioPCMBuffer(pcmFormat: format, frameCapacity: 44_100))
    buffer.frameLength = 44_100
    for at in 0..<44_100 { buffer.floatChannelData![0][at] = 0.5 * sin(Float(at) * 2 * .pi * 440 / 44_100) }
    try file.write(from: buffer)
    return url
  }

  @Test func aSoundFileBecomesOnePart() async throws {
    let take = try await AudioFile.take(from: try tone(), into: folder)
    #expect((990...1010).contains(take.ms))
    #expect(take.file.pathExtension == "m4a" && take.bytes > 0)
    #expect(!take.peaks.isEmpty && take.peaks.max()! >= 0.4)
  }

  @Test func aFileWithNoSoundSaysWhy() async throws {
    let text = folder.appending(path: "notes.txt")
    try Data("not a sound".utf8).write(to: text)
    await #expect(
      throws: AudioFile.Refused(
        words: "That is not an audio file. Choose a file that holds sound: MP3, M4A, WAV, AAC or a video.")
    ) { try await AudioFile.take(from: text, into: folder) }
  }
}
