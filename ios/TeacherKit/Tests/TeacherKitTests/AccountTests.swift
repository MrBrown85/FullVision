import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherKit

/// Who is signed in, and the token every request carries.
@MainActor @Suite(.inTime)
struct AccountTests {
  private let server: StandInServer
  private let keeper = KeptInMemory()
  private let ask = #"{"method":"POST","path":"/rest/v1/rpc/bootstrap_teacher","body":{}}"#

  init() throws { server = try StandInServer(folder: Pack.folder) }

  private func account(_ seconds: Double) -> Account {
    keeper.write(server.session(seconds: seconds))
    let defaults = UserDefaults(suiteName: "account-tests-\(UUID().uuidString)")!
    return Account(keeper: keeper, defaults: defaults, server: server.connection, line: server.line)
  }

  @Test func requestsAtOnceShareOneNewToken() async {
    let account = account(30)
    server.pause("token", .milliseconds(100))
    let ask = ask
    await withTaskGroup { all in
      for _ in 0..<8 { all.addTask { _ = await account.send(ask, file: nil) } }
    }
    #expect(server.count("token") == 1)
    #expect(Set(server.requests.filter { $0.name == "bootstrap_teacher" }.map(\.token)) == ["Bearer access-2"])
    #expect(keeper.read()?.refreshToken == "refresh-2")
  }

  @Test func signingOutWhileATokenIsComingStaysSignedOut() async {
    let account = account(30)
    server.pause("token", .milliseconds(200))
    async let late = account.refresh()
    try? await Task.sleep(for: .milliseconds(50))
    account.signOutHere()
    #expect(await late == nil)
    #expect(account.state == .signedOut)
    #expect(keeper.read() == nil)
    #expect(account.sessionJSON() == nil)
  }

  /// The teacher signs out and another signs in, all while a new token is on its way for the first.
  private func changeTeachers(_ account: Account) async {
    while server.count("token") == 0 { try? await Task.sleep(for: .milliseconds(10)) }
    account.signOutHere()
    server.teacher(["id": "bbbbbbbb-0000-4000-8000-00000000000b", "email": "next@example.ca"])
    account.signedIn(server.session())
    server.letGo("token")
  }

  @Test func aRequestNeverLeavesWithTheNextTeachersLogin() async {
    let account = account(30)
    server.hold("token")
    async let answer = account.send(ask, file: nil)
    await changeTeachers(account)
    #expect(await answer.status == 0)
    #expect(server.count("bootstrap_teacher") == 0)
  }

  @Test func aNewPasswordNeverGoesToTheNextTeachersAccount() async {
    let account = account(30)
    server.hold("token")
    async let problem = account.changeAccount(#"{"password":"a-new-one"}"#)
    await changeTeachers(account)
    #expect(await problem == Auth.noConnection)
    #expect(server.count("user") == 0)
  }

  /// Each token can be had only once: one thrown away signs the teacher out an hour later.
  @Test func aNameChangedWhileATokenIsComingKeepsBoth() async {
    let account = account(120)
    server.pause("user", .milliseconds(100))
    server.pause("token", .milliseconds(300))
    async let problem = account.changeAccount(#"{"data":{"display_name":"Ms. Chen"}}"#)
    try? await Task.sleep(for: .milliseconds(50))
    async let fresh = account.refresh()
    #expect(await problem == nil)
    #expect(await fresh != nil)
    #expect(keeper.read()?.refreshToken == "refresh-2")
    #expect(keeper.read()?.displayName == "Ms. Chen")
  }

  /// A server in trouble, a school's filter or no internet says nothing about the session.
  @Test(arguments: [(503, #"{"msg":"down"}"#), (429, #"{"msg":"slow down"}"#), (403, "<html>Blocked</html>")])
  func onlyTheServersOwnNoEndsASession(_ status: Int, _ body: String) async {
    let account = account(-5)
    server.refuse("token", status, body)
    #expect(await account.send(ask, file: nil).status == 0)
    #expect(!account.hasEnded)
    #expect(server.count("bootstrap_teacher") == 0)
    server.allow("token")
    #expect(await account.send(ask, file: nil).status == 200)
  }

  @Test func aRefusedTokenEndsTheSessionOnce() async {
    let account = account(-5)
    var heard: [Account.News] = []
    account.onNews = { heard.append($0) }
    server.refuse("token", 400, #"{"error_code":"refresh_token_already_used","msg":"Already Used"}"#)
    #expect(await account.refresh() == nil)
    #expect(account.hasEnded)
    #expect(heard == [.ended])
  }

  @Test func aSessionNotKeptIsGoneWhenTheAppCloses() async {
    keeper.write(nil)
    let account = Account(
      keeper: keeper, defaults: UserDefaults(suiteName: "not-kept")!, server: server.connection, line: server.line)
    account.signedIn(server.session(seconds: 30), kept: false)
    #expect(await account.refresh() != nil)
    #expect(keeper.read() == nil)
    account.keep()
    #expect(keeper.read()?.accessToken == "access-2")
  }

  @Test func aStoppedEngineAnswersNoOne() async throws {
    let engine = Engine(
      store: Pack.freshStore(), host: nil, resources: Bundle(path: Pack.folder.path)!, pack: "door-pack")
    try await engine.start()
    let waiting = Task { try await engine.call("new Promise(() => {})") }
    try await Task.sleep(for: .milliseconds(50))
    await engine.stop()
    await #expect(throws: Engine.Failure.stopped) { try await waiting.value }
    await #expect(throws: Engine.Failure.stopped) { try await engine.call("1") }
    await #expect(throws: Engine.Failure.stopped) { try await engine.start() }
  }
}
