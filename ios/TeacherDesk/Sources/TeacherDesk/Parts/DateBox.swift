import AppKit
import SwiftUI

/// A day to type, in the same box as words are typed in. The system's own field is inside it, without its border, so its
/// keys, what it says and the calendar it opens when it is pressed are the Mac's.
struct DateBox: DatePickerStyle {
  func makeBody(configuration: Configuration) -> some View {
    let first = configuration.minimumDate ?? .distantPast
    let last = configuration.maximumDate ?? .distantFuture
    LabeledContent {
      DatePicker(
        selection: configuration.$selection, in: first...max(first, last),
        displayedComponents: configuration.displayedComponents
      ) { configuration.label }
      .datePickerStyle(.field)
      .labelsHidden()
      .modifier(Undressed(parts: configuration.displayedComponents))
      .modifier(FieldEdge())
      .fixedSize()
    } label: {
      configuration.label
    }
  }
}

extension DatePickerStyle where Self == DateBox {
  static var house: DateBox { DateBox() }
}

/// The system's date field with no border and the house's figures. It has the size they need from the start: SwiftUI
/// measures the field as it comes, so what is beside it would move once it has them.
struct Undressed: ViewModifier {
  let parts: DatePickerComponents
  @Environment(\.controlSize) private var control
  @Environment(\.locale) private var locale

  func body(content: Content) -> some View {
    let size = Unbordered.size(control, parts, locale)
    content.background { Unbordered() }.frame(width: size.width, height: size.height).offset(y: 1)
  }
}

/// Takes the border off the system's date field it is behind, and gives it the house's figures, before it is first drawn.
private struct Unbordered: NSViewRepresentable {
  func makeNSView(context: Context) -> Behind { Behind() }
  func updateNSView(_ view: Behind, context: Context) { view.needsLayout = true }

  private struct Kind: Hashable {
    let control: ControlSize
    let parts: UInt
    let locale: Locale
  }
  private static var sizes: [Kind: CGSize] = [:]

  static func size(_ control: ControlSize, _ parts: DatePickerComponents, _ locale: Locale) -> CGSize {
    let kind = Kind(control: control, parts: UInt(parts.rawValue), locale: locale)
    if let known = sizes[kind] { return known }
    let field = NSDatePicker()
    (field.datePickerStyle, field.locale) = (.textField, locale)
    field.datePickerElements = [
      parts.contains(.date) ? .yearMonthDay : [], parts.contains(.hourAndMinute) ? .hourMinute : [],
    ]
    field.controlSize =
      switch control {
      case .large, .extraLarge: .large
      case .regular: .regular
      default: .small
      }
    Behind.dress(field)
    sizes[kind] = field.intrinsicContentSize
    return field.intrinsicContentSize
  }

  final class Behind: NSView {
    private weak var field: NSDatePicker?
    private var watch: NSKeyValueObservation?

    /// Everything round this has its place by now, and nothing is drawn yet.
    override func layout() {
      super.layout()
      find()
    }

    override func hitTest(_ point: NSPoint) -> NSView? { nil }

    private func find() {
      guard let window else { return }
      if let field, field.window === window { return Self.dress(field) }
      let here = convert(bounds, to: nil)
      var above = superview
      while let one = above {
        if let found = field(in: one, at: here) {
          field = found
          // SwiftUI gives the field its own figures again, and with them another size.
          watch = found.observe(\.font) { field, _ in
            MainActor.assumeIsolated { Self.dress(field) }
          }
          return Self.dress(found)
        }
        above = one.superview
      }
    }

    static func dress(_ field: NSDatePicker) {
      if field.isBordered || field.isBezeled || field.drawsBackground {
        (field.isBordered, field.isBezeled, field.drawsBackground) = (false, false, false)
      }
      field.presentsCalendarOverlay = true
      let size =
        switch field.controlSize {
        case .large: Look.textMd
        case .regular: Look.textBase
        default: Look.textSm
        }
      let figures = Typeface.figures(size)
      guard field.font != figures else { return }
      field.font = figures
      field.invalidateIntrinsicContentSize()
    }

    private func field(in view: NSView, at place: NSRect) -> NSDatePicker? {
      if let field = view as? NSDatePicker {
        return field.convert(field.bounds, to: nil).intersects(place) ? field : nil
      }
      return view.subviews.lazy.compactMap { self.field(in: $0, at: place) }.first
    }
  }
}
