import SwiftUI
import TeacherKit

private typealias Labels = Rules.StudentLabels

extension View {
  /// Reads the page, and again whenever `asked` changes. When `read` throws, the page says that the class didn't load,
  /// and can be tried again. What the page rules know went wrong, they say themselves.
  func reads(_ asked: some Equatable, _ read: @escaping @MainActor () async throws -> Void) -> some View {
    modifier(PageReads(asked: asked, read: read))
  }
}

private struct PageReads<Asked: Equatable>: ViewModifier {
  struct Try: Equatable {
    let asked: Asked
    let count: Int
  }

  let asked: Asked
  let read: @MainActor () async throws -> Void
  @Environment(Desk.self) private var desk
  @State private var hasFailed = false
  @State private var tries = 0

  func body(content: Content) -> some View {
    VStack(spacing: 0) {
      if hasFailed {
        OfflineLine()
        NothingToShow(title: Labels.failed, hint: Labels.failedWhy) {
          hasFailed = false
          tries += 1
          Task { try? await desk.door.trySavingAgain() }
        }
        .frame(maxHeight: .infinity)
      } else {
        content
      }
    }
    .task(id: Try(asked: asked, count: tries)) {
      do {
        try await read()
        if !Task.isCancelled { hasFailed = false }
      } catch {
        // A newer read has its own answer, and an engine that was stopped has another in its place.
        if !Task.isCancelled, error as? Engine.Failure != .stopped { hasFailed = true }
      }
    }
  }
}
