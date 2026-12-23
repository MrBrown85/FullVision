import SwiftUI
import TeacherKit

/// A question asked before something is done, and what Yes does.
struct MenuQuestion {
  let question: Rules.Question
  let yes: @MainActor () async -> Void
}

/// Puts the question over the page (ui/useQuestion.tsx).
struct AsksFirst: ViewModifier {
  @Binding var asked: MenuQuestion?

  func body(content: Content) -> some View {
    content.alert(
      asked?.question.title ?? "",
      isPresented: Binding {
        asked != nil
      } set: { isAsking in
        if !isAsking { asked = nil }
      },
      presenting: asked
    ) { asked in
      Button(asked.question.yes, role: asked.question.isDanger ? .destructive : nil) {
        Task { await asked.yes() }
      }
      Button(Shared.cancel, role: .cancel) {}
    } message: { asked in
      Text(asked.question.message)
    }
  }
}
