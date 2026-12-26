import AppKit
import ImageIO
import TeacherKit

extension Door {
  /// The picture at an address the door has made, which lets go of it. It is read and decoded away from the main thread:
  /// an `NSImage` made from bytes is only decoded as it is drawn, and each photo then held the page still.
  func takePicture(_ address: String) async -> NSImage? {
    let decoded = await Task.detached { [self] in take(address).flatMap(Self.decoded) }.value
    try? await letGo(address)
    return decoded.map { NSImage(cgImage: $0, size: .zero) }
  }

  /// Upright, whichever way the camera was held.
  private static func decoded(_ data: Data) -> CGImage? {
    let source = CGImageSourceCreateWithData(data as CFData, nil)
    guard let source, let about = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
      let wide = about[kCGImagePropertyPixelWidth] as? Int, let high = about[kCGImagePropertyPixelHeight] as? Int
    else { return nil }
    let options: [CFString: Any] = [
      kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceCreateThumbnailWithTransform: true,
      kCGImageSourceThumbnailMaxPixelSize: max(wide, high), kCGImageSourceShouldCacheImmediately: true,
    ]
    return CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary)
  }
}
