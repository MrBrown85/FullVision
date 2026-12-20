import FullVisionKit
import SwiftUI

/// Comment at 5:06: Hear the few seconds again, move the moment, what it is about, and the words.
struct MomentSheet: View {
  private struct Moment: Decodable, Equatable, Sendable {
    let at: Int
    let time: String
    let from: Int
    let to: Int
    let window: String
    let `where`: String
  }
  let page: GradePage
  let open: RecordingView.Open
  let about: [RecordingView.Recording.About]
  let player: WholePlayer
  @Environment(Teacher.self) private var teacher
  @Environment(\.dismiss) private var dismiss
  @State private var moment: Moment?
  @State private var crit = ""
  @State private var text = ""

  var body: some View {
    NavigationStack {
      Form {
        if let moment { hear(moment) }
        Section {
          Picker("About", selection: $crit) {
            ForEach(about, id: \.id) { Text($0.name).tag($0.id) }
            Text("General").tag("")
          }
          TextField("Comment", text: $text, axis: .vertical).lineLimit(3...10).writingToolsBehavior(.disabled)
            .onChange(of: text) { if text.count > 1000 { text = String(text.prefix(1000)) } }
        }
        if open.comment != nil {
          Button("Delete Comment", systemImage: "trash", role: .destructive) { done("") }
        }
      }
      .navigationTitle("Comment at \(moment?.time ?? "")")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
        ToolbarItem(placement: .confirmationAction) { Button("Save") { done(text) } }
      }
    }
    .presentationDetents([.medium, .large])
    .task {
      (crit, text) = (open.comment?.crit ?? "", open.comment?.text ?? "")
      await move(to: open.at)
    }
    .onChange(of: player.at) { if let moment, player.playing, player.at >= moment.to { player.pause() } }
    .onDisappear { player.pause() }
  }

  private func hear(_ moment: Moment) -> some View {
    Section {
      Button("Hear \(moment.window) Again", systemImage: "play.fill") { player.play(from: moment.from) }
      HStack {
        Button("5 s Earlier", systemImage: "minus") { nudge(-5000) }
        Spacer()
        Button("5 s Later", systemImage: "plus") { nudge(5000) }
      }
      .buttonStyle(.bordered)
    } footer: {
      Text(moment.where)
    }
  }

  private func nudge(_ by: Int) {
    Task {
      await move(to: (moment?.at ?? open.at) + by)
      if let moment { player.play(from: moment.from) }
    }
  }

  private func move(to at: Int) async { moment = await teacher.grade("moment", page.aid, page.sid, at) ?? moment }

  /// Saved, then closed; a failed save keeps the sheet open with the words in it.
  private func done(_ words: String) {
    let new: [String: Any] = [
      "id": open.comment?.id ?? "", "at": moment?.at ?? open.at, "crit": crit, "text": words,
    ]
    Task { if await teacher.mark("saveMoment", page.aid, page.sid, new) != nil { dismiss() } }
  }
}
