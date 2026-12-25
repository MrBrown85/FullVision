import AppKit
import Metal
import QuartzCore
import Testing

/// A picture of a window while the Mac's screen is off or locked, when the screen's own copy is blank white: Core
/// Animation draws the window's layers into memory. The top bar is grey, as it is in any window that is behind.
@MainActor enum PictureInTheDark {
  static var isDark: Bool {
    let session = CGSessionCopyCurrentDictionary() as? [String: Any]
    return CGDisplayIsAsleep(CGMainDisplayID()) != 0 || session?["CGSSessionScreenIsLocked"] as? Bool == true
  }

  /// The window's content, with the top bar over it.
  static func take(_ window: NSWindow) throws -> NSBitmapImageRep {
    let content = try #require(window.contentView)
    let whole = content.superview ?? content
    // The frame's own layer draws blank here, so its parts are drawn: the page, and the bar over it.
    let bars = whole.subviews.filter { String(describing: type(of: $0)).contains("Titlebar") }
    let parts = ([content] + bars).compactMap(\.layer)
    let size = whole.bounds.size
    let (wide, high) = (Int(size.width * 2), Int(size.height * 2))
    let device = try #require(MTLCreateSystemDefaultDevice())
    let texture = try #require(device.makeTexture(descriptor: sheet(wide, high)))
    let space = try #require(CGColorSpace(name: CGColorSpace.sRGB))
    let queue = try #require(device.makeCommandQueue())
    let renderer = CARenderer(
      mtlTexture: texture, options: [kCARendererColorSpace: space, kCARendererMetalCommandQueue: queue])
    let homes = parts.map { ($0, $0.superlayer, $0.superlayer?.sublayers?.firstIndex(of: $0) ?? 0) }
    let board = CALayer()
    still {
      board.bounds = CGRect(origin: .zero, size: size)
      board.position = CGPoint(x: wide / 2, y: high / 2)
      // Its first line is at the bottom otherwise.
      board.transform = CATransform3DMakeScale(2, -2, 1)
      window.effectiveAppearance.performAsCurrentDrawingAppearance {
        board.backgroundColor = window.backgroundColor.cgColor
      }
      parts.forEach(board.addSublayer)
      let holder = CALayer()
      holder.frame = CGRect(x: 0, y: 0, width: wide, height: high)
      holder.addSublayer(board)
      (renderer.layer, renderer.bounds) = (holder, holder.frame)
    }
    renderer.beginFrame(atTime: CACurrentMediaTime(), timeStamp: nil)
    renderer.addUpdate(renderer.bounds)
    renderer.render()
    renderer.endFrame()
    let last = queue.makeCommandBuffer()
    last?.commit()
    last?.waitUntilCompleted()
    still {
      for (part, home, at) in homes { home?.insertSublayer(part, at: UInt32(at)) }
    }
    let part = content.convert(content.bounds, to: nil)
    let place = CGRect(
      x: part.minX * 2, y: (size.height - part.maxY) * 2, width: part.width * 2, height: part.height * 2)
    let screen = NSBitmapImageRep(cgImage: try #require(try picture(texture, space).cropping(to: place)))
    screen.size = content.bounds.size
    return screen
  }

  private static func still(_ change: () -> Void) {
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    change()
    CATransaction.commit()
    CATransaction.flush()
  }

  private static func sheet(_ wide: Int, _ high: Int) -> MTLTextureDescriptor {
    let asked = MTLTextureDescriptor.texture2DDescriptor(
      pixelFormat: .bgra8Unorm, width: wide, height: high, mipmapped: false)
    (asked.usage, asked.storageMode) = ([.renderTarget, .shaderRead], .shared)
    return asked
  }

  private static func picture(_ texture: MTLTexture, _ space: CGColorSpace) throws -> CGImage {
    let (wide, high) = (texture.width, texture.height)
    let context = try #require(
      CGContext(
        data: nil, width: wide, height: high, bitsPerComponent: 8, bytesPerRow: wide * 4, space: space,
        bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue))
    texture.getBytes(
      try #require(context.data), bytesPerRow: wide * 4, from: MTLRegionMake2D(0, 0, wide, high), mipmapLevel: 0)
    return try #require(context.makeImage())
  }
}
