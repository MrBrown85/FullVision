import FullVisionKit
import SwiftUI
import TeacherKit

/// Comment at 5:06: Hear the few seconds again, move the moment, what it is about, and the words.
struct MomentSheet: View {
  let page: GradePage
  let open: RecordingView.Open
  let about: [Rules.PhoneAbout]
  let player: WholePlayer
  @Environment(Grading.self) private var grading
  @Environment(\.dismiss) private var dismiss
  @State private var moment: Rules.PhoneMomentAt?
  @State private var row: Door.RowId?
  @State private var text = ""

  var body: some View {
    NavigationStack {
      Form {
        if let moment { hear(moment) }
        Section {
          Picker("About", selection: $row) {
            ForEach(about, id: \.rowId) { Text($0.name).tag(Door.RowId?.some($0.rowId)) }
            Text("General").tag(Door.RowId?.none)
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
    .halfSheet()
    .task {
      (row, text) = (open.comment?.rowId, open.comment?.text ?? "")
      await move(to: open.at)
    }
    .onChange(of: player.at) { if let moment, player.playing, player.at >= Int(moment.to) { player.pause() } }
    .onDisappear { player.pause() }
  }

  private func hear(_ moment: Rules.PhoneMomentAt) -> some View {
    Section {
      Button("Hear \(moment.heard) Again", systemImage: "play.fill") { player.play(from: Int(moment.from)) }
      HStack {
        Button("5 s Earlier", systemImage: "minus") { nudge(-5000) }
        Spacer()
        Button("5 s Later", systemImage: "plus") { nudge(5000) }
      }
      .buttonStyle(.bordered)
    } footer: {
      Text(moment.place)
    }
  }

  private func nudge(_ by: Double) {
    Task {
      await move(to: (moment?.at ?? open.at) + by)
      if let moment { player.play(from: Int(moment.from)) }
    }
  }

  private func move(to at: Double) async {
    guard let cell = grading.cell(page) else { return }
    moment = (try? await grading.rules.readPhoneMoment(cell, at: at)) ?? moment
  }

  /// Saved, then closed; a failed save keeps the sheet open with the words in it.
  private func done(_ words: String) {
    guard let cell = grading.cell(page) else { return }
    let typed = Rules.PhoneMomentTyped(
      id: open.comment?.id, at: moment?.at ?? open.at, rowId: row, text: words)
    let new = Door.MomentId(rawValue: "rc" + UUID().uuidString.lowercased().prefix(12))
    Task { if (try? await grading.rules.phoneMomentLeft(cell, typed: typed, newId: new)) == true { dismiss() } }
  }
}
