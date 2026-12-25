import AppKit
import SwiftUI
import TeacherKit

/// A box to type in: white, with an edge, and a blue ring while it is typed in (ui/TextBox.module.css, ui/Field.tsx).
/// `controlSize(.large)` is the size of a form's boxes, 40 high. `FieldSize` is for a page whose web box is another.
struct DeskField: TextFieldStyle {
  var isWrong = false
  var size: FieldSize?

  // The name SwiftUI gives it.
  func _body(configuration: TextField<Self._Label>) -> some View {
    configuration.textFieldStyle(.plain).modifier(OneLineStays()).modifier(FieldEdge(isWrong: isWrong, own: size))
  }
}

extension TextFieldStyle where Self == DeskField {
  static var house: DeskField { DeskField() }
  /// What is in it can't be saved as it is.
  static func house(isWrong: Bool = false, size: FieldSize? = nil) -> DeskField {
    DeskField(isWrong: isWrong, size: size)
  }
}

/// How big a box to type in is.
struct FieldSize {
  var height = Look.controlH
  var corner = Look.radiusSm
  var words = Look.textBase
  /// Beside the words, and over and under them.
  var side: CGFloat = 10
  var above: CGFloat = 6

  static let small = FieldSize(height: 28, corner: 6, words: Look.textSm, side: Look.space2, above: 3)
  static let regular = FieldSize()
  static let large = FieldSize(height: 40, corner: 10, words: Look.textMd, side: 14)
  /// The comment under a student's scores (Assignments).
  static let comment = FieldSize(height: 36, corner: 10, words: Look.textMd, side: Look.space3)
  /// Several lines in a form (New Assessment's Description).
  static let lines = FieldSize(height: 40, corner: 10, words: Look.textMd, side: 14, above: 12)
}

/// The edge, for a box of another kind too.
struct FieldEdge: ViewModifier {
  var isWrong = false
  /// The page's own size. Else it goes by `controlSize`.
  var own: FieldSize?

  @Environment(\.controlSize) private var control
  @Environment(\.isEnabled) private var isEnabled
  @FocusState private var isTyping: Bool

  func body(content: Content) -> some View {
    let size = size
    let shape = RoundedRectangle(cornerRadius: size.corner)
    content
      .focused($isTyping)
      .background { HintInk() }
      .font(.system(size: size.words))
      .foregroundStyle(Look.text)
      .padding(.horizontal, size.side)
      .padding(.vertical, size.above)
      .frame(minHeight: size.height)
      .background {
        shape.fill(isEnabled ? Look.surface : Look.bgSecondary)
          .onTapGesture { isTyping = true }
          .pointerStyle(.horizontalText)
      }
      .overlay { shape.strokeBorder(isWrong ? Look.danger : isTyping ? Look.active : Look.border) }
      .ringed(shape, isTyping)
      .opacity(isEnabled ? 1 : 0.6)
      .animation(Look.easeOut(0.2), value: isTyping)
  }

  private var size: FieldSize {
    if let own { return own }
    return switch control {
    case .large, .extraLarge: .large
    case .small, .mini: .small
    default: .regular
    }
  }
}

/// A box told to have one line has its words 2 points higher until it is typed in. It has one line without being told.
private struct OneLineStays: ViewModifier {
  func body(content: Content) -> some View {
    content.transformEnvironment(\.lineLimit) { if $0 == 1 { $0 = nil } }
  }
}

extension View {
  /// The soft blue ring outside a box that has the keyboard.
  fileprivate func ringed(_ shape: RoundedRectangle, _ isOn: Bool) -> some View {
    overlay {
      RoundedRectangle(cornerRadius: shape.cornerSize.width + 3)
        .strokeBorder(Look.active.opacity(isOn ? 0.15 : 0), lineWidth: 3)
        .padding(-3)
        .allowsHitTesting(false)
    }
  }
}

/// The look of a box to search in: grey, with a magnifier, and white with the blue ring while it is typed in
/// (ui/SearchBox.module.css). A page whose box needs more than `SearchField` gives its own this.
struct SearchLook: TextFieldStyle {
  /// Room at the end for the × and a button of the page's own.
  var atEnd = Look.space6

  // The name SwiftUI gives it.
  func _body(configuration: TextField<Self._Label>) -> some View {
    configuration.textFieldStyle(.plain).modifier(OneLineStays()).modifier(SearchEdge(atEnd: atEnd))
  }
}

extension TextFieldStyle where Self == SearchLook {
  static var search: SearchLook { SearchLook() }
  /// With a page's own button in its end, that wide, after the ×: Filter.
  static func search(button width: CGFloat) -> SearchLook { SearchLook(atEnd: Look.space6 + width) }
}

private struct SearchEdge: ViewModifier {
  let atEnd: CGFloat
  @FocusState private var isTyping: Bool

  func body(content: Content) -> some View {
    let shape = RoundedRectangle(cornerRadius: Look.radiusSm)
    content
      .focused($isTyping)
      .background { HintInk() }
      .font(.system(size: Look.textBase))
      .foregroundStyle(Look.text)
      .padding(.leading, 28)
      .padding(.trailing, atEnd)
      .frame(height: Look.controlH)
      .overlay(alignment: .leading) {
        Image(systemName: "magnifyingglass")
          .font(.system(size: 13))
          .foregroundStyle(Look.text3)
          .padding(.leading, 9)
          .allowsHitTesting(false)
          .accessibilityHidden(true)
      }
      .background {
        shape.fill(isTyping ? Look.surface : Look.controlFill)
          .onTapGesture { isTyping = true }
          .pointerStyle(.horizontalText)
      }
      .overlay { shape.strokeBorder(isTyping ? Look.active : .clear).allowsHitTesting(false) }
      .ringed(shape, isTyping)
      .animation(Look.easeOut(0.2), value: isTyping)
  }
}

/// A box to search in, with an × while there is something in it (ui/SearchBox.tsx). Escape clears it, and from an empty
/// one gives the keyboard back.
struct SearchField: View {
  let label: String
  let hint: String
  @Binding var text: String
  var takesKeyboard = false
  /// Room after the × for a button the page lays over the end.
  var button: CGFloat = 0
  @FocusState private var hasKeyboard: Bool

  var body: some View {
    TextField(hint, text: $text)
      .textFieldStyle(.search(button: button))
      .focused($hasKeyboard)
      .accessibilityLabel(label)
      .overlay(alignment: .trailing) {
        if !text.isEmpty {
          ClearSearch {
            text = ""
            hasKeyboard = true
          }
          .padding(.trailing, button)
        }
      }
      .onExitCommand {
        if !text.isEmpty {
          text = ""
        } else if let box = NSApp.keyWindow as? BoxWindow {
          box.cancel()  // Nothing to clear, so it is the box's.
        } else {
          hasKeyboard = false
        }
      }
      .onAppear { if takesKeyboard { hasKeyboard = true } }
  }
}

/// The × at the end of a search box.
struct ClearSearch: View {
  let press: () -> Void

  var body: some View {
    Button(Rules.GradebookLabels.clearSearch, systemImage: "xmark", action: press)
      .labelStyle(.iconOnly)
      .buttonStyle(.quiet)
      .font(.system(size: 11, weight: .medium))
      .foregroundStyle(Look.text2)
      .frame(width: 24, height: 24)
      .padding(.trailing, 2)
      .help(Rules.GradebookLabels.clearSearch)
  }
}
