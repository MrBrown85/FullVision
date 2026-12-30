import Foundation
import SQLite3
import Testing

@testable import TeacherApp
@testable import TeacherKit

/// The app started where what is kept can't be read: on a locked phone, as Background Refresh starts it, or on a full
/// one. Nothing is written anywhere until it can be, and the work waiting is there then.
@MainActor @Suite(.serialized, .noInternet)
final class LockedPhoneTests {
  private final class Keeper: SessionKeeper, @unchecked Sendable {
    var kept: KeptSession
    init(_ kept: KeptSession) { self.kept = kept }
    func look() -> KeptSession { kept }
    func write(_ session: TeacherSession?) { kept = session.map { .found($0) } ?? .nothing }
  }

  private let session = TeacherSession(
    answer: Data(#"{"access_token":"a","refresh_token":"r","user":{"id":"t","email":"t@example.ca"}}"#.utf8))!
  private let keeper: Keeper
  private let settings = UserDefaults(suiteName: UUID().uuidString)!
  private let folder = URL.temporaryDirectory.appending(path: "Locked-\(UUID().uuidString)")
  private var url: URL { folder.appending(path: "store.sqlite") }
  private var isUnlocked = true

  /// A teacher is signed in, and a mark waits to be sent.
  init() throws {
    keeper = Keeper(.found(session))
    let store = try #require(Store(url: url))
    #expect(store.set("waiting", "4"))
  }
  deinit { try? FileManager.default.removeItem(at: folder) }

  private func start() -> AppStart {
    AppStart(
      account: { [keeper, settings] in Account(keeper: keeper, defaults: settings) { _ in nil } },
      store: { [url] in Store(url: url) }, isUnlocked: { [unowned self] in isUnlocked })
  }

  /// The store's files can't be opened, as behind the lock, or can again.
  private func letStoreOpen(_ canOpen: Bool) throws {
    for file in try files().keys {
      try FileManager.default.setAttributes(
        [.posixPermissions: canOpen ? 0o600 : 0], ofItemAtPath: folder.appending(path: file).path)
    }
  }

  /// Every file beside the store, and when it was last written.
  private func files() throws -> [String: Date] {
    let names = try FileManager.default.contentsOfDirectory(atPath: folder.path)
    return try Dictionary(
      uniqueKeysWithValues: names.map {
        let facts = try FileManager.default.attributesOfItem(atPath: folder.appending(path: $0).path)
        return ($0, try #require(facts[.modificationDate] as? Date))
      })
  }

  private func expectWorkIsThere(_ app: AppStart) {
    #expect(app.shut == nil)
    #expect(app.teacher?.account.state == .signedIn(session))
    #expect(app.teacher?.phase == .opening)
    #expect(app.teacher?.store.url == url)
    #expect(app.teacher?.store.get("waiting") == "4")
  }

  @Test func onALockedPhoneItWaitsAndOpensOnceUnlocked() throws {
    (keeper.kept, isUnlocked) = (.locked, false)
    try letStoreOpen(false)
    let before = try files()
    let app = start()
    app.open()
    #expect(app.teacher == nil)
    #expect(app.shut == nil)
    #expect(try files() == before)
    // The sign-in can be read a moment before the store.
    keeper.kept = .found(session)
    app.open()
    #expect(app.teacher == nil && app.shut == nil)
    isUnlocked = true
    try letStoreOpen(true)
    app.open()
    expectWorkIsThere(app)
  }

  @Test func aStoreThatWillNotOpenIsLeftAloneAndOpensOnTryAgain() throws {
    try letStoreOpen(false)
    let elsewhere = URL.temporaryDirectory.appending(path: "store.sqlite")
    try? FileManager.default.removeItem(at: elsewhere)
    let before = try files()
    let app = start()
    app.open()
    app.open()
    #expect(app.teacher == nil)
    #expect(app.shut == .store)
    #expect(try files() == before)
    #expect(!FileManager.default.fileExists(atPath: elsewhere.path))
    try letStoreOpen(true)
    app.open()
    expectWorkIsThere(app)
  }

  /// With no room for a new one, the file is there and holds nothing, and what is put in it goes nowhere.
  @Test func aStoreThatCannotBeBegunIsNotUsed() throws {
    for file in try files().keys { try FileManager.default.removeItem(at: folder.appending(path: file)) }
    try Data().write(to: url)
    try FileManager.default.setAttributes([.posixPermissions: 0o444], ofItemAtPath: url.path)
    let app = start()
    app.open()
    #expect(app.teacher == nil)
    #expect(app.shut == .store)
    try FileManager.default.setAttributes([.posixPermissions: 0o644], ofItemAtPath: url.path)
    app.open()
    let teacher = try #require(app.teacher)
    #expect(teacher.store.set("mark", "3"))
    #expect(Store(url: url)?.get("mark") == "3")
  }

  /// Its settings can be read and its waiting changes can't, as when the phone locks while they are read.
  @Test func aStoreReadOnlyInPartIsNotUsed() throws {
    var file: OpaquePointer?
    sqlite3_open_v2(url.path, &file, SQLITE_OPEN_READWRITE, nil)
    #expect(sqlite3_exec(file, "PRAGMA journal_mode = DELETE; DROP TABLE rows", nil, nil, nil) == SQLITE_OK)
    sqlite3_close(file)
    try FileManager.default.setAttributes([.posixPermissions: 0o444], ofItemAtPath: url.path)
    let app = start()
    app.open()
    #expect(app.teacher == nil)
    #expect(app.shut == .store)
    try letStoreOpen(true)
    app.open()
    expectWorkIsThere(app)
  }

  @Test func aSignInThatCannotBeReadIsNotASignOut() {
    keeper.kept = .unreadable
    let app = start()
    app.open()
    #expect(app.teacher == nil)
    #expect(app.shut == .signIn)
    keeper.kept = .found(session)
    app.open()
    expectWorkIsThere(app)
  }

  /// One that can't be read at all, as from a later version, keeps no one out. Whose the work is isn't known, so all of it
  /// waits for them.
  @Test func signingOutThereOpensSignInAndKeepsTheWork() throws {
    keeper.kept = .unreadable
    let app = start()
    app.open()
    app.signOut()
    #expect(app.shut == nil)
    #expect(app.teacher?.phase == .signIn)
    #expect(keeper.kept == .nothing)
    keeper.kept = .found(session)
    expectWorkIsThere(start())
  }

  @Test func withNoOneSignedInItAsksForASignIn() {
    keeper.kept = .nothing
    #expect(start().teacher?.phase == .signIn)
  }

  /// Another teacher's waiting work has to be put aside first (scripts/teacher-pack/waiting.mjs), and there is no room.
  @Test func aFullPhoneAsksForStorageAndOpensOnTryAgain() async throws {
    let store = try #require(Store(url: url))
    let mark = String(repeating: "m", count: 500_000)
    #expect(store.set("gb-owner", "a") && store.set("fv-sync-queue-v1", #"{"entries":[{"id":"\#(mark)"}]}"#))
    store.query("PRAGMA max_page_count = 1") { _ in }
    let teacher = Teacher(account: .nobody(), store: store)
    await teacher.startDemo()
    #expect(teacher.phase == .full)
    #expect(store.get("fv-sync-queue-v1")?.contains(mark) == true)
    store.query("PRAGMA max_page_count = 1000000") { _ in }
    // Try Again, and the loading screen that comes up while it opens (RootView). That one leaves the opening alone.
    let again = Task { await teacher.open() }
    while teacher.phase == .full { await Task.yield() }
    await teacher.openOnce()
    #expect(teacher.phase == .opening)
    await again.value
    #expect(teacher.phase == .open)
    #expect(store.rows(in: "fullvision a aside")?.contains(mark) == true)
  }

  @Test func itOpensOnce() throws {
    let app = start()
    let teacher = try #require(app.teacher)
    app.open()
    #expect(app.teacher === teacher)
  }
}
