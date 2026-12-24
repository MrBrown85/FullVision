import SwiftUI
import TeacherKit

private typealias Labels = Rules.GraderLabels

extension Grader {
  /// Return for Revision, open for this grade.
  struct Revising: Identifiable {
    let id = UUID()
    let cell: Door.Cell
    let whatToFix: String
    /// The whole of it, or one criterion. None with nothing to choose.
    let choices: [Rules.ReviseChoice]
  }

  /// '' once it has gone, or what to say.
  func askForRevision(_ cell: Door.Cell, _ asks: Door.RevisionAsk) async -> String {
    let said = (try? await desk.door.askForRevision(cell, asks: asks)) ?? ""
    await read()
    return said
  }
}

/// Return for Revision: what to fix, by when, and which part. All of it can be left empty
/// (features/grader/web/ReviseBox.tsx).
struct ReviseSheet: View {
  let revising: Grader.Revising
  let grader: Grader
  @Environment(\.dismiss) private var dismiss
  @State private var whatToFix = ""
  @State private var hasDay = false
  @State private var day = Calendar.current.date(byAdding: .day, value: 7, to: .now) ?? .now
  @State private var row: Door.RowId?
  @State private var said = ""
  @State private var isSending = false

  private static let longest = 2000

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space4) {
      Text(Labels.returnForRevision).font(.system(size: Look.textXl, weight: .semibold))
        .accessibilityAddTraits(.isHeader)
      Form {
        TextField(Labels.whatToFix, text: $whatToFix, prompt: Text(Labels.optional), axis: .vertical)
          .lineLimit(3...8)
          .onChange(of: whatToFix) {
            if whatToFix.utf16.count > Self.longest { whatToFix = String(whatToFix.prefix(Self.longest)) }
          }
        LabeledContent(Labels.reviseBy) {
          HStack {
            Toggle(Labels.reviseBy, isOn: $hasDay).toggleStyle(.checkbox).labelsHidden()
            DatePicker(Labels.reviseBy, selection: $day, displayedComponents: .date).labelsHidden().disabled(!hasDay)
          }
        }
        if !revising.choices.isEmpty {
          Picker(Labels.revise, selection: $row) {
            ForEach(revising.choices, id: \.rowId) { Text($0.name).tag($0.rowId) }
          }
        }
      }
      if !said.isEmpty { Text(said).font(.system(size: Look.textSm)).foregroundStyle(Look.danger) }
      HStack {
        Spacer()
        Button(Labels.cancel, role: .cancel) { dismiss() }.keyboardShortcut(.cancelAction)
        Button(isSending ? Labels.returning : Labels.returnForRevision, action: send)
          .buttonStyle(.borderedProminent)
          .keyboardShortcut(.defaultAction)
      }
      .disabled(isSending)
    }
    .padding(Look.space5)
    .frame(width: 520)
    .interactiveDismissDisabled(isSending)
    .spoken(said)
    .onAppear { whatToFix = revising.whatToFix }
  }

  private func send() {
    guard !isSending else { return }
    isSending = true
    let asks = Door.RevisionAsk(whatToFix: whatToFix, reviseBy: hasDay ? Self.written(day) : "", rowId: row)
    Task {
      said = await grader.askForRevision(revising.cell, asks)
      isSending = false
      if said.isEmpty { dismiss() }
    }
  }

  /// "2026-11-10", the day the teacher picked wherever they are.
  private static func written(_ day: Date) -> String {
    let parts = Calendar.current.dateComponents([.year, .month, .day], from: day)
    return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
  }
}
