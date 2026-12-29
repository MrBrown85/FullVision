import Foundation
import Testing

@testable import TeacherKit

/// A test marked `.noInternet` can't reach the internet over the app's ordinary connection, URLSession.shared: each
/// request is answered as with no internet, and the test fails at its end, naming every address asked for. A late one is
/// refused too, and named by the next such test. A test's own stand-in server calls `note` for an address that isn't
/// FullVision's.
struct NoInternet: TestTrait, SuiteTrait, TestScoping {
  /// The one address this file's own test asks for. No such site can exist.
  fileprivate static let proof = URL(string: "https://guard.invalid/asked")!
  private static let lock = NSLock()
  nonisolated(unsafe) private static var asked: [URL] = []
  /// Put on once and never taken off: a suite beside this one, or an app a failed test left open, may still ask.
  private static let isOn = URLProtocol.registerClass(Refusing.self)

  /// On a suite, it is for each of its tests.
  var isRecursive: Bool { true }

  /// Printed as well: one that comes after the last such test is in no test's list.
  static func note(_ url: URL) {
    print("REFUSED \(url.absoluteString)")
    lock.withLock { asked.append(url) }
  }

  /// Every address asked for while `work` runs.
  static func addresses(during work: () async -> Void) async -> [URL] {
    let before = lock.withLock { asked.count }
    #expect(isOn)
    await work()
    return lock.withLock { Array(asked.dropFirst(before)) }
  }

  func provideScope(
    for test: Test, testCase: Test.Case?, performing function: @Sendable () async throws -> Void
  ) async throws {
    var problem: (any Error)?
    let asked = await Self.addresses {
      do { try await function() } catch { problem = error }
    }.filter { $0 != Self.proof }
    #expect(asked.isEmpty, "Asked for outside the stand-in server: \(asked.map(\.absoluteString))")
    if let problem { throw problem }
  }

  private final class Refusing: URLProtocol, @unchecked Sendable {
    override static func canInit(with request: URLRequest) -> Bool { true }
    override static func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func stopLoading() {}

    override func startLoading() {
      if let url = request.url { NoInternet.note(url) }
      client?.urlProtocol(self, didFailWithError: URLError(.notConnectedToInternet))
    }
  }
}

extension Account {
  /// Nobody signed in, whoever is on this simulator: nothing is read from its Keychain, or left in the app's settings.
  static func nobody(server: URLSession = .shared) -> Account {
    let choices = UserDefaults(suiteName: UUID().uuidString)!
    return Account(keeper: NothingKept(), defaults: choices, server: server) { _ in nil }
  }

  private struct NothingKept: SessionKeeper {
    func look() -> KeptSession { .nothing }
    func write(_ session: TeacherSession?) {}
  }
}

extension Trait where Self == NoInternet {
  static var noInternet: Self { Self() }
}

struct NoInternetTests {
  /// Answered here, so it never left: looked for on the internet, this address gives another error.
  @Test func aRequestOnTheOrdinaryConnectionIsStoppedAndListed() async throws {
    var code: URLError.Code?
    let asked = await NoInternet.addresses {
      do { _ = try await URLSession.shared.data(from: NoInternet.proof) } catch { code = (error as? URLError)?.code }
    }
    #expect(asked.contains(NoInternet.proof))
    #expect(code == .notConnectedToInternet)
  }
}
