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
      .background { Unbordered() }
      .fixedSize()
      .offset(y: 1)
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

/// Takes the border off the system's date field it is behind.
struct Unbordered: NSViewRepresentable {
  func makeNSView(context: Context) -> Behind { Behind() }
  func updateNSView(_ view: Behind, context: Context) { view.find() }

  final class Behind: NSView {
    override func viewDidMoveToWindow() {
      super.viewDidMoveToWindow()
      find()
      // The field may come into the window after this.
      DispatchQueue.main.async { [weak self] in self?.find() }
    }

    /// SwiftUI has given the field its own figures again, and with them another size.
    override func setFrameSize(_ size: NSSize) {
      let was = frame.size
      super.setFrameSize(size)
      if size != was { DispatchQueue.main.async { [weak self] in self?.find() } }
    }

    override func hitTest(_ point: NSPoint) -> NSView? { nil }

    func find() {
      guard window != nil else { return }
      let here = convert(bounds, to: nil)
      var above = superview
      while let one = above {
        if let field = field(in: one, at: here) {
          (field.isBordered, field.isBezeled, field.drawsBackground) = (false, false, false)
          field.presentsCalendarOverlay = true
          let size =
            switch field.controlSize {
            case .large: Look.textMd
            case .regular: Look.textBase
            default: Look.textSm
            }
          let figures = Typeface.figures(size)
          if field.font != figures {
            field.font = figures
            field.invalidateIntrinsicContentSize()
          }
          return
        }
        above = one.superview
      }
    }

    private func field(in view: NSView, at place: NSRect) -> NSDatePicker? {
      if let field = view as? NSDatePicker {
        return field.convert(field.bounds, to: nil).intersects(place) ? field : nil
      }
      return view.subviews.lazy.compactMap { self.field(in: $0, at: place) }.first
    }
  }
}
