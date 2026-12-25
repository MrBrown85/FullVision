import AppKit
import Metal
import QuartzCore
import Testing

@testable import TeacherDesk

/// Whether the arrow beside + New Assessment opens to a click, and which way of drawing a window works with the screen
/// off.
extension GradebookPictures {
  @Test(.enabled(if: folder != nil)) func takesTheProbe() async throws {
    let desk = try await PageInWindow.demoDesk(try OneMac())
    let page = PageInWindow(desk, at: .page(.assignments))
    defer { page.close() }
    let window = page.spoken.window
    try await desk.door.setAssignView(.assess)
    try await until { page.has("+ New Assessment") }
    try await Task.sleep(for: .seconds(3))
    let content = try #require(window.contentView)
    print("PROBE window", window.frame, content.frame, "key", window.isKeyWindow)
    for menu in content.all(NSPopUpButton.self) {
      let box = menu.convert(menu.bounds, to: nil)
      guard box.minY > 700 else { continue }
      let mid = NSPoint(x: box.midX, y: box.midY)
      let hit = content.superview?.hitTest(mid)
      print(
        "PROBE menu", box, menu.accessibilityLabel() ?? "-", menu.menu?.items.map(\.title) ?? [], "clear",
        menu.isTransparent, "hit", hit.map { String(describing: type(of: $0)) } ?? "none")
      try window.click(at: mid, 1)
      try await Task.sleep(for: .milliseconds(400))
      let panels = (window.childWindows ?? []).compactMap { $0 as? MenuPanel }
      print("PROBE opened", panels.map { $0.board.lines.map(\.title) })
      if panels.isEmpty { continue }
      try window.click(at: NSPoint(x: 500, y: 20), 1)
      try await Task.sleep(for: .milliseconds(300))
      print("PROBE shut", (window.childWindows ?? []).isEmpty)
    }
    let size = content.bounds.size
    let old = try #require(content.bitmapImageRepForCachingDisplay(in: content.bounds))
    content.cacheDisplay(in: content.bounds, to: old)
    try write(old, "probe-cache")
    let root = try #require(content.layer)
    let drawn = try #require(
      NSBitmapImageRep(
        bitmapDataPlanes: nil, pixelsWide: Int(size.width * 2), pixelsHigh: Int(size.height * 2), bitsPerSample: 8,
        samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0,
        bitsPerPixel: 0))
    let context = try #require(NSGraphicsContext(bitmapImageRep: drawn)).cgContext
    context.scaleBy(x: 2, y: 2)
    if content.isFlipped {
      context.translateBy(x: 0, y: size.height)
      context.scaleBy(x: 1, y: -1)
    }
    root.render(in: context)
    try write(drawn, "probe-layer")
    try write(try rendered(root, size), "probe-renderer")
  }

  private func rendered(_ root: CALayer, _ size: NSSize) throws -> NSBitmapImageRep {
    let (wide, high) = (Int(size.width * 2), Int(size.height * 2))
    let device = try #require(MTLCreateSystemDefaultDevice())
    let asked = MTLTextureDescriptor.texture2DDescriptor(
      pixelFormat: .bgra8Unorm, width: wide, height: high, mipmapped: false)
    asked.usage = [.renderTarget, .shaderRead]
    asked.storageMode = .shared
    let texture = try #require(device.makeTexture(descriptor: asked))
    let space = try #require(CGColorSpace(name: CGColorSpace.sRGB))
    let renderer = CARenderer(mtlTexture: texture, options: [kCARendererColorSpace: space])
    let holder = CALayer()
    holder.frame = CGRect(x: 0, y: 0, width: wide, height: high)
    let (above, at) = (root.superlayer, root.superlayer?.sublayers?.firstIndex(of: root))
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    let scaled = CALayer()
    scaled.bounds = CGRect(origin: .zero, size: size)
    scaled.position = CGPoint(x: wide / 2, y: high / 2)
    scaled.transform = CATransform3DMakeScale(2, 2, 1)
    scaled.addSublayer(root)
    holder.addSublayer(scaled)
    renderer.layer = holder
    renderer.bounds = holder.frame
    CATransaction.commit()
    CATransaction.flush()
    renderer.beginFrame(atTime: CACurrentMediaTime(), timeStamp: nil)
    renderer.addUpdate(renderer.bounds)
    renderer.render()
    renderer.endFrame()
    if let queue = device.makeCommandQueue(), let work = queue.makeCommandBuffer() {
      work.commit()
      work.waitUntilCompleted()
    }
    Thread.sleep(forTimeInterval: 0.2)
    if let above { above.insertSublayer(root, at: UInt32(at ?? 0)) }
    var bytes = [UInt8](repeating: 0, count: wide * high * 4)
    texture.getBytes(&bytes, bytesPerRow: wide * 4, from: MTLRegionMake2D(0, 0, wide, high), mipmapLevel: 0)
    let info = CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue
    let context = try #require(
      CGContext(
        data: &bytes, width: wide, height: high, bitsPerComponent: 8, bytesPerRow: wide * 4, space: space,
        bitmapInfo: info))
    return NSBitmapImageRep(cgImage: try #require(context.makeImage()))
  }
}
