#if !os(macOS)
import SwiftUI

// The Mac's names for what UIKit has too, so the grid's drawing is written once (Gradebook/Ink.swift and the files
// that draw with it). Nothing here works out a size, a colour or a word.
typealias NSRect = CGRect
typealias NSPoint = CGPoint
typealias NSSize = CGSize
typealias NSColor = UIColor
typealias NSFont = UIFont
typealias NSBezierPath = UIBezierPath

extension UIColor {
  static var labelColor: UIColor { .label }

  convenience init(srgbRed red: Double, green: Double, blue: Double, alpha: Double) {
    self.init(red: red, green: green, blue: blue, alpha: alpha)
  }
}

extension Color {
  init(nsColor: UIColor) { self.init(uiColor: nsColor) }
}

extension UIBezierPath {
  convenience init(roundedRect box: CGRect, xRadius: CGFloat, yRadius: CGFloat) {
    self.init(
      roundedRect: box, byRoundingCorners: .allCorners, cornerRadii: CGSize(width: xRadius, height: yRadius))
  }

  func line(to point: CGPoint) { addLine(to: point) }
}

extension CGRect {
  func fill(using mode: CGBlendMode) { UIRectFillUsingBlendMode(self, mode) }
}

extension CGBlendMode {
  static var sourceOver: CGBlendMode { .normal }
}

extension NSAttributedString {
  func draw(with box: CGRect, options: NSStringDrawingOptions) { draw(with: box, options: options, context: nil) }

  func boundingRect(with room: CGSize, options: NSStringDrawingOptions) -> CGRect {
    boundingRect(with: room, options: options, context: nil)
  }
}

// What a page asks of the Mac's pointer and keyboard. The iPad has no such thing, so it asks for nothing.
enum MacPointer { case link }

extension View {
  func pointerStyle(_ style: MacPointer) -> some View { self }
  func onExitCommand(perform leave: () -> Void) -> some View { self }
}

extension ToggleStyle where Self == SwitchToggleStyle {
  static var checkbox: SwitchToggleStyle { .switch }
}
#endif
