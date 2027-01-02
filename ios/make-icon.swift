import AppKit

// Draws an app's icon: FullVision's four bars under a big letter, 1024 px.
//   swift ios/make-icon.swift T 0B4FB3 ios/TeacherApp/Assets.xcassets/AppIcon.appiconset/icon.png
//   swift ios/make-icon.swift S 0073E6 ios/StudentApp/Assets.xcassets/AppIcon.appiconset/icon.png
// T on a deeper blue for teachers, S on FullVision's own blue for students (Colin, Dec 20 2026).
let args = CommandLine.arguments
let letter = args[1], out = args[3]
func color(_ hex: String, _ alpha: CGFloat = 1) -> NSColor {
  let v = Int(hex, radix: 16)!
  return NSColor(
    srgbRed: CGFloat((v >> 16) & 255) / 255, green: CGFloat((v >> 8) & 255) / 255, blue: CGFloat(v & 255) / 255,
    alpha: alpha)
}
let size = 1024
// No alpha channel: the App Store refuses an icon that has one.
let rep = NSBitmapImageRep(
  bitmapDataPlanes: nil, pixelsWide: size, pixelsHigh: size, bitsPerSample: 8, samplesPerPixel: 3, hasAlpha: false,
  isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 32)!
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
color(args[2]).setFill()
NSRect(x: 0, y: 0, width: size, height: size).fill()

// The four bars, in the proportions of FullVision's own icon (width 9, gap 3, round ends),
// small along the bottom and centred under the letter. `unit` is one of favicon.svg's units.
let unit: CGFloat = 7
let bars: [(h: CGFloat, a: CGFloat)] = [(12, 0.5), (20, 0.68), (28, 0.85), (36, 1)]
let left = (CGFloat(size) - 45 * unit) / 2
for (i, bar) in bars.enumerated() {
  NSColor.white.withAlphaComponent(bar.a).setFill()
  let rect = NSRect(x: left + CGFloat(i) * 12 * unit, y: 150, width: 9 * unit, height: bar.h * unit)
  NSBezierPath(roundedRect: rect, xRadius: 4.5 * unit, yRadius: 4.5 * unit).fill()
}

// The letter, white, heavy and rounded, above the bars.
let base = NSFont.systemFont(ofSize: 440, weight: .heavy)
let font = base.fontDescriptor.withDesign(.rounded).flatMap { NSFont(descriptor: $0, size: 440) } ?? base
let words = NSAttributedString(string: letter, attributes: [.font: font, .foregroundColor: NSColor.white])
let box = words.boundingRect(with: NSSize(width: 1024, height: 1024), options: [.usesDeviceMetrics])
words.draw(at: NSPoint(x: (CGFloat(size) - box.width) / 2 - box.minX, y: 452 - box.minY))

NSGraphicsContext.current = nil
try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: out))
