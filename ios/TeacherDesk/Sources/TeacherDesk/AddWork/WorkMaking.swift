import CoreGraphics
import CryptoKit
import Foundation
import ImageIO
import TeacherKit
import UniformTypeIdentifiers
import Vision

/// What Add Work makes of the teacher's files on this Mac, beside what Bulletins makes (MadePages): a scan's pages one at a
/// time, how blank each is, a page turned, and the codes on one. Nothing here leaves the Mac.
enum WorkMaking {
  /// The most of a PDF, and the most pages: more for the scan of a whole pile (data-api/scanLimits.ts).
  private static let mostBytes = 20 * 1024 * 1024
  static let mostInAScan = 150

  /// A file's pages, or why it can't be used.
  nonisolated static func file(_ url: URL) -> (pages: [MadePages.Page], why: Rules.WhyUnread?) {
    switch MadePages.read(url) {
    case .made(_, let pages): (pages, nil)
    case .refused(.office): ([], .office)
    case .refused(.locked): ([], .locked)
    case .refused(.tooLarge), .refused(.tooManyPages): ([], .tooLong)
    case .refused(.unreadable), .refused(.unsupported): ([], .unreadable)
    }
  }

  /// A PDF of the whole pile, read a page at a time: all of it at once would fill the Mac's memory.
  actor Scan {
    private var pdf: CGPDFDocument?

    /// How many pages it has, or why it can't be used.
    func open(_ url: URL) -> (count: Int, why: Rules.WhyUnread?) {
      let isScoped = url.startAccessingSecurityScopedResource()
      defer { if isScoped { url.stopAccessingSecurityScopedResource() } }
      guard let data = try? Data(contentsOf: url), data.starts(with: Data("%PDF-".utf8)) else {
        return (0, .unreadable)
      }
      guard data.count <= WorkMaking.mostBytes else { return (0, .tooLong) }
      guard let pdf = CGDataProvider(data: data as CFData).flatMap({ CGPDFDocument($0) }) else {
        return (0, .unreadable)
      }
      guard pdf.isUnlocked else { return (0, .locked) }
      guard pdf.numberOfPages > 0 else { return (0, .unreadable) }
      guard pdf.numberOfPages <= WorkMaking.mostInAScan else { return (0, .tooLong) }
      self.pdf = pdf
      return (pdf.numberOfPages, nil)
    }

    /// A page, from 1, and how much its picture changes.
    func page(_ number: Int) -> (page: MadePages.Page, change: Double)? {
      autoreleasepool {
        guard let page = pdf?.page(at: number).flatMap(MadePages.drawn) else { return nil }
        return (page, WorkMaking.change(in: page.thumb))
      }
    }
  }

  /// How much a picture changes from dot to dot: the strongest quarter of 36 tiles, as the web measures it
  /// (shared/photo-shrink.ts, `sharpness`), so one page is blank in both or in neither.
  nonisolated static func change(in jpeg: Data) -> Double {
    guard let image = image(jpeg) else { return .infinity }
    let (wide, high, tiles) = (image.width, image.height, 6)
    guard wide > 2, high > 2, let grey = greys(image) else { return 0 }
    var sums = [(sum: Double, squares: Double, count: Double)](repeating: (0, 0, 0), count: tiles * tiles)
    for y in 1..<high - 1 {
      for x in 1..<wide - 1 {
        let at = y * wide + x
        let change = Double(grey[at - wide] + grey[at + wide] + grey[at - 1] + grey[at + 1] - 4 * grey[at])
        let tile = y * tiles / high * tiles + x * tiles / wide
        sums[tile].sum += change
        sums[tile].squares += change * change
        sums[tile].count += 1
      }
    }
    let spread = sums.filter { $0.count > 0 }.map { $0.squares / $0.count - ($0.sum / $0.count) * ($0.sum / $0.count) }
    let strongest = spread.sorted(by: >).prefix(max(1, (spread.count + 3) / 4))
    return (strongest.reduce(0, +) / Double(max(1, strongest.count)) * 10).rounded() / 10
  }

  private static func greys(_ image: CGImage) -> [Float]? {
    let (wide, high) = (image.width, image.height)
    var dots = [UInt8](repeating: 0, count: wide * high * 4)
    let isDrawn = dots.withUnsafeMutableBytes { bytes in
      guard let space = CGColorSpace(name: CGColorSpace.sRGB),
        let context = CGContext(
          data: bytes.baseAddress, width: wide, height: high, bitsPerComponent: 8, bytesPerRow: wide * 4, space: space,
          bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
      else { return false }
      context.draw(image, in: CGRect(x: 0, y: 0, width: wide, height: high))
      return true
    }
    guard isDrawn else { return nil }
    return stride(from: 0, to: dots.count, by: 4).map {
      0.299 * Float(dots[$0]) + 0.587 * Float(dots[$0 + 1]) + 0.114 * Float(dots[$0 + 2])
    }
  }

  /// Half way round, or a quarter turn clockwise, and made smaller again like any photo.
  nonisolated static func turned(_ jpeg: Data, isHalf: Bool) -> MadePages.Page? {
    guard let image = image(jpeg), let space = CGColorSpace(name: CGColorSpace.sRGB) else { return nil }
    let (wide, high) = (Double(image.width), Double(image.height))
    let size = isHalf ? CGSize(width: wide, height: high) : CGSize(width: high, height: wide)
    guard
      let context = CGContext(
        data: nil, width: Int(size.width), height: Int(size.height), bitsPerComponent: 8, bytesPerRow: 0, space: space,
        bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
    else { return nil }
    // Core Graphics counts from the bottom.
    context.translateBy(x: isHalf ? wide : 0, y: isHalf ? high : wide)
    context.rotate(by: isHalf ? .pi : -.pi / 2)
    context.draw(image, in: CGRect(x: 0, y: 0, width: wide, height: high))
    return context.makeImage().flatMap { MadePages.jpeg($0, 0.92) }.flatMap(MadePages.photo)
  }

  /// Every code on a page, and whether it is upside down: a sticker is put on the right way up.
  nonisolated static func codes(on jpeg: Data) -> [Rules.CodeSeen] {
    let request = VNDetectBarcodesRequest()
    request.symbologies = [.qr]
    try? VNImageRequestHandler(data: jpeg).perform([request])
    return (request.results ?? []).compactMap { code in
      code.payloadStringValue.map {
        let isUpsideDown = code.topLeft.x > code.bottomRight.x && code.topLeft.y < code.bottomRight.y
        return Rules.CodeSeen(text: $0, isUpsideDown: isUpsideDown)
      }
    }
  }

  /// The top left of a page, where the name is written, as the web cuts it (data-api/workPages.ts, `topOf`).
  nonisolated static func top(of jpeg: Data) -> CGImage? {
    guard let image = image(jpeg) else { return nil }
    let wide = (Double(image.width) * 0.625).rounded()
    let tall = min(Double(image.height), (wide / 1.8).rounded())
    return image.cropping(to: CGRect(x: (Double(image.width) * 0.025).rounded(), y: 0, width: wide, height: tall))
  }

  nonisolated static func image(_ data: Data) -> CGImage? {
    CGImageSourceCreateWithData(data as CFData, nil).flatMap { CGImageSourceCreateImageAtIndex($0, 0, nil) }
  }

  static func hash(_ data: Data) -> String { SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined() }

  /// A page as the data layer takes one. Its pictures stay the app's own.
  @MainActor static func held(_ page: MadePages.Page, by door: Door) -> Rules.MadeWorkPage {
    let size = image(page.picture).map { ($0.width, $0.height) } ?? (0, 0)
    return Rules.MadeWorkPage(
      photo: door.hold(page.picture), photoBytes: Double(page.picture.count), thumb: door.hold(page.thumb),
      thumbBytes: Double(page.thumb.count), hash: hash(page.picture), width: Double(size.0), height: Double(size.1))
  }
}

/// Files and folders the teacher dropped or chose, by their place in the folder they came in.
enum WorkFiles {
  struct Found: Sendable {
    let url: URL
    let path: String
  }

  /// More than are ever read at once, so the page can say that there were.
  private static let enough = 2000

  nonisolated static func isFolder(_ url: URL) -> Bool {
    (try? url.resourceValues(forKeys: [.isDirectoryKey]).isDirectory) == true
  }

  /// Every file in the folders and the folders inside them. The system's own hidden ones are passed over.
  nonisolated static func inside(_ urls: [URL]) -> [Found] {
    var found: [Found] = []
    for url in urls {
      guard isFolder(url) else {
        found.append(Found(url: url, path: url.lastPathComponent))
        continue
      }
      let files = FileManager.default.enumerator(
        at: url, includingPropertiesForKeys: [.isRegularFileKey],
        options: [.skipsHiddenFiles, .skipsPackageDescendants])
      while found.count < enough, let file = files?.nextObject() as? URL {
        guard (try? file.resourceValues(forKeys: [.isRegularFileKey]).isRegularFile) == true else { continue }
        let inside = file.pathComponents.dropFirst(url.pathComponents.count).joined(separator: "/")
        found.append(Found(url: file, path: "\(url.lastPathComponent)/\(inside)"))
      }
    }
    return found
  }

  nonisolated static func type(of url: URL) -> String {
    UTType(filenameExtension: url.pathExtension)?.preferredMIMEType ?? ""
  }
}
