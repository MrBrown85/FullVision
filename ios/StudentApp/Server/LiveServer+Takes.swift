import Foundation
import StudentAPI

/// A take kept on the server as it is recorded, for a real card: the `rec-take` routes
/// (supabase/functions/student-submit/take-routes.ts). Each piece goes straight to the private bucket student-takes at
/// a one-time link the server signs; only the student who recorded it can read it back.
extension LiveServer {
  func takeStart(_ take: TakeBegun, _ me: SignedIn) async throws(Refusal) -> TakeInfo {
    let reply: TakeStartReply = try await ask(
      "rec-take-start",
      TakeStartRequest(
        session: me.token, enrollment_id: me.enrollment, device: take.device, assessment_id: take.piece,
        take_id: take.id, mime: take.mime, replace_take: take.replacing))
    return reply.take
  }
  func takeLinks(_ asking: TakeAsk, _ me: SignedIn) async throws(Refusal) -> TakeLinksReply {
    try await ask(
      "rec-take-links",
      TakeLinksRequest(
        session: me.token, enrollment_id: me.enrollment, device: asking.device, take_id: asking.take,
        from: asking.from, count: asking.count, ms: asking.ms.isEmpty ? nil : asking.ms))
  }
  func putPiece(_ data: Data, at url: URL) async throws(Refusal) {
    var request = URLRequest(url: url)
    request.httpMethod = "PUT"
    request.setValue("application/octet-stream", forHTTPHeaderField: "Content-Type")
    request.setValue("false", forHTTPHeaderField: "x-upsert")
    guard let (said, response) = try? await urls.upload(for: request, from: data),
      let status = (response as? HTTPURLResponse)?.statusCode, status < 500
    else { throw Refusal() }
    if 200..<300 ~= status || status == 409 { return }
    let words = String(bytes: said.prefix(1000), encoding: .utf8) ?? ""
    if status == 400, words.contains(/"409"|duplicate|already exists/.ignoresCase()) { return }
    // A link that ran out: new names are asked for.
    throw Refusal(code: status == 400 || status == 403 ? "link_expired" : "refused")
  }
  func takeList(_ piece: String, device: String, _ me: SignedIn) async throws(Refusal) -> [TakeInfo] {
    let reply: TakeListReply = try await ask(
      "rec-take-list",
      TakeListRequest(session: me.token, enrollment_id: me.enrollment, device: device, assessment_id: piece))
    return reply.takes
  }
  func takeRead(_ take: String, from: Int, device: String, _ me: SignedIn) async throws(Refusal) -> TakeReadReply {
    try await ask(
      "rec-take-read",
      TakeReadRequest(session: me.token, enrollment_id: me.enrollment, device: device, take_id: take, from: from))
  }
  func takeDrop(_ take: String, _ me: SignedIn) async throws(Refusal) {
    let _: TakeDropReply = try await ask(
      "rec-take-drop", TakeDropRequest(session: me.token, enrollment_id: me.enrollment, take_id: take))
  }
}
