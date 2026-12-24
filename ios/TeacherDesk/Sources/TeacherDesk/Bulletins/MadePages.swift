import CoreGraphics
import Foundation
import ImageIO
import TeacherKit
import UniformTypeIdentifiers

/// A photo or a PDF made into pages to send: JPEGs no larger than the server takes, each with a small copy. Every page is
/// drawn afresh, so nothing of the photo's own goes with it: not where it was taken, nor when (shared/photo-shrink.ts,
/// whose sizes these are).
enum MadePages {
  struct Page: Sendable {
    let picture: Data
    let thumb: Data
  }

  enum Read: Sendable {
    case made(Door.BulletinFileKind, [Page])
    case refused(Door.FileRefusal)
  }

  private static let longSide = 2000.0, thumbSide = 400.0, leastSide = 640.0
  private static let aim = 500_000, most = 2_000_000
  private static let mostPDF = 20 * 1024 * 1024, mostPages = 20
  private static let qualities = [0.82, 0.74, 0.66, 0.58, 0.5]

  /// Reads the file and makes its pages. It can take seconds, so never on the main thread.
  nonisolated static func read(_ url: URL) -> Read {
    let isScoped = url.startAccessingSecurityScopedResource()
    defer { if isScoped { url.stopAccessingSecurityScopedResource() } }
    guard let data = try? Data(contentsOf: url) else { return .refused(.unreadable) }
    if data.starts(with: Data("%PDF-".utf8)) { return pdf(data) }
    let ending = url.pathExtension.lowercased()
    if ["doc", "dot", "ppt", "pps", "pot"].contains(String(ending.prefix(3))) { return .refused(.office) }
    if let page = photo(data) { return .made(.photo, [page]) }
    let isMeant = UTType(filenameExtension: ending).map { $0.conforms(to: .image) || $0.conforms(to: .pdf) } ?? false
    return .refused(isMeant ? .unreadable : .unsupported)
  }

  /// Upright, whichever way the camera was held.
  private static func photo(_ data: Data) -> Page? {
    guard let source = CGImageSourceCreateWithData(data as CFData, nil) else { return nil }
    let options: [CFString: Any] = [
      kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceCreateThumbnailWithTransform: true,
      kCGImageSourceThumbnailMaxPixelSize: longSide, kCGImageSourceShouldCacheImmediately: true,
    ]
    guard let taken = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) else { return nil }
    return page(CGSize(width: taken.width, height: taken.height), enlarging: false) { context, box in
      context.interpolationQuality = .high
      context.draw(taken, in: box)
    }
  }

  private static func pdf(_ data: Data) -> Read {
    guard data.count <= mostPDF else { return .refused(.tooLarge) }
    guard let pdf = CGDataProvider(data: data as CFData).flatMap({ CGPDFDocument($0) }) else {
      return .refused(.unreadable)
    }
    guard pdf.isUnlocked else { return .refused(.locked) }
    guard pdf.numberOfPages > 0 else { return .refused(.unreadable) }
    guard pdf.numberOfPages <= mostPages else { return .refused(.tooManyPages) }
    var pages: [Page] = []
    for number in 1...pdf.numberOfPages {
      guard let sheet = pdf.page(at: number), let page = autoreleasepool(invoking: { drawn(sheet) }) else {
        return .refused(.unreadable)
      }
      pages.append(page)
    }
    return .made(.pdf, pages)
  }

  private static func drawn(_ sheet: CGPDFPage) -> Page? {
    let crop = sheet.getBoxRect(.cropBox)
    let isTurned = sheet.rotationAngle % 180 != 0
    let shape = isTurned ? CGSize(width: crop.height, height: crop.width) : crop.size
    return page(shape, enlarging: true) { context, box in
      context.scaleBy(x: box.width / shape.width, y: box.height / shape.height)
      let whole = CGRect(origin: .zero, size: shape)
      context.concatenate(sheet.getDrawingTransform(.cropBox, rect: whole, rotate: 0, preserveAspectRatio: true))
      context.drawPDFPage(sheet)
    }
  }

  private static func page(_ shape: CGSize, enlarging: Bool, draw: (CGContext, CGRect) -> Void) -> Page? {
    guard shape.width > 0, shape.height > 0 else { return nil }
    var side = longSide
    while side > leastSide {
      guard let image = image(shape, side, enlarging: enlarging, draw: draw) else { return nil }
      let tries = qualities.lazy.compactMap { jpeg(image, $0) }
      if let picture = tries.first(where: { $0.count <= aim }) ?? jpeg(image, 0.5), picture.count <= most {
        guard let small = self.image(shape, thumbSide, enlarging: false, draw: draw), let thumb = jpeg(small, 0.7)
        else { return nil }
        return Page(picture: picture, thumb: thumb)
      }
      side *= 0.8
    }
    return nil
  }

  private static func image(_ shape: CGSize, _ side: Double, enlarging: Bool, draw: (CGContext, CGRect) -> Void)
    -> CGImage?
  {
    let scale = min(enlarging ? .infinity : 1, side / max(shape.width, shape.height))
    let box = CGRect(
      x: 0, y: 0, width: max(1, (shape.width * scale).rounded()), height: max(1, (shape.height * scale).rounded()))
    guard let space = CGColorSpace(name: CGColorSpace.sRGB),
      let context = CGContext(
        data: nil, width: Int(box.width), height: Int(box.height), bitsPerComponent: 8, bytesPerRow: 0, space: space,
        bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
    else { return nil }
    context.setFillColor(CGColor(srgbRed: 1, green: 1, blue: 1, alpha: 1))
    context.fill(box)
    draw(context, box)
    return context.makeImage()
  }

  private static func jpeg(_ image: CGImage, _ quality: Double) -> Data? {
    let data = NSMutableData()
    guard let made = CGImageDestinationCreateWithData(data, UTType.jpeg.identifier as CFString, 1, nil) else {
      return nil
    }
    CGImageDestinationAddImage(made, image, [kCGImageDestinationLossyCompressionQuality: quality] as CFDictionary)
    return CGImageDestinationFinalize(made) ? data as Data : nil
  }
}
