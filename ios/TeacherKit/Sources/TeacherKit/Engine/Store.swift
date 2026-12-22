import Foundation
import SQLite3

/// Where the data layer keeps what the web page keeps in localStorage: the class copies, the queue of saves and the
/// settings, by the same keys. One SQLite file in Application Support, which iOS never empties, locked while the phone
/// is and left out of backups. Every write goes to the file before it returns, so nothing a teacher did is lost when
/// the app is closed.
public final class Store: @unchecked Sendable {
  private var db: OpaquePointer?
  /// Files not yet kept (Store+Files.swift).
  var loose: [String: File] = [:]
  private var values: [String: String] = [:]
  private var order: [String] = []
  let lock = NSLock()

  /// The store at `url`, made the first time. Nil if the file can't be opened.
  public init?(url: URL) {
    let folder = url.deletingLastPathComponent()
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    let flags = SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE | SQLITE_OPEN_FILEPROTECTION_COMPLETE
    guard sqlite3_open_v2(url.path, &db, flags, nil) == SQLITE_OK else { return nil }
    exec("PRAGMA journal_mode = WAL")
    exec("CREATE TABLE IF NOT EXISTS kept (key TEXT PRIMARY KEY, value TEXT NOT NULL)")
    exec(Self.fileTables)
    var place = folder
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    try? place.setResourceValues(values)
    load()
  }

  /// The app's own store.
  public static let url = URL.applicationSupportDirectory.appending(path: "Teacher/store.sqlite")

  deinit { sqlite3_close(db) }

  func get(_ key: String) -> String? { lock.withLock { values[key] } }

  func set(_ key: String, _ value: String) {
    lock.withLock {
      if values.updateValue(value, forKey: key) == nil { order.append(key) }
      run("INSERT OR REPLACE INTO kept (key, value) VALUES (?, ?)", key, value)
    }
  }

  func remove(_ key: String) {
    lock.withLock {
      guard values.removeValue(forKey: key) != nil else { return }
      order.removeAll { $0 == key }
      run("DELETE FROM kept WHERE key = ?", key)
    }
  }

  func clear() {
    lock.withLock {
      values = [:]
      order = []
      exec("DELETE FROM kept")
    }
  }

  var count: Int { lock.withLock { order.count } }
  func key(at index: Int) -> String? { lock.withLock { order.indices.contains(index) ? order[index] : nil } }

  private func load() {
    query("SELECT key, value FROM kept ORDER BY rowid") { row in
      let key = text(row, 0)
      values[key] = text(row, 1)
      order.append(key)
    }
  }

  private func exec(_ sql: String) { sqlite3_exec(db, sql, nil, nil, nil) }

  /// Runs one statement that answers no rows. SQLITE_DONE when it worked.
  @discardableResult
  func run(_ sql: String, _ values: Any?...) -> Int32 {
    guard let statement = prepare(sql, values) else { return sqlite3_errcode(db) }
    defer { sqlite3_finalize(statement) }
    return sqlite3_step(statement)
  }

  /// Runs a question, `row` called on each answer.
  func query(_ sql: String, _ values: Any?..., row: (OpaquePointer) -> Void) {
    guard let statement = prepare(sql, values) else { return }
    defer { sqlite3_finalize(statement) }
    while sqlite3_step(statement) == SQLITE_ROW { row(statement) }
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
