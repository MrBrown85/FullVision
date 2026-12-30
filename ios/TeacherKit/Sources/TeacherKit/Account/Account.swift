import Foundation
import FullVisionKeychain
import Observation

/// Where the signed-in teacher's session is kept while the app is closed.
public protocol SessionKeeper: Sendable {
  func look() -> KeptSession
  func write(_ session: TeacherSession?)
}

public typealias KeptSession = Kept<TeacherSession>

extension Keychain: SessionKeeper where Value == TeacherSession {}

/// Who is using the app: no one, Demo Mode, or a signed-in teacher. Also the engine's way to the server: every request
/// the data layer makes goes out here with the teacher's token, refreshed when it is about to run out.
@MainActor @Observable
public final class Account: EngineHost {
  public enum State: Equatable {
    case signedOut
    case demo
    case signedIn(TeacherSession)
  }

  public enum News { case refreshed, ended }

  public private(set) var state: State
  /// Whether the device could say who is signed in. If not, as on a locked phone, `state` is signedOut and nothing is
  /// known: ask again with a new Account.
  @ObservationIgnored public let isKnown: Bool
  /// The server has ended this session, as after a changed password: nothing more is saved until they sign in again.
  public private(set) var hasEnded = false
  /// Supabase Auth, asked over the same connection as everything else.
  public nonisolated let auth: Auth
  /// Told when the session has a new token, or the server has ended it.
  @ObservationIgnored public var onNews: (News) -> Void = { _ in }
  @ObservationIgnored private nonisolated let current = Locked<TeacherSession?>(nil)
  @ObservationIgnored private let keeper: any SessionKeeper
  @ObservationIgnored let defaults: UserDefaults
  @ObservationIgnored private nonisolated let newLine: @Sendable (URL) -> (any LiveLine)?
  @ObservationIgnored private let demoKey = "teacher-demo-mode"
  /// Signed in, and still signed in when the app is opened again.
  @ObservationIgnored private var isKept = false
  @ObservationIgnored private var refreshing: (of: TeacherSession, work: Task<TeacherSession?, Never>)?

  /// The app's own, in the Keychain.
  public convenience init(server: URLSession = .shared) {
    self.init(keeper: Self.keychain, server: server)
  }

  public nonisolated static let keychain = Keychain<TeacherSession>(service: "ca.fullvision.teacher.session")

  /// `line` opens a line for live changes: a WebSocket, unless a test has its own.
  public init(
    keeper: any SessionKeeper, defaults: UserDefaults = .standard, server: URLSession = .shared,
    line: (@Sendable (URL) -> (any LiveLine)?)? = nil
  ) {
    self.keeper = keeper
    newLine = line ?? { ServerLine($0, over: server) }
    self.defaults = defaults
    auth = Auth(server: server)
    let kept = keeper.look()
    isKnown = kept.isKnown
    if case .found(let saved) = kept {
      state = .signedIn(saved)
      isKept = true
      current.set(saved)
    } else {
      state = defaults.bool(forKey: demoKey) ? .demo : .signedOut
    }
  }

  /// The device is unlocked: a token that came while it was locked, and couldn't be kept then, is kept.
  public func unlocked() {
    if isKept, case .signedIn(let session) = state, keeper.look() != .found(session) { keeper.write(session) }
  }

  /// `kept: false` signs in until the app closes, or until `keep()`.
  public func signedIn(_ session: TeacherSession, kept: Bool = true) {
    isKept = kept
    if kept { keeper.write(session) }
    current.set(session)
    defaults.set(false, forKey: demoKey)
    hasEnded = false
    noteEnded(nil)
    state = .signedIn(session)
  }

  public func keep() {
    if case .signedIn(let session) = state { signedIn(session) }
  }

  public func startDemo() {
    defaults.set(true, forKey: demoKey)
    state = .demo
  }

  /// Signs out on this device (and at the server when it can be reached).
  public func signOutHere() {
    if case .signedIn(let session) = state, !hasEnded { Task { [auth] in await auth.signOut(session) } }
    keeper.write(nil)
    current.set(nil)
    defaults.set(false, forKey: demoKey)
    hasEnded = false
    noteEnded(nil)
    state = .signedOut
  }

  /// Signs in again with the teacher's password: it shows the password is theirs, and the server lets only a recent
  /// sign-in change some things. Nil once done.
  public func signInAgain(password: String) async -> Auth.Problem? {
    guard case .signedIn(let before) = state else { return Auth.noConnection }
    do throws(Auth.Problem) {
      let fresh = try await auth.signIn(email: before.email, password: password)
      if isHere(before.userID) { signedIn(fresh, kept: isKept) }
      return nil
    } catch { return error }
  }

  /// Changes the teacher's name, email or password at the server (`json` as Supabase Auth takes it), and keeps who they
  /// now are. Nil once done.
  public func changeAccount(_ json: String) async -> Auth.Problem? {
    let asking = current.get()
    if let asking, asking.isEnding { _ = await refreshed() }
    guard case .signedIn(let session) = state, session.userID == asking?.userID,
      let change = try? JSONSerialization.jsonObject(with: Data(json.utf8)) as? [String: Any]
    else { return Auth.noConnection }
    do throws(Auth.Problem) {
      let user = try await auth.change(session, change)
      // A new token on its way goes in first: it is for the session as it was, and would be thrown away.
      _ = await refreshing?.work.value
      guard isHere(session.userID), case .signedIn(var now) = state else { return nil }
      now.take(user)
      signedIn(now, kept: isKept)
      return nil
    } catch { return error }
  }

  private func isHere(_ userID: String) -> Bool { current.get()?.userID == userID }

  // MARK: - EngineHost

  public nonisolated var connection: URLSession { auth.server }

  public nonisolated func sessionJSON() -> String? { current.get()?.json }

  public nonisolated func send(_ json: String, file: Data?) async -> (status: Int, text: String) {
    let asking = current.get()
    if let asking, asking.isEnding { _ = await refreshed() }
    let session = current.get()
    // Signed out meanwhile, or someone else signed in: it must not go as theirs.
    guard session?.userID == asking?.userID else { return (0, "") }
    // Run out, and no new token to be had yet: the same as no internet, so the save waits and goes later.
    if let session, session.isOver, await !hasEnded { return (0, "") }
    return await Network.send(json, file: file, token: session?.accessToken, session: auth.server)
  }

  public nonisolated func refresh() async -> String? { await refreshed()?.json }

  public nonisolated func line(to address: URL) -> (any LiveLine)? { newLine(address) }

  /// A new token for the session. Everyone who asks at once waits for the same one, since each can be had only once.
  private func refreshed() async -> TeacherSession? {
    guard case .signedIn(let session) = state else { return nil }
    if let refreshing, refreshing.of == session { return await refreshing.work.value }
    let work = Task { await renew(session) }
    refreshing = (session, work)
    return await work.value
  }

  private func renew(_ session: TeacherSession) async -> TeacherSession? {
    let answer: Result<TeacherSession, Auth.Problem>
    do { answer = .success(try await auth.refresh(session)) } catch { answer = .failure(error) }
    if refreshing?.of == session { refreshing = nil }
    // Signed out meanwhile, or someone else signed in: this answer is nobody's.
    guard state == .signedIn(session) else { return nil }
    switch answer {
    case .success(let fresh):
      signedIn(fresh, kept: isKept)
      onNews(.refreshed)
      return fresh
    case .failure(let problem):
      guard problem.isRefusal else { return nil }
      hasEnded = true
      noteEnded(session.userID)
      onNews(.ended)
      return nil
    }
  }

  public nonisolated func signOut() {
    let session = current.get()
    Task { @MainActor in if current.get() == session { signOutHere() } }
  }
}

/// A value read and written from any thread.
public final class Locked<T: Sendable>: @unchecked Sendable {
  private var value: T
  private let lock = NSLock()
  public init(_ value: T) { self.value = value }
  public func get() -> T { lock.withLock { value } }
  public func set(_ new: T) { lock.withLock { value = new } }
  /// Sets it, and answers what it was.
  public func swap(_ new: T) -> T {
    lock.withLock {
      defer { value = new }
      return value
    }
  }
}
