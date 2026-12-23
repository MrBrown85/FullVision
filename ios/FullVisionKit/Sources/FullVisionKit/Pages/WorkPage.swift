import CoreGraphics
import ImageIO
import UIKit
import UniformTypeIdentifiers

/// One page to hand in: a JPEG no larger than the server takes, and its thumbnail. Both are drawn afresh, so nothing of
/// the photo's own goes with them: not where it was taken, nor when, nor with what (shared/photo-shrink.ts).
public struct WorkPage: Identifiable, Sendable {
  public static let longSide = 2000.0, thumbSide = 400.0
  public static let aim = 500_000, most = 2_000_000

  public var id = UUID()
  public let jpeg: Data, thumb: Data
  public let width: Int, height: Int
  /// The kind the piece must take: "photo", or "pdf" for a page of a PDF.
  public let from: String
  public var looksBlurry = false
  /// The photo as it was, when it was squared up to the page in it: Use the Whole Photo puts it back.
  public var whole: [WorkPage] = []
  /// The server's name for it, once the send has started.
  public var file: String?
  public var isUp = false

  public init(
    id: UUID = UUID(), jpeg: Data, thumb: Data, width: Int, height: Int, from: String, looksBlurry: Bool = false,
    whole: [WorkPage] = [], file: String? = nil, isUp: Bool = false
  ) {
    (self.id, self.jpeg, self.thumb, self.width, self.height, self.from) = (id, jpeg, thumb, width, height, from)
    (self.looksBlurry, self.whole, self.file, self.isUp) = (looksBlurry, whole, file, isUp)
  }
}

public enum Unreadable: Error { case unsupported, tooLarge, tooManyPages }

extension WorkPage {
  /// A photo, upright; with `straightening`, squared up to the page in it (Straighten). nil when it cannot be read.
  public static func photo(_ data: Data, straightening: Bool = false) -> WorkPage? {
    guard let source = CGImageSourceCreateWithData(data as CFData, nil) else { return nil }
    let options: [CFString: Any] = [
      kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceCreateThumbnailWithTransform: true,
      kCGImageSourceThumbnailMaxPixelSize: longSide, kCGImageSourceShouldCacheImmediately: true,
    ]
    guard let taken = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) else { return nil }
    let drawn = { (image: CGImage) in
      page(CGSize(width: image.width, height: image.height), from: "photo") { UIImage(cgImage: image).draw(in: $0) }
    }
    guard straightening, let squared = Straighten.page(taken), var page = drawn(squared) else { return drawn(taken) }
    page.whole = drawn(taken).map { [$0] } ?? []
    return page
  }

  /// A file the student chose: a photo, or a PDF's pages.
  public static func pages(ofFile data: Data, straightening: Bool = false) throws(Unreadable) -> [WorkPage] {
    guard data.starts(with: Data("%PDF-".utf8)) else {
      guard let photo = photo(data, straightening: straightening) else { throw .unsupported }
      return [photo]
    }
    guard data.count <= 20 * 1024 * 1024 else { throw .tooLarge }
    guard let pdf = CGDataProvider(data: data as CFData).flatMap(CGPDFDocument.init), pdf.isUnlocked,
      pdf.numberOfPages > 0
    else { throw .unsupported }
    guard pdf.numberOfPages <= 20 else { throw .tooManyPages }
    return try (1...pdf.numberOfPages).map { number throws(Unreadable) in
      guard let sheet = pdf.page(at: number) else { throw .unsupported }
      let crop = sheet.getBoxRect(.cropBox)
      let turned = sheet.rotationAngle % 180 != 0
      let shape = turned ? CGSize(width: crop.height, height: crop.width) : crop.size
      let drawn = page(shape, from: "pdf", enlarging: true) { box in
        guard let context = UIGraphicsGetCurrentContext() else { return }
        context.translateBy(x: 0, y: box.height)
        context.scaleBy(x: box.width / shape.width, y: -box.height / shape.height)
        context.concatenate(
          sheet.getDrawingTransform(
            .cropBox, rect: CGRect(origin: .zero, size: shape), rotate: 0, preserveAspectRatio: true))
        context.drawPDFPage(sheet)
      }
      guard let drawn else { throw .unsupported }
      return drawn
    }
  }

  private static func page(_ shape: CGSize, from: String, enlarging: Bool = false, draw: (CGRect) -> Void) -> WorkPage?
  {
    guard shape.width > 0, shape.height > 0 else { return nil }
    func drawn(_ side: Double, enlarging: Bool) -> UIImage {
      let scale = min(enlarging ? .infinity : 1, side / max(shape.width, shape.height))
      let size = CGSize(
        width: max(1, (shape.width * scale).rounded()), height: max(1, (shape.height * scale).rounded()))
      let format = UIGraphicsImageRendererFormat()
      (format.scale, format.opaque, format.preferredRange) = (1, true, .standard)
      return UIGraphicsImageRenderer(size: size, format: format).image { context in
        UIColor.white.setFill()
        context.fill(CGRect(origin: .zero, size: size))
        draw(CGRect(origin: .zero, size: size))
      }
    }
    var side = longSide
    while side > 640 {
      let image = drawn(side, enlarging: enlarging)
      let tries = [0.82, 0.74, 0.66, 0.58, 0.5].lazy.compactMap { image.jpegData(compressionQuality: $0) }
      if let jpeg = tries.first(where: { $0.count <= aim }) ?? image.jpegData(compressionQuality: 0.5),
        jpeg.count <= most
      {
        guard let thumb = drawn(thumbSide, enlarging: false).jpegData(compressionQuality: 0.7) else { return nil }
        return WorkPage(
          jpeg: jpeg, thumb: thumb, width: Int(image.size.width), height: Int(image.size.height), from: from,
          looksBlurry: from == "photo" && sharpness(drawn(512, enlarging: false)) < 120)
      }
      side *= 0.8
    }
    return nil
  }

  /// How sharp a picture is, as the web page measures it: the strongest quarter of 36 tiles' change from dot to dot.
  public static func sharpness(_ image: UIImage) -> Double {
    guard let picture = image.cgImage else { return 0 }
    let (w, h, tiles) = (picture.width, picture.height, 6)
    guard w > 2, h > 2 else { return 0 }
    var grey = [UInt8](repeating: 0, count: w * h)
    let drawn = grey.withUnsafeMutableBytes { bytes in
      let context = CGContext(
        data: bytes.baseAddress, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w,
        space: CGColorSpaceCreateDeviceGray(),
        bitmapInfo: CGImageAlphaInfo.none.rawValue)
      context?.draw(picture, in: CGRect(x: 0, y: 0, width: w, height: h))
      return context != nil
    }
    guard drawn else { return 0 }
    var sums = [(sum: Double, squares: Double, count: Double)](repeating: (0, 0, 0), count: tiles * tiles)
    for y in 1..<h - 1 {
      for x in 1..<w - 1 {
        let at = y * w + x
        let change = Double(
          Int(grey[at - w]) + Int(grey[at + w]) + Int(grey[at - 1]) + Int(grey[at + 1]) - 4 * Int(grey[at]))
        let tile = y * tiles / h * tiles + x * tiles / w
        sums[tile].sum += change
        sums[tile].squares += change * change
        sums[tile].count += 1
      }
    }
    let spread = sums.filter { $0.count > 0 }.map { $0.squares / $0.count - ($0.sum / $0.count) * ($0.sum / $0.count) }
    let strongest = spread.sorted(by: >).prefix(max(1, (spread.count + 3) / 4))
    return strongest.reduce(0, +) / Double(strongest.count)
  }
}
