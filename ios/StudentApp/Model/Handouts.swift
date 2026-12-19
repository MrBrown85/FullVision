import StudentAPI
import SwiftUI
import UniformTypeIdentifiers

/// Pages the teacher shared, each a picture behind a link that soon stops working. A page is fetched when it is first
/// shown, and kept in memory only, until Sign Out or another class.
@MainActor
final class SharedPages {
  private struct Links {
    let at: Date
    let asking: Task<[URL], Never>
  }

  private let server: any StudentServer
  private let ask: (String) async -> [URL]
  private var links: [String: Links] = [:]
  private var pages: [String: Task<Data?, Never>] = [:]

  /// `ask`: the links of one handout's or file's pages, in order.
  init(server: any StudentServer, ask: @escaping (String) async -> [URL]) { (self.server, self.ask) = (server, ask) }

  /// Page `at` (from 0) as a picture small enough for a card, or nil when it did not come.
  func preview(_ id: String, _ at: Int) async -> UIImage? {
    guard let data = await page(id, at), let image = UIImage(data: data), image.size.width > 0 else { return nil }
    let width = min(720, image.size.width)
    return await image.byPreparingThumbnail(
      ofSize: CGSize(width: width, height: width * image.size.height / image.size.width))
  }

  /// A PDF of every page, or nil when any is missing, so a student never reads part as if it were all of it.
  func pdf(_ id: String) async -> Data? {
    let count = await urls(id, at: .now).count
    let asked = (0..<count).map { at in Task { await page(id, at) } }
    var all: [Data] = []
    for page in asked { if let data = await page.value { all.append(data) } }
    guard count > 0, all.count == count else { return nil }
    return await Task.detached { HandoutFile.pdf(of: all) }.value
  }

  /// One page's picture. A link that fails is asked for once more, with new links.
  private func page(_ id: String, _ at: Int) async -> Data? {
    let key = "\(id)/\(at)"
    if let asked = pages[key] { return await asked.value }
    let asking = Task { () -> Data? in
      for again in [false, true] {
        let urls = await urls(id, at: .now, again: again)
        if urls.indices.contains(at), let data = try? await server.file(urls[at]), UIImage(data: data) != nil {
          return data
        }
      }
      return nil
    }
    pages[key] = asking
    let data = await asking.value
    if data == nil { pages[key] = nil }
    return data
  }

  /// The pages' links. Each is signed for 60 seconds, so ones older than 45 are asked for again (s/handouts.ts).
  private func urls(_ id: String, at now: Date, again: Bool = false) async -> [URL] {
    if let kept = links[id], now.timeIntervalSince(kept.at) < (again ? 1 : 45) { return await kept.asking.value }
    let asking = Task { await ask(id) }
    links[id] = Links(at: now, asking: asking)
    let urls = await asking.value
    if urls.isEmpty { links[id] = nil }
    return urls
  }
}

/// The handouts of the class that is open.
@MainActor
final class Handouts {
  private let server: any StudentServer
  private let signedIn: SignedIn
  private let pages: SharedPages
  private var files: [String: HandoutFile] = [:]
  private var documents: [String: HandoutDocument] = [:]

  init(server: any StudentServer, signedIn: SignedIn) {
    (self.server, self.signedIn) = (server, signedIn)
    pages = SharedPages(server: server) { (try? await server.handoutPages($0, signedIn)) ?? [] }
  }

  func preview(_ handout: Resource, _ at: Int) async -> UIImage? { await pages.preview(handout.id, at) }

  /// The whole handout as a PDF: the teacher's own when it was kept, else one made of its pages.
  func file(_ handout: Resource) async -> HandoutFile? {
    if let kept = files[handout.id] { return kept }
    async let made = pages.pdf(handout.id)
    var pdf = await original(handout.id)
    if pdf == nil { pdf = await made }
    guard let pdf else { return nil }
    let file = HandoutFile(title: handout.title, pdf: pdf)
    files[handout.id] = file
    return file
  }

  /// A web page, a text file or a book, fetched once and kept in memory until Sign Out or another class.
  func document(_ handout: Resource) async -> HandoutDocument? {
    if let kept = documents[handout.id] { return kept }
    guard let reply = try? await server.handoutFile(handout.id, signedIn), let url = URL(string: reply.url),
      let data = try? await server.file(url), !data.isEmpty
    else { return nil }
    let title = reply.title.isEmpty ? handout.title : reply.title
    let document = HandoutDocument(kind: reply.kind, title: title, data: data)
    documents[handout.id] = document
    return document
  }

  private func original(_ id: String) async -> Data? {
    guard let url = try? await server.handoutOriginal(id, signedIn), let data = try? await server.file(url),
      CGDataProvider(data: data as CFData).flatMap(CGPDFDocument.init)?.numberOfPages ?? 0 > 0
    else { return nil }
    return data
  }
}

/// A handout to read, print or save. The share sheet gets its bytes, and the app writes no file.
struct HandoutFile: Transferable, Sendable {
  let title: String
  let pdf: Data

  static var transferRepresentation: some TransferRepresentation {
    DataRepresentation(exportedContentType: .pdf) { $0.pdf }.suggestedFileName { $0.name }
  }

  var name: String { title.replacing(/\s*[\/:\\]+\s*/, with: " ") + ".pdf" }

  /// Each picture on a page of its own shape, its long side 792 points (US Letter's), as the web makes it
  /// (shared/handout-pdf.ts).
  nonisolated static func pdf(of pictures: [Data]) -> Data? {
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
struct HandoutDocument: Transferable, Sendable {
  let kind: HandoutFileReply.kindPayload
  let title: String
  let data: Data

  /// A text file's words: UTF-8, else the Windows letters an older file may be in.
  var text: String { String(data: data, encoding: .utf8) ?? String(data: data, encoding: .windowsCP1252) ?? "" }

  static var transferRepresentation: some TransferRepresentation {
    DataRepresentation(exportedContentType: .epub) { $0.data }.suggestedFileName { $0.name }
  }

  var name: String { title.replacing(/\s*[\/:\\]+\s*/, with: " ") + ".epub" }
}
