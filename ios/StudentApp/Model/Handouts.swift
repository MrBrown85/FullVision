import FullVisionKit
import StudentAPI
import SwiftUI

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
    pages = SharedPages(
      fetch: { try await server.file($0) }, ask: { (try? await server.handoutPages($0, signedIn)) ?? [] })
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
    let document = HandoutDocument(kind: .init(reply.kind), title: title, data: data)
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

extension HandoutDocument.Kind {
  init(_ kind: HandoutFileReply.kindPayload) {
    switch kind {
    case .html: self = .html
    case .txt: self = .txt
    case .epub: self = .epub
    }
  }
}

extension Resource {
  /// A `page` reply without the handouts of a kind this copy of the app does not know, as the server leaves out a kind
  /// it does not know (card-routes.ts). The contract's list of kinds is closed, so one new kind would cost the student
  /// the whole page, and an app is not updated the day the server is. A reply with none is passed on as it came.
  static func known(in page: Data) -> Data {
    guard var reply = (try? JSONSerialization.jsonObject(with: page)) as? [String: Any],
      var pieces = reply["assessments"] as? [[String: Any]]
    else { return page }
    var dropped = false
    for at in pieces.indices {
      guard let handouts = pieces[at]["resources"] as? [[String: Any]] else { continue }
      let known = handouts.filter { handout in
        guard let kind = handout["kind"] as? String else { return true }
        return kindPayload(rawValue: kind) != nil
      }
      guard known.count < handouts.count else { continue }
      pieces[at]["resources"] = known
      dropped = true
    }
    guard dropped else { return page }
    reply["assessments"] = pieces
    return (try? JSONSerialization.data(withJSONObject: reply)) ?? page
  }
}
