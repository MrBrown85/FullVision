import AVFoundation
import FullVisionKit
import SwiftUI

/// Speak an observation: the microphone records, `SpeechToText` writes the words out on the phone, and the sound is
/// thrown away. Where the phone has no speech model (the simulator) the button does not show. The microphone is asked
/// for on the first tap.
struct SpeakButton: View {
  /// What was heard, to add to the words box.
  let heard: (String) -> Void
  @State private var locale: Locale?
  @State private var recorder: AVAudioRecorder?
  @State private var writing = false
  @State private var problem: String?

  var body: some View {
    Group {
      if locale != nil {
        Button(title, systemImage: recorder == nil ? "mic" : "stop.circle.fill") {
          Task { if recorder == nil { await listen() } else { await write() } }
        }
        .disabled(writing)
        if let problem { Message(text: problem) }
      }
    }
    .task {
      let found = await SpeechToText.supported(.current)
      locale = if let found { found } else { await SpeechToText.supported(Locale(identifier: "en-CA")) }
    }
    .onDisappear { _ = stop() }
  }

  private var title: String { writing ? "Writing It Out" : recorder == nil ? "Speak" : "Stop" }

  private func listen() async {
    problem = nil
    guard await AVAudioApplication.requestRecordPermission() else {
      problem = "Turn on the microphone for FullVision in Settings."
      return
    }
    do {
      try AVAudioSession.sharedInstance().setCategory(.record, mode: .spokenAudio)
      try AVAudioSession.sharedInstance().setActive(true)
      let file = FileManager.default.temporaryDirectory.appending(path: "\(UUID().uuidString).m4a")
      let new = try AVAudioRecorder(
        url: file, settings: [AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: 16_000, AVNumberOfChannelsKey: 1])
      guard new.record() else { throw CocoaError(.fileWriteUnknown) }
      recorder = new
    } catch {
      problem = "The microphone didn't start. Try again."
    }
  }

  private func stop() -> URL? {
    guard let recorder else { return nil }
    recorder.stop()
    self.recorder = nil
    try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    return recorder.url
  }

  private func write() async {
    guard let file = stop(), let locale else { return }
    writing = true
    defer {
      writing = false
      try? FileManager.default.removeItem(at: file)
    }
    do {
      let words = try await SpeechToText.words(file, locale).map(\.text).joined(separator: " ")
      if words.isEmpty { problem = "No words were heard. Try again." } else { heard(words) }
    } catch {
      problem = "That couldn't be written out. Try again."
    }
  }
}

/// Words added after what is already typed.
func joined(_ text: String, _ more: String) -> String {
  text.isEmpty || text.last?.isWhitespace == true ? text + more : text + " " + more
}
