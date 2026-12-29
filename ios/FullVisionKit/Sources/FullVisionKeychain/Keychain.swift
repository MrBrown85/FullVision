import Foundation
import Security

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
  private let calls: KeychainCalls

  public init(service: String) { self.init(service: service, calls: KeychainCalls()) }

  init(service: String, calls: KeychainCalls) { (self.service, self.calls) = (service, calls) }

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
    /// Whether this Mac app may use the Keychain an iPhone has. One built without a developer's signature may not, and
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

  public func look() -> Kept<Value> {
    let (status, data) = calls.find(query.merging([kSecReturnData: true]) { $1 } as CFDictionary)
    switch status {
    case errSecSuccess:
      guard let data else { return .unreadable }
      return (try? JSONDecoder().decode(Value.self, from: data)).map { .found($0) } ?? .nothing
    case errSecItemNotFound: return .nothing
    case errSecInteractionNotAllowed: return .locked
    default: return .unreadable
    }
  }

  /// A new value takes the place of the one there in one step. Where it can't, as on a locked device, the one there stays.
  public func write(_ value: Value?) {
    guard let value else {
      _ = forget()
      return
    }
    guard let data = try? JSONEncoder().encode(value),
      calls.change(query as CFDictionary, [kSecValueData: data] as CFDictionary) == errSecItemNotFound
    else { return }
    let item: [CFString: Any] = [kSecValueData: data, kSecAttrAccessible: kSecAttrAccessibleWhenUnlockedThisDeviceOnly]
    _ = calls.add(query.merging(item) { $1 } as CFDictionary)
  }

  /// Whether nothing is kept any more.
  public func forget() -> Bool {
    [errSecSuccess, errSecItemNotFound].contains(calls.delete(query as CFDictionary))
  }

  /// The Keychain outlives a deleted app. A phone handed on and set up again must not open the last person's page.
  /// A locked phone's settings can look like those of an app never opened, so nothing is decided there. Call it once, as
  /// the app starts: settings first read behind the lock may look empty until the app is started again.
  public func forgetIfReinstalled(_ defaults: UserDefaults = .standard) {
    guard look().isKnown else { return }
    if !defaults.bool(forKey: "opened-before") { write(nil) }
    defaults.set(true, forKey: "opened-before")
  }
}
