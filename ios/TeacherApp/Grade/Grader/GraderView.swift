import FullVisionKit
import SwiftUI
import TeacherKit

/// The grader on one assessment, at `student` when one is named. Students opens it from a piece of work.
struct GraderView: View {
  let assessment: String
  var student: String?
  /// Only the work waiting to be graded.
  var waiting = false
  /// These students, in this order: the Work Wall's, or a scan's.
  var order: [String]?
  /// `student`'s own pieces, the ones to grade and then the ones not in, in place of the class.
  var pieces = false
  @Environment(Teacher.self) private var teacher
  @Environment(\.dismiss) private var dismiss
  @Environment(\.scenePhase) private var scene
  @Environment(\.undoManager) private var undo
  @State private var grading: Grading?

  var body: some View {
    Group {
      if let grading, grading.loaded {
        cards(grading).environment(grading).modifier(Asking(grading: grading))
      } else {
        ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
      }
    }
    .background(Color.page)
    .navigationBarTitleDisplayMode(.inline)
    .toolbarVisibility(.hidden, for: .tabBar)
    .toolbar { if let grading, grading.loaded { GraderBar(grading: grading) } }
    .task {
      guard grading == nil else { return }
      let new = Grading(teacher: teacher)
      await new.open(assessment, at: student, waiting: waiting, order: order, pieces: pieces)
      grading = new
      teacher.saveTyped["grader"] = { [weak new] in await new?.leave() }
    }
    .task(id: teacher.version) { await grading?.readPages() }
    .onDisappear {
      Task {
        await grading?.leave()
        undo?.removeAllActions()
      }
    }
    .onChange(of: scene) { if scene == .background { leaveApp() } }
  }

  private func cards(_ grading: Grading) -> some View {
    VStack(spacing: 0) {
      if grading.pages.count > 1 { ProgressLine(pages: grading.pages, at: grading.at).padding(.vertical, 8) }
      ScrollView(.horizontal) {
        LazyHStack(spacing: 0) {
          ForEach(grading.pages) { CardView(page: $0).containerRelativeFrame(.horizontal) }
        }
        .scrollTargetLayout()
      }
      .scrollTargetBehavior(.paging)
      .scrollIndicators(.hidden)
      .scrollPosition(id: Binding(get: { grading.at }, set: { if let at = $0 { grading.at = at } }))
      .animation(.snappy(duration: 0.35), value: grading.at)
    }
    .overlay { if let done = grading.caughtUp { CaughtUpView(done: done, finish: { dismiss() }) } }
    .overlay(alignment: .bottom) { if let said = grading.said { SaidLine(said: said).padding(.bottom, 84) } }
    .onChange(of: grading.at) { Task { await grading.saveTyped() } }
  }

  /// A held return and the last words typed are saved before iOS stops the app.
  private func leaveApp() {
    let time = UIApplication.shared.beginBackgroundTask()
    Task {
      await grading?.leave()
      UIApplication.shared.endBackgroundTask(time)
    }
  }
}

/// A segment for each card: dark once graded, blue for the one on screen.
private struct ProgressLine: View {
  let pages: [GradePage]
  let at: GradePage.ID?

  var body: some View {
    HStack(spacing: 2) {
      ForEach(pages) { page in
        Capsule().fill(page.id == at ? Color.newDot : page.graded ? Color.ink2 : Color.black.opacity(0.15))
      }
    }
    .frame(height: 4)
    .padding(.horizontal, 16)
    .accessibilityHidden(true)
  }
}

/// All Caught Up: the last card is done.
private struct CaughtUpView: View {
  let done: Rules.PhoneCaughtUp
  let finish: () -> Void
  @Environment(Grading.self) private var grading

  var body: some View {
    ContentUnavailableView {
      Label("All Caught Up", systemImage: "checkmark.circle")
    } description: {
      Text(done.line).foregroundStyle(Color.ink2)
    } actions: {
      VStack(spacing: 12) {
        if let next = done.next {
          BigButton("Grade \(next.title)", systemImage: "arrow.right", prominent: true) {
            Task {
              await grading.leave()
              await grading.open(next.id.rawValue, at: nil, waiting: true)
            }
          }
        }
        BigButton("Done", systemImage: "checkmark", action: finish)
      }
      .buttonBorderShape(.roundedRectangle(radius: 12))
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(Color.page)
  }
}

/// What was just done, with Undo while it can be undone.
private struct SaidLine: View {
  let said: Grading.Said
  @Environment(Grading.self) private var grading

  var body: some View {
    HStack(spacing: 12) {
      Text(said.text).font(.subheadline.weight(.medium)).foregroundStyle(.white)
      if said.change != nil {
        Button("Undo") { Task { await grading.undo() } }
          .font(.subheadline.bold()).foregroundStyle(.white).underline()
          .frame(minWidth: 44, minHeight: 44)
          .contentShape(.rect)
      }
    }
    .padding(.horizontal, 16)
    .frame(minHeight: 48)
    .background(Color.ink, in: .rect(cornerRadius: 12))
    .padding(.horizontal, 16)
    .onAppear { AccessibilityNotification.Announcement(said.text).post() }
  }
}

/// The one question the grader asks at a time.
private struct Asking: ViewModifier {
  @Bindable var grading: Grading

  func body(content: Content) -> some View {
    content.alert(
      grading.question?.asks.title ?? "",
      isPresented: Binding(get: { grading.question != nil }, set: { if !$0 { grading.question = nil } }),
      presenting: grading.question
    ) { question in
      Button(question.button, role: question.deletes ? .destructive : nil) { Task { await question.yes() } }
      Button(question.cancel, role: .cancel) {}
    } message: {
      Text($0.asks.message)
    }
  }
}
