import SwiftUI
import TeacherKit

private typealias Labels = Rules.StudentLabels

extension View {
  /// Reads the page, and again whenever `asked` changes. When `read` throws, the page says that the class didn't load,
  /// and can be tried again. What the page rules know went wrong, they say themselves.
  ///
  /// It goes on the page's own content, inside its `.sheet`, `.onDisappear` and other tasks: those are the page's, and
  /// have to go on while the message shows. `about` is who the page shows, when it stays up from one to the next: a
  /// failure is only ever theirs. `again` is what Try Again does before it reads.
  func reads(
    _ asked: some Equatable, about: AnyHashable = 0, again: @escaping @MainActor () -> Void = {},
    _ read: @escaping @MainActor () async throws -> Void
  ) -> some View {
    modifier(PageReads(asked: asked, about: about, again: again, read: read))
  }
}

private struct PageReads<Asked: Equatable>: ViewModifier {
  struct Try: Equatable {
    let asked: Asked
    let count: Int
  }

  let asked: Asked
  let about: AnyHashable
  let again: @MainActor () -> Void
  let read: @MainActor () async throws -> Void
  @Environment(Desk.self) private var desk
  /// Who the last read failed for.
  @State private var failed: AnyHashable?
  @State private var tries = 0

  func body(content: Content) -> some View {
    let hasFailed = failed == about
    // The page stays under the message, as the teacher left it: what is open or half typed is there when a read works.
    return
      content
      .opacity(hasFailed ? 0 : 1)
      .disabled(hasFailed)
      .accessibilityHidden(hasFailed)
      .overlay { if hasFailed { message } }
      .task(id: Try(asked: asked, count: tries)) {
        do {
          try await read()
          if !Task.isCancelled { failed = nil }
        } catch {
          // A newer read has its own answer, and an engine that was stopped has another in its place.
          if !Task.isCancelled, error as? Engine.Failure != .stopped { failed = about }
        }
      }
  }

  private var message: some View {
    VStack(spacing: 0) {
      OfflineLine()
      NothingToShow(title: Labels.failed, hint: Labels.failedWhy) {
        failed = nil
        again()
        tries += 1
        Task { try? await desk.door.trySavingAgain() }
      }
      .frame(maxHeight: .infinity)
    }
  }
}
