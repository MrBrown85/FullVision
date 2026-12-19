import Foundation
import StudentAPI

@testable import StudentApp

/// The recording routes, answered by Demo Mode's rules and noted.
extension FakeServer {
  func recList(_ me: SignedIn) async throws(Refusal) -> RecListReply {
    try note("rec-list")
    return try await demo.recList(me)
  }
  func rec(_ piece: String, _ me: SignedIn) async throws(Refusal) -> RecReply {
    try note("rec")
    return try await demo.rec(piece, me)
  }
  func recPartStart(_ piece: String, _ part: NewPart, _ me: SignedIn) async throws(Refusal) -> RecPartStartReply {
    try note("rec-part-start")
    return try await demo.recPartStart(piece, part, me)
  }
  func putAudio(_ file: URL, mime: String, at url: URL) async throws(Refusal) {
    try note("put-audio")
    try await demo.putAudio(file, mime: mime, at: url)
  }
  func recPartFinish(_ part: String, _ me: SignedIn) async throws(Refusal) -> RecPart {
    try note("rec-part-finish")
    return try await demo.recPartFinish(part, me)
  }
  func recPartUpdate(_ part: String, _ patch: RecPatch, _ me: SignedIn) async throws(Refusal) -> RecPart {
    try note("rec-part-update")
    return try await demo.recPartUpdate(part, patch, me)
  }
  func recPartDelete(_ part: String, _ me: SignedIn) async throws(Refusal) {
    try note("rec-part-delete")
    try await demo.recPartDelete(part, me)
  }
  func recLinks(_ piece: String, _ me: SignedIn) async throws(Refusal) -> [String: URL] {
    try note("rec-links")
    return await demo.recLinks(piece, me)
  }
  func recSend(_ piece: String, request: String, _ me: SignedIn) async throws(Refusal) {
    try note("rec-send", request)
    try await demo.recSend(piece, request: request, me)
  }
  func recUnsend(_ piece: String, _ me: SignedIn) async throws(Refusal) {
    try note("rec-unsend")
    try await demo.recUnsend(piece, me)
  }
  func recLink(_ piece: String, url: String, request: String, _ me: SignedIn) async throws(Refusal) {
    try note("rec-link", url)
    try await demo.recLink(piece, url: url, request: request, me)
  }
}
