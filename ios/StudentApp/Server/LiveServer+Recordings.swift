import Foundation
import StudentAPI

/// Recordings for a real card: the `rec` routes (supabase/functions/student-submit/recording-routes.ts). A part's file
/// goes straight to storage at the upload link the server gives, then the server checks it before it counts.
extension LiveServer {
  func recList(_ me: SignedIn) async throws(Refusal) -> RecListReply {
    try await ask("rec-list", ClassRequest(session: me.token, enrollment_id: me.enrollment))
  }
  func rec(_ piece: String, _ me: SignedIn) async throws(Refusal) -> RecReply {
    try await ask("rec", recRequest(piece, me))
  }
  func recPartStart(_ piece: String, _ part: NewPart, _ me: SignedIn) async throws(Refusal) -> RecPartStartReply {
    try await ask(
      "rec-part-start",
      RecPartStartRequest(
        session: me.token, enrollment_id: me.enrollment, assessment_id: piece, name: part.name, ms: part.ms,
        peaks: part.peaks, mime: part.mime, bytes: part.bytes, request_id: part.request))
  }
  func putAudio(_ file: URL, mime: String, at url: URL) async throws(Refusal) {
    var request = URLRequest(url: url)
    request.httpMethod = "PUT"
    request.setValue(mime, forHTTPHeaderField: "Content-Type")
    guard let (data, response) = try? await urls.upload(for: request, fromFile: file),
      let status = (response as? HTTPURLResponse)?.statusCode, status < 500
    else { throw Refusal() }
    // Put twice, the file is there already: that is the same upload.
    if 200..<300 ~= status || status == 409 { return }
    let said = String(bytes: data.prefix(1000), encoding: .utf8) ?? ""
    if status == 400, said.contains(/"409"|duplicate|already exists/.ignoresCase()) { return }
    throw Refusal(code: "refused")
  }
  func recPartFinish(_ part: String, _ me: SignedIn) async throws(Refusal) -> RecPart {
    let reply: RecPartReply = try await ask(
      "rec-part-finish", RecPartRequest(session: me.token, enrollment_id: me.enrollment, part_id: part))
    return reply.part
  }
  func recPartUpdate(_ part: String, _ patch: RecPatch, _ me: SignedIn) async throws(Refusal) -> RecPart {
    let reply: RecPartReply = try await ask(
      "rec-part-update", RecPartRequest(session: me.token, enrollment_id: me.enrollment, part_id: part, patch: patch))
    return reply.part
  }
  func recPartDelete(_ part: String, _ me: SignedIn) async throws(Refusal) {
    let _: RecDeleteReply = try await ask(
      "rec-part-delete", RecPartRequest(session: me.token, enrollment_id: me.enrollment, part_id: part))
  }
  func recLinks(_ piece: String, _ me: SignedIn) async throws(Refusal) -> [String: URL] {
    let reply: RecLinksReply = try await ask("rec-links", recRequest(piece, me))
    return reply.links.additionalProperties.compactMapValues(URL.init(string:))
  }
  func recSend(_ piece: String, request: String, transcript: RecTranscriptSent?, _ me: SignedIn) async throws(Refusal) {
    var asked = recRequest(piece, me, request: request)
    asked.transcript = transcript
    let _: RecSendReply = try await ask("rec-send", asked)
  }
  func recPartMove(_ part: String, before: String?, _ me: SignedIn) async throws(Refusal) -> [String] {
    let reply: RecOrderReply = try await ask(
      "rec-part-move", RecMoveRequest(session: me.token, enrollment_id: me.enrollment, part_id: part, before_id: before)
    )
    return reply.order
  }
  func recPartSplit(_ part: String, at: Int, request: String, _ me: SignedIn) async throws(Refusal) -> RecSplitReply {
    try await ask(
      "rec-part-split",
      RecSplitRequest(session: me.token, enrollment_id: me.enrollment, part_id: part, at: at, request_id: request))
  }
  func recFeedback(_ piece: String, _ me: SignedIn) async throws(Refusal) -> RecFeedbackReply {
    try await ask("rec-feedback", recRequest(piece, me))
  }
  func recUnsend(_ piece: String, _ me: SignedIn) async throws(Refusal) {
    let _: RecUnsendReply = try await ask("rec-unsend", recRequest(piece, me))
  }
  func recLink(_ piece: String, url: String, request: String, _ me: SignedIn) async throws(Refusal) {
    let _: RecLinkReply = try await ask("rec-link", recRequest(piece, me, request: request, url: url))
  }

  private func recRequest(_ piece: String, _ me: SignedIn, request: String? = nil, url: String? = nil) -> RecRequest {
    RecRequest(
      session: me.token, enrollment_id: me.enrollment, assessment_id: piece, request_id: request, url: url)
  }
}
