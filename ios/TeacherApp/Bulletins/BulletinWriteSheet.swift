import FullVisionKit
import PhotosUI
import SwiftUI

/// Write a Bulletin, and Edit Bulletin on a sent one (teacher-mobile/bulletins-write.ts).
struct BulletinWriteSheet: View {
  let model: Bulletins
  @Bindable var draft: BulletinDraft
  let pieces: [BulletinFeed.Piece]
  /// The class's date, the first a reminder can stay pinned to.
  let today: String
  @Environment(\.dismiss) private var dismiss
  @State private var returned: [ReturnedBulletin] = []
  @State private var replacing: ReturnedBulletin?
  @FocusState private var writing: Bool

  var body: some View {
    NavigationStack {
      Form {
        if draft.editing == nil { notPosted }
        // A header, not a row, so the form does not trim the switch's corners.
        Section {
        } header: {
          Switcher(
            name: "Kind of bulletin", chosen: $draft.isReminder,
            choices: [("Announcement", false), ("Reminder", true)]
          )
          .textCase(nil).listRowInsets(EdgeInsets())
        }
        Section("Words") {
          TextField("Words", text: $draft.words, prompt: Text(verbatim: ""), axis: .vertical)
            .lineLimit(3...10)
            .accessibilityLabel("Words")
            .focused($writing)
            .onChange(of: draft.words) {
              if draft.words.count > BulletinDraft.wordsMost {
                draft.words = String(draft.words.prefix(BulletinDraft.wordsMost))
              }
            }
        }
        if draft.isReminder { reminder }
        link
        BulletinFilesSection(draft: draft)
        Section { Toggle("Let Students React", isOn: $draft.reactions) }
        if !draft.message.isEmpty {
          Section { Text(draft.message).foregroundStyle(Color.ink).accessibilityAddTraits(.updatesFrequently) }
        }
      }
      .navigationTitle(draft.editing == nil ? "Write a Bulletin" : "Edit Bulletin")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar { bar }
    }
    .interactiveDismissDisabled(draft.busy)
    .task { await opened() }
    .onDisappear { if !draft.busy { draft.message = "" } }
    .alert("Put It Back in the Box?", isPresented: .presence($replacing), presenting: replacing) { back in
      Button("Keep What I Have", role: .cancel) {}
      Button("Put It Back") { Task { await putBack(back) } }
    } message: { _ in
      Text("The box holds words you have not posted. What is in the box now is replaced.")
    }
  }

  @ToolbarContentBuilder private var bar: some ToolbarContent {
    ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() }.disabled(draft.busy) }
    ToolbarItem(placement: .confirmationAction) {
      if draft.busy {
        ProgressView().accessibilityLabel("Sending")
      } else {
        Button(draft.editing == nil ? "Post" : "Save") {
          Task {
            let done = draft.editing == nil ? await model.post(draft) : await model.save(draft)
            if done { dismiss() }
          }
        }
        .fontWeight(.semibold)
      }
    }
  }

  private var reminder: some View {
    Section {
      if draft.asksUntil {
        Toggle("Stays Pinned Until", isOn: $draft.hasUntil)
        if draft.hasUntil {
          DatePicker(
            "Last Day", selection: $draft.until, in: (BulletinDraft.day.date(from: today) ?? .now)...,
            displayedComponents: .date)
        }
      }
      Picker("Linked To", selection: $draft.piece) {
        Text("None").tag("")
        ForEach(pieces, id: \.id) { Text($0.title).tag($0.id) }
      }
    }
  }

  private var link: some View {
    Section {
      if draft.linkOn {
        TextField("Link", text: $draft.linkURL, prompt: Text("https://"))
          .keyboardType(.URL)
          .textInputAutocapitalization(.never)
          .autocorrectionDisabled()
          .accessibilityLabel("Link")
        TextField("Link Name", text: $draft.linkName, prompt: Text("Link Name (Optional)"))
          .accessibilityLabel("Link Name")
      } else {
        Button("Add a Link", systemImage: "link") { draft.linkOn = true }
      }
    }
  }

  // MARK: Not posted

  private var notPosted: some View {
    ForEach(returned) { back in
      Section {
        let words = back.words.count > 60 ? back.words.prefix(59) + "…" : back.words
        Text("Not posted: “\(words)”" + (back.message.isEmpty ? "" : " " + back.message))
        Button("Put It Back in the Box") {
          if draft.isEmpty { Task { await putBack(back) } } else { replacing = back }
        }
        Button("Dismiss") { Task { await drop(back) } }
      }
    }
  }

  /// A bulletin that was not posted comes back into an empty box; into one holding words it is only offered.
  private func opened() async {
    if draft.editing == nil {
      returned = await model.returned()
      if !draft.busy, draft.isEmpty, let last = returned.last {
        await putBack(last)
        draft.message =
          "This bulletin was not posted, so its words are back in the box."
          + (last.message.isEmpty ? "" : " " + last.message)
      }
    }
    writing = draft.words.isEmpty
  }

  private func putBack(_ back: ReturnedBulletin) async {
    draft.fill(back)
    draft.message = ""
    await drop(back)
  }

  private func drop(_ back: ReturnedBulletin) async {
    await model.dropReturned(back.key)
    returned.removeAll { $0.key == back.key }
  }
}
