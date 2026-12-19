import StudentAPI
import SwiftUI

/// Write It Here: one box, saved as the student types.
struct WritingView: View {
  @Bindable var draft: Writing
  @FocusState private var typing: Bool

  var body: some View {
    Group {
      if draft.status == .opening {
        ProgressView("Opening your writing…").frame(maxWidth: .infinity, maxHeight: .infinity)
      } else if draft.status == .unopened {
        ContentUnavailableView {
          Label("Your Writing Didn’t Open", systemImage: "wifi.exclamationmark")
        } description: {
          Text("Check your internet and try again.")
        } actions: {
          Button("Try Again", systemImage: "arrow.clockwise") { Task { await draft.open() } }.buttonStyle(.borderedProminent)
        }
      } else if draft.canEdit {
        VStack(alignment: .leading, spacing: 0) {
          if let message = draft.message { Message(text: message).padding(.horizontal, 16).padding(.bottom, 12) }
          TextEditor(text: $draft.text)
            .focused($typing)
            .scrollContentBackground(.hidden)
            .contentMargins(12, for: .scrollContent)
            .background(.white)
            .accessibilityLabel("Your Writing")
          if draft.count > Writing.most - 5000 {
            Text("\(draft.count.formatted()) of 60,000 characters").font(.footnote).foregroundStyle(Color.ink2).padding(12)
          }
        }
        .frame(maxWidth: 720)
        .onAppear { typing = true }
      } else {
        Screen {
          Text("This has bold words, lists or a table, so it can be read and handed in here. Change it on the web page, at fullvision.ca/s.")
            .padding(.top, 8)
          Card { WritingText(writing: draft.body) }
        }
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(Color.page)
    .navigationTitle("Your Writing")
    .navigationBarTitleDisplayMode(.inline)
    .toolbar {
      ToolbarItem(placement: .primaryAction) { Text(status).font(.subheadline).foregroundStyle(Color.ink2).fixedSize() }
        .sharedBackgroundVisibility(.hidden)
    }
    .alert("Changed on Another Device", isPresented: .constant(draft.other != nil)) {
      Button("Keep This One") { Task { await draft.keepThisOne() } }
      Button("Use the Other One") { draft.useTheOther() }
    } message: {
      Text("Keep what is on this screen, or use what you wrote on the other device?")
    }
    .onDisappear { Task { await draft.save() } }
  }

  private var status: String {
    switch draft.status {
    case .opening, .unopened: ""
    case .saved: draft.isUnsaved ? "Saving…" : "Saved"
    case .saving: "Saving…"
    case .unsaved: "Not Saved"
    }
  }
}

struct WritingText: View {
  let writing: WritingBody

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      ForEach(Array(writing.lines.enumerated()), id: \.offset) { Text($1) }
    }
    .textSelection(.enabled)
  }
}
