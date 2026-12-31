import FullVisionKit
import SwiftUI
import TeacherKit

/// The page to mark, its tools under it, and who sees the marks over it.
struct MarkUpView: View {
  let work: MarkUp
  /// The page it closed on.
  let closed: (Int) -> Void
  @Environment(Teacher.self) private var teacher
  @Environment(\.dismiss) private var dismiss
  @Environment(\.scenePhase) private var scene

  var body: some View {
    NavigationStack {
      ZStack {
        Color.page.ignoresSafeArea()
        if let image = work.image { PageCanvas(work: work, image: image).id(work.at) } else { ProgressView() }
      }
      .safeAreaInset(edge: .top, spacing: 0) { lines }
      .safeAreaInset(edge: .bottom, spacing: 0) { ToolRow(work: work) }
      .navigationTitle(work.files.count > 1 ? "Page \(work.at + 1) of \(work.files.count)" : "Mark Up")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar { buttons }
    }
    .task {
      teacher.saveTyped["mark up"] = { [weak work = work, weak teacher = teacher] in
        if let teacher { _ = await work?.save(teacher) }
      }
      await work.open(teacher)
    }
    .onChange(of: scene) { if scene != .active { Task { _ = await work.save(teacher) } } }
    .sheet(item: Bindable(work).note) { note in NoteSheet(note: note) { work.write(note, $0) } }
  }

  private var lines: some View {
    VStack(spacing: 2) {
      if !work.message.isEmpty { Text(work.message).foregroundStyle(Color.missing).fontWeight(.semibold) }
      Text(work.sees).foregroundStyle(Color.ink2)
    }
    .font(.footnote)
    .multilineTextAlignment(.center)
    .frame(maxWidth: .infinity)
    .padding(8)
  }

  @ToolbarContentBuilder private var buttons: some ToolbarContent {
    ToolbarItemGroup(placement: .topBarLeading) {
      Button("Undo", systemImage: "arrow.uturn.backward") { work.undo() }.disabled(!work.canUndo)
      Button("Redo", systemImage: "arrow.uturn.forward") { work.redo() }.disabled(!work.canRedo)
    }
    ToolbarItemGroup(placement: .topBarTrailing) {
      if work.files.count > 1 {
        Button("Previous Page", systemImage: "chevron.left") { Task { await work.go(to: work.at - 1, teacher) } }
          .disabled(work.at == 0)
        Button("Next Page", systemImage: "chevron.right") { Task { await work.go(to: work.at + 1, teacher) } }
          .disabled(work.at == work.files.count - 1)
      }
      Button("Done") {
        Task {
          guard await work.save(teacher) else { return }
          closed(work.at)
          dismiss()
        }
      }
      .fontWeight(.semibold)
    }
  }
}

/// The tools, then the colour the next mark is made in.
private struct ToolRow: View {
  @Bindable var work: MarkUp

  var body: some View {
    VStack(spacing: 8) {
      HStack(spacing: 4) {
        ForEach(MarkUp.Tool.allCases, id: \.self) { tool in
          Button {
            work.tool = tool
          } label: {
            Image(systemName: tool.icon).font(.title3)
              .foregroundStyle(work.tool == tool ? .white : Color.ink)
              .frame(maxWidth: .infinity, minHeight: 44)
              .background(work.tool == tool ? Color.action : .clear, in: .rect(cornerRadius: 10))
              .contentShape(.rect)
          }
          .accessibilityLabel(tool.name)
          .accessibilityAddTraits(work.tool == tool ? .isSelected : [])
          .accessibilityRemoveTraits(work.tool == tool ? [] : .isSelected)
          .accessibilityShowsLargeContentViewer { Label(tool.name, systemImage: tool.icon) }
        }
      }
      HStack(spacing: 20) {
        ForEach(Door.Ink.allCases, id: \.self) { ink in
          Button {
            work.color = ink
          } label: {
            Circle().fill(MarkedPage.color(ink.kit)).frame(width: 26, height: 26)
              .padding(4)
              .overlay { if work.color == ink { Circle().stroke(Color.ink, lineWidth: 2.5) } }
              .frame(width: 44, height: 44)
              .contentShape(.rect)
          }
          .accessibilityLabel(ink.rawValue.capitalized)
          .accessibilityAddTraits(work.color == ink ? .isSelected : [])
        }
      }
      .accessibilityElement(children: .contain)
      .accessibilityLabel("Colour")
    }
    .buttonStyle(.plain)
    .padding(.horizontal, 12)
    .padding(.vertical, 8)
    .background(.bar)
    .overlay(alignment: .top) { Color.hairline.frame(height: 0.5) }
  }
}

private struct NoteSheet: View {
  let note: MarkUp.Note
  let save: (String) -> Void
  @Environment(\.dismiss) private var dismiss
  @State private var text = ""
  @FocusState private var typing: Bool

  var body: some View {
    NavigationStack {
      Form {
        TextField("Note", text: $text, axis: .vertical).lineLimit(4...10).focused($typing)
          .writingToolsBehavior(.disabled)
          .onChange(of: text) { if text.count > 500 { text = String(text.prefix(500)) } }
        if !note.isNew {
          Button("Delete Note", systemImage: "trash", role: .destructive) {
            save("")
            dismiss()
          }
        }
      }
      .navigationTitle(note.isNew ? "Add Note" : "Edit Note")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
        ToolbarItem(placement: .confirmationAction) {
          Button("Save") {
            save(text)
            dismiss()
          }
          .accessibilityLabel(note.isNew ? "Add Note" : "Save Note")
        }
      }
    }
    .halfSheet([.medium])
    .onAppear { (text, typing) = (note.text, true) }
  }
}
