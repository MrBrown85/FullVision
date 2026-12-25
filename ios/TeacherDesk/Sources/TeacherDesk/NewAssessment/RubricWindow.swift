import SwiftUI
import TeacherKit

/// The rubric editor in a window: for a rubric of the class's, a copy of one, or a new one. Escape never closes it, and it
/// asks before what was written is lost (web/rubric/EditorWindow.tsx).
struct RubricWindowSheet: View {
  /// Saves what is in it. Answers whether it was saved.
  let save: () async -> Bool
  @Environment(Desk.self) private var desk
  @Environment(\.dismiss) private var dismiss
  @State private var shown: Rules.RubricWindow?
  @State private var asked: MenuQuestion?
  @State private var turns = FormTurns()
  private var turn: Task<Void, Never>? {
    get { turns.last }
    nonmutating set { turns.last = newValue }
  }

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      if let shown {
        Text(shown.title).font(.system(size: Look.textXl, weight: .bold)).accessibilityAddTraits(.isHeader)
        if !shown.note.isEmpty {
          Text(shown.note).foregroundStyle(Look.noticeText).fixedSize(horizontal: false, vertical: true)
            .spoken(shown.note)
        }
        ScrollView {
          RubricEditor(shown: shown.editor, isWindow: true, act: did) {
            await turn?.value
            return (try? await desk.door.rules.rubricRowAsk($0)) ?? nil
          } cancel: {
            leave()
          } save: {
            Task {
              await turn?.value
              guard (try? await desk.door.rules.rubricWindowReady()) == true, await save() else { return }
              dismiss()
            }
          }
          .padding(2)
        }
      }
    }
    .padding(Look.space5)
    .frame(width: 1100, height: 700)
    .interactiveDismissDisabled()
    .modifier(HearsUndo())
    .environment(\.formTurns, turns)
    .modifier(AsksFirst(asked: $asked))
    .task(id: desk.version) { shown = (try? await desk.door.rules.readRubricWindow()) ?? shown }
  }

  private func did(_ act: Rules.RubricAct) {
    let last = turn
    turn = Task {
      await last?.value
      if let now = (try? await desk.door.rules.rubricWindowDid(act)) ?? nil { shown = now }
    }
  }

  private func leave() {
    Task {
      await turn?.value
      guard let ask = shown?.discard else { return close() }
      let question = Rules.Question.of(title: ask.title, message: ask.message, yes: ask.yes, isDanger: true)
      asked = MenuQuestion(question: question) { close() }
    }
  }

  private func close() {
    dismiss()
    Task { try? await desk.door.rules.rubricWindowClosed() }
  }
}
