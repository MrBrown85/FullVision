import FullVisionKit
import SwiftUI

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
struct BankComment: Decodable, Equatable, Sendable { let text: String, label: String, tone: Int }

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
            Text(comment.label).font(.subheadline.weight(.semibold)).foregroundStyle(LevelLook(comment.tone).text)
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
    .presentationDetents([.medium, .large])
    .task { comments = await load() }
  }
}

/// A criterion's comment, and the line for one student alone under it (teacher-mobile/crit-own.ts).
struct RowComment: View {
  let page: GradePage
  let row: GradeRow
  let open: Bool
  @Environment(Teacher.self) private var teacher
  @State private var ownOpen: Set<String> = []

  var body: some View {
    let lines = row.own.filter { !$0.text.isEmpty || ownOpen.contains($0.sid) || ($0.label.isEmpty && open) }
    // On a member's own row the line is theirs alone, so it is the only box.
    let alone = row.own.count == 1 && row.own[0].label.isEmpty
    if !alone, open || !row.comment.isEmpty {
      TypedField(
        key: "\(page.id)/\(row.sid)/\(row.id)", label: "Comment on \(row.name)", saved: row.comment, limit: 500,
        bank: { try? await teacher.read("bank", page.aid, row.sid, row.id) },
        save: { await teacher.mark("setCriterionComment", page.aid, row.sid, row.id, $0) != nil })
      if row.comment.isEmpty, !row.suggest.isEmpty {
        Button(row.suggest, systemImage: "arrow.counterclockwise") {
          Task { await teacher.mark("setCriterionComment", page.aid, row.sid, row.id, row.suggest) }
        }
        .buttonStyle(.bordered)
        .buttonBorderShape(.roundedRectangle(radius: 10))
        .accessibilityHint("Uses the last comment you wrote here")
      }
    }
    ForEach(lines, id: \.sid) { own in
      if !own.label.isEmpty { Text(own.label).font(.subheadline.weight(.semibold)) }
      TypedField(
        key: "\(page.id)/\(own.sid)/\(row.id)/own", label: own.label.isEmpty ? "Comment for \(own.name)" : own.label,
        saved: own.text, limit: 500
      ) { await teacher.mark("setOwnLine", page.aid, own.sid, row.id, $0) != nil }
    }
    let rest = row.own.filter { own in !own.label.isEmpty && !lines.contains { $0.sid == own.sid } }
    if open || !row.comment.isEmpty, !rest.isEmpty {
      Text("Line for One Student").font(.subheadline).foregroundStyle(Color.ink2)
      Flow {
        ForEach(rest, id: \.sid) { own in
          Button(own.name) { ownOpen.insert(own.sid) }
            .buttonStyle(.bordered)
            .buttonBorderShape(.roundedRectangle(radius: 10))
            .accessibilityLabel(own.label)
        }
      }
    }
  }
}
