import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherKit

/// On Dec 24 2026 a test's card requests reached the real server: they went over the Mac's own connection.
@MainActor @Suite(.inTime)
struct StrayTests {
  @Test func whatTheEngineAndTheDoorAskForGoesToTheStandIn() async throws {
    let server = try StandInServer(folder: Pack.folder)
    let account = Account(
      keeper: KeptInMemory(server.session()), defaults: UserDefaults(suiteName: UUID().uuidString)!,
      server: server.connection, line: server.line)
    let engine = Engine(
      store: Pack.freshStore(), host: account, resources: Bundle(path: Pack.folder.path)!, pack: "door-pack")
    try await engine.start()
    let cards = Server.url.appending(path: "functions/v1/teacher-cards").absoluteString
    #expect(
      try await engine.call("fetch('\(cards)', { method: 'POST', body: '{}' }).then(({ status }) => status)") == "200")
    #expect(server.count("teacher-cards") == 1)
    #expect(await Door(engine).fetch(Server.url.appending(path: "storage/v1/a-picture").absoluteString) != nil)
    #expect(server.count("a-picture") == 1)
  }

  /// Looked for on the internet, this address gives another error.
  @Test func aRequestOnTheMacsOwnConnectionIsRefused() async {
    #expect(Stray.isStopped)
    var code: URLError.Code?
    do { _ = try await URLSession.shared.data(from: Stray.proof) } catch { code = (error as? URLError)?.code }
    #expect(code == .notConnectedToInternet)
  }
}
