import FullVisionKit

/// Where the device keeps who is signed in.
protocol SessionStore: Sendable {
  func look() -> Kept<SignedIn>
  func write(_ signedIn: SignedIn?)
  /// Signed out. False when the sign-in is still there.
  func forget() -> Bool
}

/// The shared Keychain (FullVisionKit), holding the student's sign-in under this app's own service name.
extension Keychain: SessionStore where Value == SignedIn {}

extension Keychain where Value == SignedIn {
  /// `ca.fullvision.student.session`: the name every released build used, so a signed-in student stays signed in.
  init() { self.init(service: "ca.fullvision.student.session") }
}
