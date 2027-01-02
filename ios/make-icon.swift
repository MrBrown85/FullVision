import AppKit

// Draws the apps' icon: FullVision's own icon (favicon.svg), 1024 px: four bars on blue. The teachers' and the students' look the same, as no one
// has both (Colin, Jan 1 2027).
//   swift ios/make-icon.swift ios/TeacherApp/Assets.xcassets/AppIcon.appiconset/icon.png \
//     ios/StudentApp/Assets.xcassets/AppIcon.appiconset/icon.png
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
// Lighter at the top. iOS rounds the corners itself.
NSGradient(starting: color("2B95FF"), ending: color("005FD0"))!
  .draw(in: NSRect(x: 0, y: 0, width: size, height: size), angle: -90)

// The four bars, in the proportions of FullVision's own icon (width 9, gap 3, round ends), in the middle. `unit` is one of
// favicon.svg's units.
let unit: CGFloat = 14
let bars: [(h: CGFloat, a: CGFloat)] = [(12, 0.5), (20, 0.68), (28, 0.85), (36, 1)]
let left = (CGFloat(size) - 45 * unit) / 2
for (i, bar) in bars.enumerated() {
  NSColor.white.withAlphaComponent(bar.a).setFill()
  let rect = NSRect(x: left + CGFloat(i) * 12 * unit, y: (CGFloat(size) - 36 * unit) / 2, width: 9 * unit, height: bar.h * unit)
  NSBezierPath(roundedRect: rect, xRadius: 4.5 * unit, yRadius: 4.5 * unit).fill()
}

NSGraphicsContext.current = nil
let icon = rep.representation(using: .png, properties: [:])!
for out in CommandLine.arguments.dropFirst() { try! icon.write(to: URL(fileURLWithPath: out)) }
