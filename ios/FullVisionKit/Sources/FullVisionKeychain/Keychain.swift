import Foundation
import Security
import os

/// What a device keeps, when it is asked. A locked one can't say yet: ask it again once it is unlocked.
/// `unreadable`: something may be kept, and it couldn't be read for another reason.
public enum Kept<Value> {
  case found(Value), nothing, locked, unreadable

  public var isKnown: Bool {
    switch self {
    case .found, .nothing: true
    case .locked, .unreadable: false
    }
  }
}
extension Kept: Sendable where Value: Sendable {}
extension Kept: Equatable where Value: Equatable {}

/// The system's four calls. A test gives its own: a simulator never locks.
struct KeychainCalls: Sendable {
  var find: @Sendable (CFDictionary) -> (OSStatus, Data?) = { asked in
    var found: CFTypeRef?
    let status = SecItemCopyMatching(asked, &found)
    return (status, found as? Data)
  }
  var add: @Sendable (CFDictionary) -> OSStatus = { SecItemAdd($0, nil) }
  var change: @Sendable (CFDictionary, CFDictionary) -> OSStatus = { SecItemUpdate($0, $1) }
  var delete: @Sendable (CFDictionary) -> OSStatus = { SecItemDelete($0) }
}

/// The Keychain, on this device only: not in a backup, and not shared with the user's other devices. It keeps one
/// value under one service name, so each app keeps its own (the students' app: `ca.fullvision.student.session`).
public struct Keychain<Value: Codable & Sendable>: Sendable {
  public let service: String
  private let folder: URL
  // Apple says it may be used from any thread.
  private nonisolated(unsafe) let settings: UserDefaults
  private let calls: KeychainCalls
  /// Since the app started, something couldn't be read here: its settings may look empty for as long as it runs.
  private let hasMissed = OSAllocatedUnfairLock(initialState: false)

  /// Made once, as the app starts, and kept while it runs. `folder` and `settings`: the app's own, unless a test gives its own. They go with a deleted app.
  public init(service: String, folder: URL = .applicationSupportDirectory, settings: UserDefaults = .standard) {
    self.init(service: service, folder: folder, settings: settings, calls: KeychainCalls())
  }

  init(service: String, folder: URL, settings: UserDefaults, calls: KeychainCalls) {
    (self.service, self.folder, self.settings, self.calls) = (service, folder, settings, calls)
  }

  private var query: [CFString: Any] {
    let one: [CFString: Any] = [
      kSecClass: kSecClassGenericPassword, kSecAttrService: service, kSecAttrAccount: "session",
    ]
    #if os(macOS)
      return one.merging([kSecUseDataProtectionKeychain: isSigned]) { $1 }
    #else
      return one
    #endif
  }

  #if os(macOS)
    /// Whether this program on a Mac, as a test is, may use the Keychain an iPhone has. One built without a developer's signature may not, and
    /// uses the Mac's older one.
    private var isSigned: Bool {
      let asked: [CFString: Any] = [
        kSecClass: kSecClassGenericPassword, kSecAttrService: service, kSecUseDataProtectionKeychain: true,
      ]
      return SecItemCopyMatching(asked as CFDictionary, nil) != errSecMissingEntitlement
    }
  #endif

  public func read() -> Value? {
    if case .found(let value) = look() { value } else { nil }
  }

  /// The Keychain outlives a deleted app, and a phone handed on and set up again must not open the last person's page:
  /// one from before this app was put here is let go of, and is no one's. Only a start that could read everything from the
  /// first can tell that from an app updated. Any other deletes nothing, and leaves it to a later one.
  public func look() -> Kept<Value> {
    let (status, data) = calls.find(query.merging([kSecReturnData: true]) { $1 } as CFDictionary)
    switch status {
    case errSecSuccess, errSecItemNotFound: break
    default:
      hasMissed.withLock { $0 = true }
      return status == errSecInteractionNotAllowed ? .locked : .unreadable
    }
    if !isMarked {
      if status == errSecItemNotFound || settings.bool(forKey: Self.opened) {
        markOpened()
      } else if !hasMissed.withLock({ $0 }) {
        if forget() { markOpened() }
        return .nothing
      }
    }
    if status == errSecItemNotFound { return .nothing }
    // One this version can't make sense of is still someone's.
    guard let data, let value = try? JSONDecoder().decode(Value.self, from: data) else { return .unreadable }
    return .found(value)
  }

  /// A new value takes the place of the one there in one step. Where it can't, as on a locked device, the one there stays.
  public func write(_ value: Value?) {
    guard let value else {
      _ = forget()
      return
    }
    guard let data = try? JSONEncoder().encode(value) else { return }
    var answer = calls.change(query as CFDictionary, [kSecValueData: data] as CFDictionary)
    if answer == errSecItemNotFound {
      let item: [CFString: Any] = [
        kSecValueData: data, kSecAttrAccessible: kSecAttrAccessibleWhenUnlockedThisDeviceOnly,
      ]
      answer = calls.add(query.merging(item) { $1 } as CFDictionary)
    }
    // What is there now was put there by this app, whether or not it could look before.
    if answer == errSecSuccess, !isMarked { markOpened() }
  }

  /// Whether nothing is kept any more.
  public func forget() -> Bool {
    [errSecSuccess, errSecItemNotFound].contains(calls.delete(query as CFDictionary))
  }

  // MARK: Whether this app has been opened since it was put on the device

  /// In the app's settings before Dec 29 2026, and still set there.
  private static var opened: String { "opened-before" }

  /// A file, because whether it is there can be told behind the lock. Settings can look empty there.
  private var mark: URL { folder.appending(path: "FullVision/\(service).opened") }
  private var isMarked: Bool { FileManager.default.fileExists(atPath: mark.path) }

  private func markOpened() {
    try? FileManager.default.createDirectory(at: mark.deletingLastPathComponent(), withIntermediateDirectories: true)
    FileManager.default.createFile(
      atPath: mark.path, contents: nil, attributes: [.protectionKey: FileProtectionType.none])
    settings.set(true, forKey: Self.opened)
  }
}
