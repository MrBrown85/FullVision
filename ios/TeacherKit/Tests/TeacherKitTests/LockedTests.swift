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
  private let keychain: Keychain<String>
  private let folder: URL

  init() throws {
    folder = try Scratch.made()
    keychain = Keychain(service: "test", folder: folder, settings: try Self.settings(), calls: phone.calls)
  }

  private static func settings() throws -> UserDefaults {
    try #require(UserDefaults(suiteName: "locked-tests-\(UUID().uuidString)"))
  }

  /// The app deleted and put back on the same phone, or handed on: the Keychain is all that stays.
  private func putBack() throws -> Keychain<String> {
    Keychain(service: "test", folder: try Scratch.made(), settings: try Self.settings(), calls: phone.calls)
  }

  nonisolated private static let refusals = [
    errSecInteractionNotAllowed, errSecNotAvailable, errSecInternalComponent,
  ]

  @Test(arguments: refusals)
  func aSignInThatCannotBeReadIsKept(_ refusal: OSStatus) {
    keychain.write("me")
    phone.refusal.set(refusal)
    #expect(keychain.look() == (refusal == errSecInteractionNotAllowed ? .locked : .unreadable))
    phone.refusal.set(nil)
    #expect(keychain.look() == .found("me"))
  }

  /// Settings can look like those of an app never opened, before the phone is first unlocked after a restart.
  @Test func settingsThatLookEmptyCostNoSignIn() throws {
    keychain.write("me")
    let started = Keychain<String>(
      service: "test", folder: folder, settings: try Self.settings(), calls: phone.calls)
    #expect(started.look() == .found("me"))
  }

  /// An app from before the file, which left only its setting, updated: the first start of the new one finds the phone
  /// unlocked, locked, or not unlocked since a restart, when the setting can't be read either and looks unset.
  @Test(arguments: [(nil, true), (errSecInteractionNotAllowed, true), (errSecInteractionNotAllowed, false)])
  func anUpdateCostsNoSignIn(_ refusal: OSStatus?, _ canReadSettings: Bool) throws {
    keychain.write("me")
    let (updated, old) = (try Scratch.made(), try Self.settings())
    old.set(true, forKey: "opened-before")
    func start(_ settings: UserDefaults) -> Keychain<String> {
      Keychain(service: "test", folder: updated, settings: settings, calls: phone.calls)
    }
    phone.refusal.set(refusal)
    let first = start(canReadSettings ? old : try Self.settings())
    #expect(first.look() == (refusal == nil ? .found("me") : .locked))
    phone.refusal.set(nil)
    #expect(first.look() == .found("me"))
    #expect(first.look() == .found("me"))
    #expect(start(old).look() == .found("me"))
  }

  @Test func theLastPersonsSignInIsNoOnesOnceTheAppIsPutBack() throws {
    keychain.write("the last person")
    #expect(try putBack().look() == .nothing)
    #expect(phone.kept.get() == nil)
  }

  /// A start that couldn't read everything can't tell an app put back from one updated. The next that can, does.
  @Test(arguments: refusals)
  func anAppPutBackIsToldAtTheFirstStartThatCanReadEverything(_ refusal: OSStatus) throws {
    keychain.write("the last person")
    let (folder, settings) = (try Scratch.made(), try Self.settings())
    func start() -> Keychain<String> {
      Keychain(service: "test", folder: folder, settings: settings, calls: phone.calls)
    }
    phone.refusal.set(refusal)
    let first = start()
    #expect(!first.look().isKnown)
    phone.refusal.set(nil)
    #expect(first.look() == .found("the last person"))
    #expect(start().look() == .nothing)
    #expect(phone.kept.get() == nil)
  }

  /// The first start ever couldn't read the Keychain, and someone signed in all the same.
  @Test(arguments: refusals)
  func aSignInAfterAFirstStartThatCouldNotReadIsKept(_ refusal: OSStatus) throws {
    keychain.write("the last person")
    let again = try putBack()
    phone.refusal.set(refusal)
    #expect(!again.look().isKnown)
    phone.refusal.set(nil)
    again.write("me")
    #expect(again.look() == .found("me"))
  }

  /// A later version may keep it in another shape, and the work on the phone is still theirs.
  @Test func aSignInThatMakesNoSenseIsStillSomeones() {
    keychain.write("me")
    phone.kept.set(Data("?".utf8))
    #expect(keychain.look() == .unreadable)
    keychain.write("me again")
    #expect(keychain.look() == .found("me again"))
    phone.kept.set(Data("?".utf8))
    #expect(keychain.forget())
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
    let account = Account(keeper: keeper, defaults: try Self.settings(), server: server.connection, line: server.line)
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
