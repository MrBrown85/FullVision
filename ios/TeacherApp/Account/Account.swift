import Foundation
import FullVisionKit
import Observation
import TeacherKit

/// Who is using the app: no one, Demo Mode, or a signed-in teacher. Also the engine's way to the server: every request
/// the data layer makes goes out here with the teacher's token, refreshed when it is about to run out.
@MainActor @Observable
final class Account: EngineHost {
  enum State: Equatable {
    case signedOut
    case demo
    case signedIn(TeacherSession)
  }

  private(set) var state: State
  @ObservationIgnored nonisolated let current = Locked<TeacherSession?>(nil)
  @ObservationIgnored private let keychain: Keychain<TeacherSession>
  @ObservationIgnored private let demoKey = "teacher-demo-mode"

  init(keychain: Keychain<TeacherSession> = Keychain(service: "ca.fullvision.teacher.session")) {
    self.keychain = keychain
    keychain.forgetIfReinstalled()
    if let saved = keychain.read() {
      state = .signedIn(saved)
      current.set(saved)
    } else {
      state = UserDefaults.standard.bool(forKey: demoKey) ? .demo : .signedOut
    }
  }

  func signedIn(_ session: TeacherSession) {
    keychain.write(session)
    current.set(session)
    UserDefaults.standard.set(false, forKey: demoKey)
    state = .signedIn(session)
  }

  func startDemo() {
    UserDefaults.standard.set(true, forKey: demoKey)
    state = .demo
  }

  /// Signs out on this phone (and at the server when it can be reached).
  func signOutHere() {
    if case .signedIn(let session) = state { Task { await Auth.signOut(session) } }
    keychain.write(nil)
    current.set(nil)
    UserDefaults.standard.set(false, forKey: demoKey)
    state = .signedOut
  }

  // MARK: - EngineHost

  nonisolated func sessionJSON() -> String? { current.get()?.json }

  nonisolated func send(_ json: String, file: Data?) async -> (status: Int, text: String) {
    var token = current.get()
    if let session = token, session.isEnding, await refresh() != nil { token = current.get() }
    return await Network.send(json, file: file, token: token?.accessToken)
  }

  nonisolated func refresh() async -> String? {
    guard let session = current.get(), let fresh = try? await Auth.refresh(session) else { return nil }
    await MainActor.run { if case .signedIn = state { signedIn(fresh) } }
    return fresh.json
  }

  nonisolated func signOut() {
    Task { @MainActor in signOutHere() }
  }
}

/// A value read and written from any thread.
final class Locked<T: Sendable>: @unchecked Sendable {
  private var value: T
  private let lock = NSLock()
  init(_ value: T) { self.value = value }
  func get() -> T { lock.withLock { value } }
  func set(_ new: T) { lock.withLock { value = new } }
}
