import SwiftUI
import TeacherKit

/// A question asked before something is done, and what Yes does.
struct MenuQuestion {
  struct Words {
    let title: String
    let message: String
    let yes: String
    /// Yes loses something.
    let isDanger: Bool
    /// The other button.
    var no = Shared.cancel
  }

  let question: Words
  let yes: @MainActor () async -> Void

  init(question: Words, yes: @escaping @MainActor () async -> Void) { (self.question, self.yes) = (question, yes) }

  init(question: Rules.Question, yes: @escaping @MainActor () async -> Void) {
    self.init(
      question: Words(
        title: question.title, message: question.message, yes: question.yes, isDanger: question.isDanger), yes: yes)
  }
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
      Button(asked.question.no, role: .cancel) {}
    } message: { asked in
      Text(asked.question.message)
    }
  }
}
