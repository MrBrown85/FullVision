import Foundation
import Security
import TeacherKitTesting
import Testing

@testable import FullVisionKeychain
@testable import TeacherKit

/// An iPhone's Keychain, as far as the apps ask of it. While it refuses, it reads and keeps nothing, and still deletes.
private final class StandInKeychain: Sendable {
  /// Why it refuses: errSecInteractionNotAllowed on a locked phone. Nil when it doesn't.
  let refusal = Locked<OSStatus?>(nil)
  let kept = Locked<Data?>(nil)
  /// It can't let go of what it keeps.
  let isStuck = Locked(false)

  var calls: KeychainCalls {
    KeychainCalls(
      find: { [self] _ in
        guard let data = kept.get() else { return (errSecItemNotFound, nil) }
        return refusal.get().map { ($0, nil) } ?? (errSecSuccess, data)
      },
      add: { [self] item in
        if let refusal = refusal.get() { return refusal }
        guard kept.get() == nil else { return errSecDuplicateItem }
        kept.set((item as NSDictionary)[kSecValueData] as? Data)
        return errSecSuccess
      },
      change: { [self] _, change in
        guard kept.get() != nil else { return errSecItemNotFound }
        if let refusal = refusal.get() { return refusal }
        kept.set((change as NSDictionary)[kSecValueData] as? Data)
        return errSecSuccess
      },
      delete: { [self] _ in
        if isStuck.get() { return errSecNotAvailable }
        return kept.swap(nil) == nil ? errSecItemNotFound : errSecSuccess
      })
  }
}

/// The sign-in on a phone that is locked, or whose Keychain isn't answering: it is never taken for no sign-in, and never
/// lost.
@MainActor @Suite(.inTime)
struct LockedTests {
  private let phone = StandInKeychain()
  private var keychain: Keychain<String> { Keychain(service: "test", calls: phone.calls) }
  private func settings() throws -> UserDefaults {
    try #require(UserDefaults(suiteName: "locked-tests-\(UUID().uuidString)"))
  }
  nonisolated private static let refusals = [
    errSecInteractionNotAllowed, errSecNotAvailable, errSecInternalComponent,
  ]

  @Test(arguments: refusals)
  func aSignInThatCannotBeReadIsKept(_ refusal: OSStatus) throws {
    keychain.write("me")
    phone.refusal.set(refusal)
    #expect(keychain.look() == (refusal == errSecInteractionNotAllowed ? .locked : .unreadable))
    // The settings can't be read then either, and look like those of an app never opened.
    let settings = try settings()
    keychain.forgetIfReinstalled(settings)
    phone.refusal.set(nil)
    #expect(keychain.look() == .found("me"))
    // On an unlocked phone they are an app put back on it.
    keychain.forgetIfReinstalled(settings)
    #expect(keychain.look() == .nothing)
  }

  @Test(arguments: refusals)
  func theOldOneStaysWhenTheNewOneCannotBeKept(_ refusal: OSStatus) {
    keychain.write("old")
    phone.refusal.set(refusal)
    keychain.write("new")
    phone.refusal.set(nil)
    #expect(keychain.look() == .found("old"))
  }

  @Test func theNewOneIsKeptWhenTheOldOneCannotBeDeleted() {
    keychain.write("old")
    phone.isStuck.set(true)
    keychain.write("new")
    #expect(keychain.look() == .found("new"))
  }

  @Test func aRealSignOutLeavesNothing() {
    #expect(keychain.look() == .nothing)
    keychain.write("me")
    #expect(keychain.look() == .found("me"))
    phone.isStuck.set(true)
    #expect(!keychain.forget())
    #expect(keychain.look() == .found("me"))
    phone.isStuck.set(false)
    #expect(keychain.forget())
    #expect(keychain.look() == .nothing)
  }

  /// Each token can be had only once, so one that came while the phone was locked must take the old one's place.
  @Test func aTokenThatCameWhileLockedIsKeptOnceUnlocked() async throws {
    let server = try StandInServer(folder: Pack.folder)
    let keeper = KeptInMemory(server.session(seconds: 30))
    let account = Account(keeper: keeper, defaults: try settings(), server: server.connection, line: server.line)
    keeper.isLocked.set(true)
    #expect(await account.refresh() != nil)
    account.unlocked()
    #expect(keeper.read()?.accessToken == "access-1")
    keeper.isLocked.set(false)
    account.unlocked()
    #expect(keeper.read()?.accessToken == "access-2")
    // Signed out: it isn't put back.
    account.signOutHere()
    account.unlocked()
    #expect(keeper.read() == nil)
  }
}
