import Foundation
import StudentAPI

@testable import StudentApp

extension FakeServer {
  func fileStart(_ file: AloneStart, _ signedIn: SignedIn) async throws(Refusal) -> FileStartReply {
    try note("file-start", file.kind)
    alones.append(file)
    return FileStartReply(
      ok: true, submission_id: file.request, state: "sending", upload_url: "https://files.example/" + file.request)
  }
  func putFile(_ data: Data, type: String, at url: URL) async throws(Refusal) {
    try note("put-file", type)
    alonePuts[url.lastPathComponent] = data.count
  }
  func fileFinish(_ submission: String, _ signedIn: SignedIn) async throws(Refusal) -> FileFinishReply {
    try note("file-finish")
    guard let file = alones.last(where: { $0.request == submission }) else { throw Refusal(code: "not_found") }
    _ = await demo.fileStart(file, signedIn)
    return FileFinishReply(ok: true, submission_id: submission, sent_at: "2026-12-19T20:00:00Z")
  }
  func keepOriginal(_ docx: Data, with submission: String, _ signedIn: SignedIn) async throws(Refusal) {
    try note("original-start")
    originals[submission] = docx.count
  }
}
