import AppKit
import CryptoKit
import ImageIO
import TeacherKit
import UniformTypeIdentifiers

/// A teacher's files made into pages of work on this Mac, as shared/photo-shrink.ts makes them in a browser: each page a
/// JPEG no larger than the server takes, drawn afresh, so nothing of the photo's own goes with it. A Word file is read by
/// the web's own reader. Which files are taken, and what is said of the others, is data-api/madeFiles.ts's.
enum GraderFiles {
  static let takes: [UTType] = [.image, .pdf] + [UTType(filenameExtension: "docx")].compactMap(\.self)
  private static let docx = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

  struct Page: Sendable {
    let (jpeg, thumb): (Data, Data)
    let (width, height): (Int, Int)
  }

  enum Read: Sendable {
    case pages([Page])
    case word(name: String, Data)
    case refused(kind: String, reason: String, isLocked: Bool)
  }

  /// '' once they are in, or why none of them went in.
  @MainActor
  static func add(_ files: [URL], for cell: Door.Cell, _ door: Door, _ resources: Bundle) async -> String {
    let read = await Task.detached(priority: .userInitiated) { files.map(Self.read) }.value
    var made = Door.MadeFiles(pages: [], refused: nil, word: "", wordFile: nil, words: 0)
    var pages: [Page] = []
    for one in read {
      switch one {
      case .pages(let own): pages += own
      case .refused(let kind, let reason, let isLocked):
        made.refused = made.refused ?? Door.FileRefused(kind: kind, reason: reason, isLocked: isLocked)
      case .word(let name, let data):
        made.words += 1
        guard made.words == 1 else { continue }
        let word = await WordReader.read(name, data, resources)
        (made.word, made.wordFile) = (word.word, door.give(data, type: docx))
        // One of its pictures that can't be drawn is left out.
        pages += word.pictures.compactMap { Self.photo($0) }
      }
    }
    made.pages = pages.map { page in
      let hash = SHA256.hash(data: page.jpeg).map { String(format: "%02x", $0) }.joined()
      return Door.MadePage(
        photo: door.give(page.jpeg, type: "image/jpeg"), thumb: door.give(page.thumb, type: "image/jpeg"), hash: hash,
        width: Double(page.width), height: Double(page.height))
    }
    return (try? await door.addMadeFiles(cell, files: made)) ?? ""
  }

  static func read(_ url: URL) -> Read {
    let isAllowed = url.startAccessingSecurityScopedResource()
    defer { if isAllowed { url.stopAccessingSecurityScopedResource() } }
    let name = url.lastPathComponent
    let kind = url.pathExtension.lowercased()
    guard let data = try? Data(contentsOf: url), !data.isEmpty else {
      return .refused(kind: kind, reason: "empty", isLocked: false)
    }
    // The file's first bytes say what it is, and its name when they don't.
    if data.starts(with: Data("%PDF-".utf8)) { return pdf(data) }
    if ["docx", "docm", "dotx", "dotm", "doc", "dot", "pages"].contains(kind) { return .word(name: name, data) }
    if ["ppt", "pptx", "pptm", "pps", "ppsx", "pot", "potx"].contains(kind) {
      return .refused(kind: kind, reason: "office", isLocked: false)
    }
    return photo(data).map { .pages([$0]) } ?? .refused(kind: kind, reason: "unreadable", isLocked: false)
  }

  // MARK: Drawing

  private static let (longSide, thumbSide) = (2000.0, 400.0)
  private static let (aim, most) = (500_000, 2_000_000)

  static func photo(_ data: Data) -> Page? {
    let options: [CFString: Any] = [
      kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceCreateThumbnailWithTransform: true,
      kCGImageSourceThumbnailMaxPixelSize: longSide, kCGImageSourceShouldCacheImmediately: true,
    ]
    guard let source = CGImageSourceCreateWithData(data as CFData, nil),
      let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary)
    else { return nil }
    return page(CGSize(width: image.width, height: image.height)) { $0.draw(image, in: $1) }
  }

  private static func pdf(_ data: Data) -> Read {
    func refused(_ reason: String, isLocked: Bool = false) -> Read {
      .refused(kind: "pdf", reason: reason, isLocked: isLocked)
    }
    guard data.count <= 20 * 1024 * 1024 else { return refused("pdf_too_large") }
    guard let file = CGDataProvider(data: data as CFData).flatMap(CGPDFDocument.init), file.numberOfPages > 0 else {
      return refused("unreadable")
    }
    guard file.isUnlocked else { return refused("unreadable", isLocked: true) }
    guard file.numberOfPages <= 20 else { return refused("too_many_pages") }
    var pages: [Page] = []
    for number in 1...file.numberOfPages {
      guard let sheet = file.page(at: number) else { return refused("unreadable") }
      let crop = sheet.getBoxRect(.cropBox)
      let shape = sheet.rotationAngle % 180 == 0 ? crop.size : CGSize(width: crop.height, height: crop.width)
      let drawn = page(shape, enlarging: true) { context, box in
        context.scaleBy(x: box.width / shape.width, y: box.height / shape.height)
        context.concatenate(
          sheet.getDrawingTransform(
            .cropBox, rect: CGRect(origin: .zero, size: shape), rotate: 0, preserveAspectRatio: true))
        context.drawPDFPage(sheet)
      }
      guard let drawn else { return refused("unreadable") }
      pages.append(drawn)
    }
    return .pages(pages)
  }

  /// Quality steps down until the page is small enough, and then its size does.
  private static func page(_ shape: CGSize, enlarging: Bool = false, draw: (CGContext, CGRect) -> Void) -> Page? {
    guard shape.width > 0, shape.height > 0 else { return nil }
    func drawn(_ side: Double) -> CGImage? {
      let scale = min(enlarging ? .infinity : 1, side / max(shape.width, shape.height))
      let box = CGRect(
        x: 0, y: 0, width: max(1, (shape.width * scale).rounded()), height: max(1, (shape.height * scale).rounded()))
      guard
        let context = CGContext(
          data: nil, width: Int(box.width), height: Int(box.height), bitsPerComponent: 8, bytesPerRow: 0,
          space: CGColorSpace(name: CGColorSpace.sRGB) ?? CGColorSpaceCreateDeviceRGB(),
          bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
      else { return nil }
      context.interpolationQuality = .high
      context.setFillColor(.white)
      context.fill(box)
      draw(context, box)
      return context.makeImage()
    }
    var side = longSide
    while side > 640 {
      guard let image = drawn(side) else { return nil }
      let tries = [0.82, 0.74, 0.66, 0.58, 0.5].lazy.compactMap { jpeg(image, $0) }
      if let data = tries.first(where: { $0.count <= aim }) ?? jpeg(image, 0.5), data.count <= most {
        guard let thumb = drawn(thumbSide).flatMap({ jpeg($0, 0.7) }) else { return nil }
        return Page(jpeg: data, thumb: thumb, width: image.width, height: image.height)
      }
      side *= 0.8
    }
    return nil
  }

  private static func jpeg(_ image: CGImage, _ quality: Double) -> Data? {
    let data = NSMutableData()
    guard let file = CGImageDestinationCreateWithData(data, UTType.jpeg.identifier as CFString, 1, nil) else {
      return nil
    }
    CGImageDestinationAddImage(file, image, [kCGImageDestinationLossyCompressionQuality: quality] as CFDictionary)
    return CGImageDestinationFinalize(file) ? data as Data : nil
  }
}

/// A Word file read by the web's own reader (shared/word-writing.ts), in a web view no one sees: it needs a browser's
/// parser. The page loads nothing, and the file goes nowhere.
@MainActor
enum WordReader {
  static let noReader = #"{"ok":false,"reason":"no_reader"}"#

  static func read(_ name: String, _ data: Data, _ resources: Bundle) async -> (word: String, pictures: [Data]) {
    guard let script = resources.url(forResource: "word-page", withExtension: "js"),
      let text = try? String(contentsOf: script, encoding: .utf8),
      let paper = await SheetPaper.open(resources, page: "report-page"),
      let answer = try? await paper.view.callAsyncJavaScript(
        "\(text)\nreturn await readWord(name, data)", arguments: ["name": name, "data": data.base64EncodedString()],
        contentWorld: .defaultClient) as? [String: Any], let word = answer["word"] as? String
    else { return (noReader, []) }
    let pictures = (answer["pictures"] as? [String] ?? []).compactMap { Data(base64Encoded: $0) }
    return (word, pictures)
  }
}
