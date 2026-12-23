import Foundation
import Security

/// The Keychain, on this device only: not in a backup, and not shared with the user's other devices. It keeps one
/// value under one service name, so each app keeps its own (the students' app: `ca.fullvision.student.session`).
public struct Keychain<Value: Codable & Sendable>: Sendable {
  public let service: String

  public init(service: String) { self.service = service }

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
    var found: CFTypeRef?
    let asked = query.merging([kSecReturnData: true]) { $1 }
    guard SecItemCopyMatching(asked as CFDictionary, &found) == errSecSuccess, let data = found as? Data else {
      return nil
    }
    return try? JSONDecoder().decode(Value.self, from: data)
  }

  public func write(_ value: Value?) {
    SecItemDelete(query as CFDictionary)
    guard let value, let data = try? JSONEncoder().encode(value) else { return }
    let item: [CFString: Any] = [kSecValueData: data, kSecAttrAccessible: kSecAttrAccessibleWhenUnlockedThisDeviceOnly]
    SecItemAdd(query.merging(item) { $1 } as CFDictionary, nil)
  }

  /// The Keychain outlives a deleted app. A phone handed on and set up again must not open the last person's page.
  public func forgetIfReinstalled(_ defaults: UserDefaults = .standard) {
    if !defaults.bool(forKey: "opened-before") { write(nil) }
    defaults.set(true, forKey: "opened-before")
  }
}
