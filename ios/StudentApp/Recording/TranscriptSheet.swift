import FullVisionKit
import StudentAPI
import SwiftUI

/// Check With a Transcript (s/rec-transcript-view.ts): the words written out on this phone, by part, to check before
/// sending; Send With My Recording sends them too. Nothing leaves the phone otherwise.
struct TranscriptSheet: View {
  let recording: Recording
  @State private var transcriber = Transcriber()
  @State private var lang = "en"
  @Environment(Session.self) private var session
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    NavigationStack {
      Form {
        if let draft = recording.transcript {
          Section {
            Toggle(
              "Send With My Recording",
              isOn: .init(get: { draft.send }, set: { recording.transcript?.send = $0 }))
          } footer: {
            Text("Check the words first. Your teacher sees them beside your recording.")
          }
          ForEach(recording.parts, id: \.id) { part in
            let lines = draft.lines.filter { $0.part == part.id }
            Section(recording.name(part)) {
              if lines.isEmpty { Text("No words heard.").foregroundStyle(Color.ink2) }
              ForEach(Array(lines.enumerated()), id: \.offset) { _, line in
                HStack(alignment: .firstTextBaseline, spacing: 10) {
                  Text(Recording.clock(line.at)).font(.subheadline.monospacedDigit()).foregroundStyle(Color.ink2)
                  Text(line.text)
                }
              }
            }
          }
          Section { Button("Write It Out Again", systemImage: "arrow.clockwise") { recording.transcript = nil } }
        } else {
          start
        }
      }
      .navigationTitle("Your Transcript")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
      .onAppear { lang = Transcriber.language(forClass: session.page?.name ?? "") }
    }
  }

  @ViewBuilder private var start: some View {
    Section {
      Picker("Language", selection: $lang) {
        ForEach(Transcriber.languages, id: \.0) { Text($0.1).tag($0.0) }
      }
    } footer: {
      Text("Your recording is written out on this phone. It isn’t sent anywhere unless you choose to send it.")
    }
    Section {
      switch transcriber.state {
      case .writing(let part, let count):
        HStack(spacing: 12) {
          ProgressView()
          Text("Writing Out Part \(part) of \(count)…")
        }
      default:
        Button("Write It Out", systemImage: "text.quote") { Task { await transcriber.run(recording, lang: lang) } }
          .fontWeight(.semibold)
      }
      if case .failed(let why) = transcriber.state { Message(text: why) }
    }
  }
}
