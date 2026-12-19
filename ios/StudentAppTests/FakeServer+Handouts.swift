import Foundation
import StudentAPI

@testable import StudentApp

/// Handouts that are a web page, a text file or a book.
extension FakeServer {
  func offer(_ id: String, _ kind: HandoutFileReply.kindPayload, _ data: Data) {
    let url = URL(string: "https://store.test/\(id).\(kind.rawValue)")!
    handoutFiles[id] = HandoutFileReply(ok: true, kind: kind, bytes: data.count, title: "", url: url.absoluteString)
    files[url] = data
  }
  func handoutFile(_ id: String, _ signedIn: SignedIn) async throws(Refusal) -> HandoutFileReply {
    try note("handout-file")
    guard let reply = handoutFiles[id] else { throw Refusal() }
    return reply
  }
}
