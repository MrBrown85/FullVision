import Foundation
import Security

/// Where the device keeps who is signed in.
protocol SessionStore: Sendable {
  func read() -> SignedIn?
  func write(_ signedIn: SignedIn?)
}

/// The Keychain, on this device only: not in a backup, and not shared with the student's other devices.
struct Keychain: SessionStore {
  var service = "ca.fullvision.student.session"

  private var query: [CFString: Any] {
    [kSecClass: kSecClassGenericPassword, kSecAttrService: service, kSecAttrAccount: "session"]
  }

  func read() -> SignedIn? {
    var found: CFTypeRef?
    let asked = query.merging([kSecReturnData: true]) { $1 }
    guard SecItemCopyMatching(asked as CFDictionary, &found) == errSecSuccess, let data = found as? Data else {
      return nil
    }
    return try? JSONDecoder().decode(SignedIn.self, from: data)
  }

  func write(_ signedIn: SignedIn?) {
    SecItemDelete(query as CFDictionary)
    guard let signedIn, let data = try? JSONEncoder().encode(signedIn) else { return }
    let item: [CFString: Any] = [kSecValueData: data, kSecAttrAccessible: kSecAttrAccessibleWhenUnlockedThisDeviceOnly]
    SecItemAdd(query.merging(item) { $1 } as CFDictionary, nil)
  }

  /// The Keychain outlives a deleted app. A phone handed on and set up again must not open the last student's page.
  func forgetIfReinstalled(_ defaults: UserDefaults = .standard) {
    if !defaults.bool(forKey: "opened-before") { write(nil) }
    defaults.set(true, forKey: "opened-before")
  }
}
