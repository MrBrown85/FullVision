import SwiftUI
import TeacherKit

private typealias Labels = Rules.ReportingLabels

/// A sentence for My Bank: one of the comment's, or a new one on the Comment Bank's sheet
/// (features/reporting/web/OwnBox.tsx).
struct OwnBox: View {
  enum Start: Equatable {
    /// One of the comment's, by its place.
    case comment(Double)
    case begun(Rules.OwnDraft)
  }

  let place: Rules.CommentPlace
  let start: Start
  let model: WriteCommentsModel
  let close: () -> Void
  /// The sentence's id in the bank, and the part it is in.
  var onKept: (String, Rules.BankPart) -> Void = { _, _ in }
  @State private var draft: Rules.OwnDraft?
  @State private var shown: Rules.OwnShown?
  @State private var parts: [Rules.CaseNamed] = []
  @State private var named: [Rules.BankPartNamed] = []
  @FocusState private var hasKeyboard: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      TextField(Labels.ownLabel, text: text, axis: .vertical)
        .labelsHidden()
        .textFieldStyle(.roundedBorder)
        .lineLimit(2...6)
        .focused($hasKeyboard)
        .onSubmit(keep)
      if let shown, !shown.isBound { under(shown) }
      if let shown {
        if !shown.savedAs.isEmpty {
          Text("\(Labels.savedAs) \(shown.savedAs)")
          Text(shown.offered)
        }
        ForEach(shown.advice, id: \.self) { Text($0).foregroundStyle(Look.noticeText) }
      }
      HStack {
        Spacer()
        Button(Shared.cancel, action: close)
        Button(isNew ? named.first { $0.id == draft?.part }?.addName ?? Labels.save : Labels.save, action: keep)
          .buttonStyle(.borderedProminent)
          .disabled(shown?.canKeep != true)
      }
    }
    .font(.system(size: Look.textSm))
    .fixedSize(horizontal: false, vertical: true)
    .padding(Look.space3)
    .background(Look.bg, in: .rect(cornerRadius: 10))
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.ownLabel)
    .onExitCommand(perform: close)
    .task { await begin() }
    .task(id: draft) {
      guard let draft else { return }
      let read = try? await model.rules.readOwnDraft(place, draft: draft)
      if !Task.isCancelled, let read { shown = read }
    }
  }

  private var isNew: Bool { if case .begun = start { true } else { false } }

  private var text: Binding<String> {
    Binding {
      draft?.text ?? ""
    } set: {
      draft?.text = $0
    }
  }

  private func begin() async {
    parts = (try? await model.rules.readOwnParts()) ?? []
    named = (try? await model.rules.readBankParts()) ?? []
    switch start {
    case .comment(let at): draft = (try? await model.rules.ownBegun(place, at: at)) ?? nil
    case .begun(let begun): draft = begun
    }
    hasKeyboard = true
  }

  /// The part the sentence belongs under, and which students it is for.
  @ViewBuilder private func under(_ shown: Rules.OwnShown) -> some View {
    if !shown.refused.isEmpty { Text(shown.refused) }
    HStack(spacing: Look.space3) {
      Picker(
        Labels.belongsUnder,
        selection: Binding {
          draft?.part.rawValue ?? ""
        } set: { id in
          guard let part = Rules.BankPart(rawValue: id) else { return }
          draft?.part = part
          draft?.caseId = ""
        }
      ) { ForEach(parts, id: \.id) { Text($0.name).tag($0.id) } }
      Picker(
        Labels.usedFor,
        selection: Binding {
          draft?.caseId ?? ""
        } set: {
          draft?.caseId = $0
        }
      ) {
        Text(Labels.anyStudent).tag("")
        ForEach(shown.cases, id: \.id) { Text($0.name).tag($0.id) }
      }
    }
    .controlSize(.small)
  }

  private func keep() {
    guard let draft, shown?.canKeep == true else { return }
    Task {
      guard let id = try? await model.rules.ownKept(place, draft: draft), !id.isEmpty else { return }
      onKept(id, draft.part)
      close()
    }
  }
}
