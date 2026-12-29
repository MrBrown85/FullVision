import Foundation
import SQLite3

/// Where the data layer keeps what the web page keeps in localStorage: the class copies, the queue of saves and the
/// settings, by the same keys. One SQLite file in Application Support, which iOS never empties, locked while the phone
/// is (a Mac's, until the teacher first logs in after a restart) and left out of backups. Every write goes to the file
/// before it returns, so nothing a teacher did is lost when the app is closed.
public final class Store: @unchecked Sendable {
  private var db: OpaquePointer?
  let url: URL
  private let locksWithScreen: Bool
  /// Files not yet kept (Store+Files.swift).
  var loose: [String: File] = [:]
  private var values: [String: String] = [:]
  private var order: [String] = []
  private var listeners: [@Sendable (String?) -> Void] = []
  // SQLite gives this to a file it makes, and to an older one it opens, with the two beside it. Why a Mac's differs:
  // docs/decisions/2026-12-23-mac-store-while-locked.md.
  #if os(macOS)
    private static let protection = SQLITE_OPEN_FILEPROTECTION_COMPLETEUNTILFIRSTUSERAUTHENTICATION
  #else
    private static let protection = SQLITE_OPEN_FILEPROTECTION_COMPLETE
  #endif
  let lock = NSLock()

  /// The store at `url`, made the first time. Nil if the file can't be opened and read. A damaged file keeps nothing written to
  /// it, so it is put aside, and what could be read of it goes into a new one. A file that locks with the screen can't be
  /// opened behind it: only the tests, which run on a locked Mac too, open one that doesn't.
  public init?(url: URL, locksWithScreen: Bool = true) {
    self.url = url
    self.locksWithScreen = locksWithScreen
    guard open() else { return nil }
    var answers = [load() & 0xff, rowsAnswer() & 0xff]
    if answers.contains(where: [SQLITE_CORRUPT, SQLITE_NOTADB].contains) {
      let rows = readableRows().rows
      putAside()
      guard open() else { return nil }
      for (key, value) in values { write(key, value) }
      for row in rows { put(row) }
      answers = []
    }
    // One that can't be read, as behind a phone's lock, or can't be begun on a full disk, would look empty, and hide what
    // waits in it to be sent.
    guard query("SELECT 1 FROM kept LIMIT 1", row: { _ in }) & 0xff == SQLITE_DONE else { return nil }
    #if !os(macOS)
      // A phone can lock while it is being read: what came before is not all there is.
      guard answers.allSatisfy({ $0 == SQLITE_DONE }) else { return nil }
    #endif
  }

  private func open() -> Bool {
    let folder = url.deletingLastPathComponent()
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    let lock = locksWithScreen ? Self.protection : 0
    let flags = SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE | lock
    guard sqlite3_open_v2(url.path, &db, flags, nil) == SQLITE_OK else { return false }
    exec("PRAGMA journal_mode = WAL")
    exec("CREATE TABLE IF NOT EXISTS kept (key TEXT PRIMARY KEY, value TEXT NOT NULL)")
    exec(Self.fileTables)
    exec(Self.rowTables)
    var place = folder
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    try? place.setResourceValues(values)
    return true
  }

  /// SQLite's three files: the store, and the two beside it that hold its newest writes.
  private static func files(_ url: URL) -> [URL] { ["", "-wal", "-shm"].map { URL(filePath: url.path + $0) } }
  private var aside: URL { url.deletingLastPathComponent().appending(path: "damaged.sqlite") }

  private func putAside() {
    sqlite3_close(db)
    db = nil
    for (from, to) in zip(Self.files(url), Self.files(aside)) {
      try? FileManager.default.removeItem(at: to)
      try? FileManager.default.moveItem(at: from, to: to)
    }
  }

  /// The app's own store.
  public static let url = URL.applicationSupportDirectory.appending(path: "Teacher/store.sqlite")
  /// Demo Mode's, on a Mac. In a folder of its own, since a damaged store is put aside in its folder.
  public static let demo = URL.applicationSupportDirectory.appending(path: "Teacher/Demo/store.sqlite")

  deinit { sqlite3_close(db) }

  /// `listener` hears of every change to what is kept, whoever made it: the key, or nil when everything is gone.
  func onChange(_ listener: @escaping @Sendable (String?) -> Void) { lock.withLock { listeners.append(listener) } }

  /// Called inside the lock, so a listener only passes it on.
  private func tell(_ key: String?) { listeners.forEach { $0(key) } }

  public func get(_ key: String) -> String? { lock.withLock { values[key] } }

  /// Whether anything is kept under a key that starts so.
  public func has(_ start: String) -> Bool { lock.withLock { order.contains { $0.hasPrefix(start) } } }

  /// Everything kept under a key that starts so.
  public func all(startingWith start: String) -> [String: String] {
    lock.withLock { values.filter { $0.key.hasPrefix(start) } }
  }

  /// False, and nothing changed, when it could not be kept: the data layer hears of it as a web page does of full storage,
  /// and the sync dot says so. A phone's store can't be written behind its lock, and what is in memory is still sent from
  /// there, so on a phone only a full disk is a no.
  @discardableResult
  public func set(_ key: String, _ value: String) -> Bool {
    lock.withLock {
      let answer = write(key, value) & 0xff
      #if os(macOS)
        guard answer == SQLITE_DONE else { return false }
      #else
        guard answer != SQLITE_FULL else { return false }
      #endif
      if values.updateValue(value, forKey: key) == nil { order.append(key) }
      tell(key)
      return true
    }
  }

  @discardableResult
  private func write(_ key: String, _ value: String) -> Int32 {
    run("INSERT OR REPLACE INTO kept (key, value) VALUES (?, ?)", key, value)
  }

  public func remove(_ key: String) {
    lock.withLock {
      guard values.removeValue(forKey: key) != nil else { return }
      order.removeAll { $0 == key }
      run("DELETE FROM kept WHERE key = ?", key)
      tell(key)
    }
  }

  /// Everything gone, as signing out leaves it, and nothing of it left to read in the files: SQLite keeps deleted rows in
  /// them until the store is written afresh and the newest writes are emptied.
  public func wipe() {
    clear()
    clearFiles()
    lock.withLock { exec("VACUUM; PRAGMA wal_checkpoint(TRUNCATE)") }
  }

  func clear() {
    lock.withLock {
      values = [:]
      order = []
      exec("DELETE FROM kept; DELETE FROM copies; DELETE FROM rows")
      for file in Self.files(aside) { try? FileManager.default.removeItem(at: file) }
      tell(nil)
    }
  }

  var count: Int { lock.withLock { order.count } }
  func key(at index: Int) -> String? { lock.withLock { order.indices.contains(index) ? order[index] : nil } }

  /// Reads all that is kept, and answers how that went.
  private func load() -> Int32 {
    query("SELECT key, value FROM kept ORDER BY rowid") { row in
      let key = text(row, 0)
      values[key] = text(row, 1)
      order.append(key)
    }
  }

  /// Whether the new layer's rows can all be read.
  private func rowsAnswer() -> Int32 { query("SELECT length(value) FROM rows") { _ in } }

  private func exec(_ sql: String) { sqlite3_exec(db, sql, nil, nil, nil) }

  /// Runs one statement that answers no rows. SQLITE_DONE when it worked.
  @discardableResult
  func run(_ sql: String, _ values: Any?...) -> Int32 {
    guard let statement = prepare(sql, values) else { return sqlite3_errcode(db) }
    defer { sqlite3_finalize(statement) }
    return sqlite3_step(statement)
  }

  /// Runs a question, `row` called on each answer. SQLITE_DONE when it worked.
  @discardableResult
  func query(_ sql: String, _ values: Any?..., row: (OpaquePointer) -> Void) -> Int32 {
    guard let statement = prepare(sql, values) else { return sqlite3_errcode(db) }
    defer { sqlite3_finalize(statement) }
    var answer = sqlite3_step(statement)
    while answer == SQLITE_ROW {
      row(statement)
      answer = sqlite3_step(statement)
    }
    return answer
  }

  func text(_ row: OpaquePointer, _ column: Int32) -> String {
    sqlite3_column_text(row, column).map { String(cString: $0) } ?? ""
  }

  /// A statement with its texts, bytes and nils in place.
  private func prepare(_ sql: String, _ values: [Any?]) -> OpaquePointer? {
    var statement: OpaquePointer?
    guard sqlite3_prepare_v2(db, sql, -1, &statement, nil) == SQLITE_OK else { return nil }
    let transient = unsafeBitCast(-1, to: sqlite3_destructor_type.self)
    for (index, value) in values.enumerated() {
      let place = Int32(index + 1)
      if let data = value as? Data {
        data.withUnsafeBytes { _ = sqlite3_bind_blob64(statement, place, $0.baseAddress, UInt64($0.count), transient) }
      } else if let text = value as? String {
        sqlite3_bind_text(statement, place, text, -1, transient)
      } else {
        sqlite3_bind_null(statement, place)
      }
    }
    return statement
  }
}
