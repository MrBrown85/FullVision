import FullVisionKit
import SwiftUI
import TeacherKit

/// A box the teacher writes in. It saves a moment after the last key, and before anything leaves the card. With a
/// `bank`, From the Bank fills it from the rubric's own comments, most used first.
struct TypedField: View {
  /// The page and the row: where unsaved words are kept.
  let key: String
  let label: String
  let saved: String
  var titled = false
  var limit = Int.max
  /// Nil from it when the read failed: the sheet shows nothing rather than an empty bank.
  var bank: (() async -> [BankComment]?)?
  /// False when it failed: the words stay, to be saved again.
  let save: (String) async -> Bool
  @Environment(Grading.self) private var grading
  @State private var text = ""
  @State private var choosing = false
  @FocusState private var typing: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      if titled { Text(label).font(.headline).accessibilityHidden(true) }
      TextField("Comment", text: $text, axis: .vertical)
        .lineLimit(titled ? 2...8 : 1...8)
        .focused($typing)
        .writingToolsBehavior(.disabled)
        .modifier(Field())
        .accessibilityLabel(label)
      if bank != nil {
        Button("From the Bank", systemImage: "tray.full") { choosing = true }
          .font(.subheadline.weight(.semibold))
          .frame(minHeight: 44)
      }
    }
    .onAppear { text = grading.unsaved(key) ?? saved }
    .onChange(of: saved) { if !typing { text = saved } }
    .onChange(of: text) {
      if text.count > limit { text = String(text.prefix(limit)) }
      if text != saved { grading.type(key, text) { [text] in await save(text) } }
    }
    .onChange(of: typing) { if !typing { Task { await grading.saveTyped() } } }
    .sheet(isPresented: $choosing) { BankSheet(load: bank ?? { [] }) { text = $0 } }
  }
}

/// One of the rubric's kept comments, with the student's name in it.
struct BankComment: Equatable, Sendable {
  let text: String
  /// Its level, or Overall. '' for none said.
  let label: String
  let tone: Int
}

struct BankSheet: View {
  let load: () async -> [BankComment]?
  let choose: (String) -> Void
  @Environment(\.dismiss) private var dismiss
  @State private var comments: [BankComment]?

  var body: some View {
    NavigationStack {
      List(comments ?? [], id: \.text) { comment in
        Button {
          choose(comment.text)
          dismiss()
        } label: {
          VStack(alignment: .leading, spacing: 4) {
            if !comment.label.isEmpty {
              Text(comment.label).font(.subheadline.weight(.semibold)).foregroundStyle(LevelLook(comment.tone).text)
            }
            Text(comment.text).foregroundStyle(Color.ink)
          }
        }
      }
      .overlay {
        if comments?.isEmpty == true {
          ContentUnavailableView(
            "No Comments Yet", systemImage: "tray", description: Text("Add comments to this rubric on the computer."))
        }
      }
      .navigationTitle("From the Bank")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
    }
    .halfSheet()
    .task { comments = await load() }
  }
}

/// A criterion's comment, and the lines for one student alone under it.
struct RowComment: View {
  let page: GradePage
  let row: Rules.PhoneRow
  let comment: Rules.PhoneRowComment
  let open: Bool
  @Environment(Grading.self) private var grading
  @State private var ownOpen: Set<Door.StudentId> = []

  var body: some View {
    let lines = row.alone.filter { !$0.text.isEmpty || ownOpen.contains($0.studentId) }
    if open || !comment.text.isEmpty {
      TypedField(
        key: "\(page.id)/\(row.studentId.rawValue)/\(row.rowId.rawValue)", label: comment.label, saved: comment.text,
        limit: 500, bank: { await grading.bank(page, row) },
        save: { await save($0, row.studentId, comment.which) })
      if comment.text.isEmpty, !comment.last.isEmpty {
        Button(comment.last, systemImage: "arrow.counterclockwise") {
          Task { await save(comment.last, row.studentId, comment.which) }
        }
        .buttonStyle(.bordered)
        .buttonBorderShape(.roundedRectangle(radius: 10))
        .accessibilityHint("Uses the last comment you wrote here")
      }
    }
    ForEach(lines, id: \.studentId) { own in
      Text(own.label).font(.subheadline.weight(.semibold))
      TypedField(
        key: "\(page.id)/\(own.studentId.rawValue)/\(row.rowId.rawValue)/own", label: own.label, saved: own.text,
        limit: 500
      ) { await save($0, own.studentId, own.which) }
    }
    let rest = row.alone.filter { own in !lines.contains { $0.studentId == own.studentId } }
    if open || !comment.text.isEmpty, !rest.isEmpty {
      Text("Line for One Student").font(.subheadline).foregroundStyle(Color.ink2)
      Flow {
        ForEach(rest, id: \.studentId) { own in
          Button(own.called) { ownOpen.insert(own.studentId) }
            .buttonStyle(.bordered)
            .buttonBorderShape(.roundedRectangle(radius: 10))
            .accessibilityLabel(own.label)
        }
      }
    }
  }

  @discardableResult
  private func save(_ text: String, _ student: Door.StudentId, _ which: Door.RowComment) async -> Bool {
    await grading.save(page, student) { rules, cell, _ in
      try await rules.phoneRowCommentLeft(cell, rowId: row.rowId, which: which, text: text)
    } != nil
  }
}
