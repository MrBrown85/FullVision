import SwiftUI
import TeacherKit

/// Where the keyboard and VoiceOver go once something on the quiz's card has changed: to it, or to what took its place.
extension QuizMaker {
  enum Landing: Hashable {
    case row(String), evidence(String), box(String), addPicture
  }

  /// The keyboard goes there as soon as it is drawn. What isn't drawn soon is let go of.
  func land(on place: Landing) {
    landed += 1
    landing = place
    let mine = landed
    Task {
      try? await Task.sleep(for: .milliseconds(600))
      if landed == mine { landing = nil }
    }
  }

  /// Goes up when `place` is to have the keyboard, and is 0 otherwise.
  func asks(_ place: Landing) -> Int { landing == place ? landed : 0 }

  /// The line taken away leaves the keyboard in the one after it, or the last.
  func landAfter(_ id: String, in ids: [String]) {
    guard let at = ids.firstIndex(of: id), ids.count > 1 else { return }
    land(on: .box(at + 1 < ids.count ? ids[at + 1] : ids[at - 1]))
  }

  /// Nil when the keyboard is better left where it is.
  static func landing(from was: Rules.MakerShown, to now: Rules.MakerShown) -> Landing? {
    guard was.isHere, now.isHere, was.preview == nil, now.preview == nil else { return nil }
    if was.showing != now.showing {
      return now.showing.isEmpty ? was.side?.evidence.first(where: \.isOn).map { .evidence($0.id) } : nil
    }
    let (before, after) = (was.rows.map(\.key), now.rows.map(\.key))
    var place: String?
    if let gone = before.firstIndex(where: { !after.contains($0) }) {
      place = after.isEmpty ? nil : after[min(gone, after.count - 1)]
    } else if !was.undo.isEmpty, now.undo.isEmpty {
      place = after.first { !before.contains($0) }
    } else if !was.open.isEmpty, now.open.isEmpty, after.contains(was.open) {
      place = was.open
    }
    return place == now.open ? nil : place.map(Landing.row)
  }
}

extension View {
  /// A button the keyboard can be put on, though macOS keeps it for boxes and lists. Return and Space press it.
  func lands(_ asked: Int, press: @escaping () -> Void) -> some View { modifier(Lands(asked: asked, press: press)) }
}

private struct Lands: ViewModifier {
  let asked: Int
  let press: () -> Void
  @FocusState private var isIn: Bool
  @AccessibilityFocusState private var isRead: Bool

  func body(content: Content) -> some View {
    content
      .focusable(false)
      .accessibilityFocused($isRead)
      .background {
        Color.clear.contentShape(.rect).focusable().focused($isIn)
          .onKeyPress(keys: [.return, .space], phases: .down) { _ in
            press()
            return .handled
          }
          .accessibilityHidden(true)
      }
      .onChange(of: asked, initial: true) { _, now in if now > 0 { Task { (isIn, isRead) = (true, true) } } }
  }
}

/// What stopped Save, for the first box under it to take the keyboard.
@MainActor
final class QuizStop {
  let words: String
  private var isTaken = false
  init(_ words: String) { self.words = words }

  func take() -> Bool {
    defer { isTaken = true }
    return !isTaken
  }
}

extension EnvironmentValues {
  @Entry var quizStop: QuizStop?
  /// Save stopped at this part of the form.
  @Entry var stopHere: QuizStop?
}
