import FullVisionKit
import StudentAPI
import SwiftUI

/// Write in FullVision: a word processor (RichEditor), saved as the student types.
struct WritingView: View {
  @Bindable var draft: Writing
  @State private var choosingWord = false
  /// A Word file waiting for Replace, when there is writing already.
  @State var word: WordFile.Read?
  @State private var refused: String?

  var body: some View {
    Group {
      if draft.status == .opening {
        ProgressView("Loading Writing…").frame(maxWidth: .infinity, maxHeight: .infinity)
      } else if draft.status == .unopened {
        DidNotLoad(title: "Writing Not Loaded") { await draft.open() }
      } else {
        VStack(alignment: .leading, spacing: 0) {
          if let message = draft.message { Message(text: message).padding(.horizontal, 16).padding(.bottom, 12) }
          RichEditor(draft: draft).background(.white)
          if draft.count > Writing.most - 5000 {
            Text("\(draft.count.formatted()) of 60,000 characters").font(.footnote).foregroundStyle(Color.ink2).padding(
              12)
          }
        }
        .frame(maxWidth: 720)
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(Color.page)
    .navigationTitle("Writing")
    .navigationBarTitleDisplayMode(.inline)
    .toolbar {
      ToolbarItem(placement: .primaryAction) { Text(status).font(.subheadline).foregroundStyle(Color.ink2).fixedSize() }
        .sharedBackgroundVisibility(.hidden)
      ToolbarItem(placement: .primaryAction) {
        Menu("More", systemImage: "ellipsis") {
          Button("Open Word File", systemImage: "doc.badge.arrow.up") { choosingWord = true }
        }
        .tint(.ink)
      }
    }
    .fileImporter(isPresented: $choosingWord, allowedContentTypes: [.wordDocument]) { chosen in
      guard case .success(let url) = chosen else { return }
      do throws(WordFile.Refused) {
        let read = try WordFile.read(url)
        if draft.hasWords { word = read } else { draft.bringIn(read) }
      } catch {
        refused = error.words
      }
    }
    .confirmationDialog(
      "Replace Writing?", isPresented: .init(get: { word != nil }, set: { if !$0 { word = nil } }),
      titleVisibility: .visible
    ) {
      Button("Replace", role: .destructive) { if let word { draft.bringIn(word) } }
      Button("Cancel", role: .cancel) {}
    } message: {
      Text("The text in the Word file replaces the current writing.")
    }
    .alert(
      "File Not Opened", isPresented: .init(get: { refused != nil }, set: { if !$0 { refused = nil } })
    ) {
      Button("OK", role: .cancel) {}
    } message: {
      Text(refused ?? "")
    }
    .alert("Changed on Another Device", isPresented: .constant(draft.other != nil)) {
      Button("Keep This Version") { Task { await draft.keepThisOne() } }
      Button("Use Other Version") { draft.useTheOther() }
    } message: {
      Text("Keep the version on this screen, or use the version from the other device.")
    }
    .onDisappear { Task { await draft.save() } }
  }

  private var status: String {
    switch draft.status {
    case .opening, .unopened: ""
    // Writing over the limit is never sent, so it is not on its way.
    case .saved where draft.isUnsaved: draft.count > Writing.most ? "Not Saved" : "Saving…"
    case .saved: draft.hasWords ? "Saved" : ""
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
