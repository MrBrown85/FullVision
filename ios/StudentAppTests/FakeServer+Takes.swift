import Foundation
import StudentAPI

@testable import StudentApp

/// The take routes, answered by Demo Mode's rules and noted.
extension FakeServer {
  func takeStart(_ take: TakeBegun, _ me: SignedIn) async throws(Refusal) -> TakeInfo {
    try note("rec-take-start")
    return try await demo.takeStart(take, me)
  }
  func takeLinks(_ asking: TakeAsk, _ me: SignedIn) async throws(Refusal) -> TakeLinksReply {
    try note("rec-take-links")
    return try await demo.takeLinks(asking, me)
  }
  func putPiece(_ data: Data, at url: URL) async throws(Refusal) {
    try note("put-piece")
    try await demo.putPiece(data, at: url)
  }
  func takeList(_ piece: String, device: String, _ me: SignedIn) async throws(Refusal) -> [TakeInfo] {
    try note("rec-take-list")
    return await demo.takeList(piece, device: device, me)
  }
  func takeRead(_ take: String, from: Int, device: String, _ me: SignedIn) async throws(Refusal) -> TakeReadReply {
    try note("rec-take-read")
    return try await demo.takeRead(take, from: from, device: device, me)
  }
  func takeDrop(_ take: String, _ me: SignedIn) async throws(Refusal) {
    try note("rec-take-drop")
    try await demo.takeDrop(take, me)
  }
}

extension FakeServer {
  /// The take's last piece came `seconds` ago, as if the phone that recorded it stopped then.
  func age(_ take: String, by seconds: TimeInterval) async { await demo.age(take, by: seconds) }
  func takesHeld() async -> [String: DemoTake] { await demo.takes }
}

extension DemoServer {
  func age(_ take: String, by seconds: TimeInterval) { takes[take]?.last.addTimeInterval(-seconds) }
}
