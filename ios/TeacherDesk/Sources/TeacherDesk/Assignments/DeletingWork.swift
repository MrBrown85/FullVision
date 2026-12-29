import SwiftUI
import TeacherKit

private typealias Labels = Rules.RubricBankLabels

/// Deleting a piece of work: it asks, then moves it to Recently Deleted with all that is its own
/// (features/assignments/web/useDeleting.ts).
extension AssignmentsModel {
  /// `then` once it is gone, for where the keyboard goes. On the cards it is the heading after it, or the one before.
  func delete(_ id: Door.AssessmentId, then: (@MainActor () -> Void)? = nil) {
    inTurn { [self] in
      // What is still typed on it is saved, so Restore brings it back too.
      await boxes.finish()
      guard let answer = try? await rules.cardMenuChose(classId, id: id, line: "delete", isSure: false),
        let question = answer.question
      else { return }
      asked = MenuQuestion(question: question) { [self] in
        let next = headBeside(id)
        guard let told = (try? await rules.cardMenuChose(classId, id: id, line: "delete", isSure: true))?.told
        else { return }
        if results.openOn == id { results.close() }
        tell(told)
        lastDeleted = told.change
        if let then { then() } else { nextHead = next }
      }
    }
  }

  private func headBeside(_ id: Door.AssessmentId) -> String? {
    let groups = (shown?.folders.map(\.cards) ?? []) + [shown?.loose ?? []]
    for cards in groups {
      guard let at = cards.firstIndex(where: { $0.id == id }) else { continue }
      return cards.indices.contains(at + 1) ? cards[at + 1].key : at > 0 ? cards[at - 1].key : nil
    }
    return nil
  }

  /// ⌘Z does what the message's Undo does while it is up. After that it puts back the last piece deleted, until the page
  /// is left.
  var hasUndo: Bool { told?.change != nil || lastDeleted != nil }

  func undo() {
    if told?.change != nil { return takeBack() }
    guard let change = lastDeleted else { return }
    lastDeleted = nil
    inTurn { [desk] in _ = try? await desk.door.undoChange(change) }
  }
}

/// Asks before a rubric goes, with every assessment that loses it. Return and Escape are Cancel
/// (features/rubric-bank/web/DeleteBox.tsx).
struct DeleteRubricBox: View {
  let classId: Door.ClassId
  let id: Door.RubricId
  let delete: (Door.RubricId) -> Void
  @Environment(Desk.self) private var desk
  @Environment(\.shutsBox) private var dismiss
  @State private var deletion: Rules.RubricDeletion?

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      if let deletion {
        Text(deletion.title).font(.system(size: Look.textLg, weight: .bold)).accessibilityAddTraits(.isHeader)
        Text(deletion.message)
        if !deletion.uses.isEmpty { uses(deletion.uses) }
        if !deletion.warning.isEmpty {
          Text(deletion.warning)
            .fontWeight(deletion.losesScores ? .semibold : .regular)
            .foregroundStyle(deletion.losesScores ? Look.danger : Look.text2)
        }
        if !deletion.linked.isEmpty { Text(deletion.linked).foregroundStyle(Look.text2) }
        HStack {
          Spacer()
          Button(Labels.deleteRubric, role: .destructive) {
            dismiss()
            delete(id)
          }
          Button(Labels.cancel) { dismiss() }.keyboardShortcut(.defaultAction)
        }
      } else {
        ProgressView().frame(maxWidth: .infinity)
      }
    }
    .fixedSize(horizontal: false, vertical: true)
    .padding(Look.space5)
    .frame(width: 520)
    .onExitCommand { dismiss() }
    .task(id: desk.version) {
      let now = (try? await desk.door.rules.readDeletion(classId, rubricId: id)) ?? nil
      if let now { deletion = now } else { dismiss() }
    }
  }

  private func uses(_ uses: [Rules.RubricLosing]) -> some View {
    ScrollView {
      VStack(spacing: 0) {
        ForEach(uses) { use in
          HStack {
            Text(use.title).bold()
            Spacer(minLength: Look.space3)
            Text(use.about).foregroundStyle(Look.text2)
          }
          .padding(.horizontal, Look.space3)
          .padding(.vertical, Look.space2)
          Look.dividerSubtle.frame(height: 1)
        }
      }
    }
    .frame(height: min(260, CGFloat(uses.count) * 34))
    .overlay { RoundedRectangle(cornerRadius: Look.radius).strokeBorder(Look.dividerMedium) }
  }
}
