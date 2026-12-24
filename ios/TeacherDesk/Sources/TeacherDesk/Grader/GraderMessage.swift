import SwiftUI
import TeacherKit

/// What was just done, with its Undo: at the top of the grading area, or at the bottom above the Overall Comment when it
/// would cover the box being typed in or the levels just pressed. It stays where it appeared until the teacher types in,
/// or presses, one under it.
struct GraderMessage: View {
  let grader: Grader
  let clear: KeptClear.Places
  /// How much of the grading area a comment of several lines is over.
  let covered: CGFloat
  @State private var isLow = false
  @State private var size = CGSize.zero

  private struct Said: Equatable {
    let told: Rules.GraderTold
    let size: CGSize
  }

  var body: some View {
    GeometryReader { room in
      if let told = grader.told {
        UndoMessage(words: told.words, undo: told.change.map { change in { grader.takeBack(change) } })
          .onGeometryChange(for: CGSize.self) {
            $0.size
          } action: {
            size = $0
          }
          .padding(.top, Look.space2)
          .padding(.bottom, covered)
          .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: isLow ? .bottom : .top)
          .onChange(of: Said(told: told, size: size), initial: true) { isLow = place(from: false, in: room) }
          .onChange(of: grader.typed) { isLow = place(from: isLow, in: room) }
          .onChange(of: clear.pressed) { isLow = place(from: isLow, in: room) }
      }
    }
  }

  private func place(from now: Bool, in room: GeometryProxy) -> Bool {
    let (box, levels) = (clear.box.map { room[$0] }, clear.levels.map { room[$0] })
    let comment = CGRect(x: 0, y: room.size.height - covered, width: room.size.width, height: covered)
    func covers(_ isLow: Bool, _ parts: [CGRect?]) -> Bool {
      let top = isLow ? comment.minY - size.height : Look.space2
      let message = CGRect(
        x: (room.size.width - size.width) / 2, y: top, width: size.width, height: size.height - UndoMessage.under)
      return parts.contains { $0?.intersects(message) == true }
    }
    let both = [now, !now]
    return both.first { !covers($0, [box, levels, comment]) } ?? both.first { !covers($0, [box]) } ?? now
  }
}

/// Where the box being typed in and the levels just pressed are.
struct KeptClear: PreferenceKey {
  struct Places {
    var box, levels: Anchor<CGRect>?
    /// Sent with where the levels are, so a press is never placed by the levels pressed before it.
    var pressed: Grader.Pressed?
  }

  static var defaultValue: Places { Places() }

  static func reduce(value: inout Places, nextValue: () -> Places) {
    let next = nextValue()
    value.box = value.box ?? next.box
    if next.pressed != nil { (value.levels, value.pressed) = (next.levels, next.pressed) }
  }
}

extension View {
  /// A box, while it has the keyboard.
  func keptClear(_ isTypedIn: Bool) -> some View {
    anchorPreference(key: KeptClear.self, value: .bounds) { KeptClear.Places(box: isTypedIn ? $0 : nil) }
  }

  /// A row's levels, when they were the last pressed.
  func keptClear(_ pressed: Grader.Pressed?) -> some View {
    anchorPreference(key: KeptClear.self, value: .bounds) {
      KeptClear.Places(levels: pressed == nil ? nil : $0, pressed: pressed)
    }
  }
}
