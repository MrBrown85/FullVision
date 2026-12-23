import Foundation
import Testing

@testable import TeacherApp
@testable import TeacherKit

/// Signing out leaves no student's name in the app's files, and still says first what would be lost.
@MainActor
struct SignOutTests {
  /// No request of these tests leaves the phone.
  final class NoInternet: URLProtocol {
    override static func canInit(with request: URLRequest) -> Bool { true }
    override static func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func startLoading() { client?.urlProtocol(self, didFailWithError: URLError(.notConnectedToInternet)) }
    override func stopLoading() {}
  }

  private let name = "Zebediah Quill"
  private let folder = URL.temporaryDirectory.appending(path: UUID().uuidString)

  private func isInTheFiles() throws -> Bool {
    let files = try FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)
    return try files.contains { try Data(contentsOf: $0).range(of: Data(name.utf8)) != nil }
  }

  @Test func noNameCanBeReadInTheFilesAfterSigningOut() async throws {
    let setup = URLSessionConfiguration.ephemeral
    setup.protocolClasses = [NoInternet.self]
    let account = Account(keeper: StudentsTests.NothingKept(), server: URLSession(configuration: setup))
    let session = #"{"access_token":"a","refresh_token":"r","user":{"id":"aaaaaaaa-0000-4000-8000-00000000000a"}}"#
    account.signedIn(try #require(TeacherSession(answer: Data(session.utf8))))
    let store = try #require(Store(url: folder.appending(path: "store.sqlite")))
    let teacher = Teacher(account: account, store: store)
    try await teacher.engine.start()
    for index in 0..<100 { store.set("gb-scores-\(index)", String(repeating: "\(name) ", count: 200)) }
    try Data(name.utf8).write(to: folder.appending(path: "damaged.sqlite"))
    _ = try await teacher.engine.call(
      "(navigator.onLine = false, void v2Queue.push('update_student', { p_patch: { name: '\(name)' } }))")

    #expect(await teacher.signOut() == 1, "a change not sent is asked about")
    #expect(account.state != .signedOut)
    #expect(store.get("fv-sync-queue-v1")?.contains(name) == true, "and stays")

    #expect(await teacher.signOut(force: true) == nil)
    #expect(account.state == .signedOut)
    #expect(try !isInTheFiles())
  }
}
