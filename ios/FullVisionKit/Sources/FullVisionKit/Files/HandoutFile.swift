import SwiftUI
import UniformTypeIdentifiers

/// A handout to read, print or save. The share sheet gets its bytes, and the app writes no file.
public struct HandoutFile: Transferable, Sendable {
  public let title: String
  public let pdf: Data

  public init(title: String, pdf: Data) { (self.title, self.pdf) = (title, pdf) }

  public static var transferRepresentation: some TransferRepresentation {
    DataRepresentation(exportedContentType: .pdf) { $0.pdf }.suggestedFileName { $0.name }
  }

  public var name: String { title.replacing(/\s*[\/:\\]+\s*/, with: " ") + ".pdf" }

  /// Each picture on a page of its own shape, its long side 792 points (US Letter's), as the web makes it
  /// (shared/handout-pdf.ts).
  public nonisolated static func pdf(of pictures: [Data]) -> Data? {
    let images = pictures.compactMap(UIImage.init(data:))
    guard !images.isEmpty, images.count == pictures.count else { return nil }
    return UIGraphicsPDFRenderer(bounds: .zero).pdfData { context in
      for image in images {
        let scale = 792 / max(image.size.width, image.size.height)
        let box = CGRect(x: 0, y: 0, width: image.size.width * scale, height: image.size.height * scale)
        context.beginPage(withBounds: box, pageInfo: [:])
        image.draw(in: box)
      }
    }
  }
}

/// A handout that is a web page, a text file or a book (s/handouts.ts, `handout-file`). A book goes to the share sheet
/// as itself, for Apple Books; the app writes no file.
public struct HandoutDocument: Transferable, Sendable {
  public enum Kind: Sendable { case html, txt, epub }

  public let kind: Kind
  public let title: String
  public let data: Data

  public init(kind: Kind, title: String, data: Data) { (self.kind, self.title, self.data) = (kind, title, data) }

  /// A text file's words: UTF-8, else the Windows letters an older file may be in.
  public var text: String { String(data: data, encoding: .utf8) ?? String(data: data, encoding: .windowsCP1252) ?? "" }

  public static var transferRepresentation: some TransferRepresentation {
    DataRepresentation(exportedContentType: .epub) { $0.data }.suggestedFileName { $0.name }
  }

  public var name: String { title.replacing(/\s*[\/:\\]+\s*/, with: " ") + ".epub" }
}
