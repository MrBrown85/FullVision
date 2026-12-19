import Foundation
import SQLite3

/// Where the data layer keeps what the web page keeps in localStorage: the class copies, the queue of saves and the
/// settings, by the same keys. One SQLite file in Application Support, which iOS never empties, locked while the phone
/// is and left out of backups. Every write goes to the file before it returns, so nothing a teacher did is lost when
/// the app is closed.
final class Store: @unchecked Sendable {
  private var db: OpaquePointer?
  private var values: [String: String] = [:]
  private var order: [String] = []
  private let lock = NSLock()

  /// The store at `url`, made the first time. Nil if the file can't be opened.
  init?(url: URL) {
    let folder = url.deletingLastPathComponent()
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    let flags = SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE | SQLITE_OPEN_FILEPROTECTION_COMPLETE
    guard sqlite3_open_v2(url.path, &db, flags, nil) == SQLITE_OK else { return nil }
    exec("PRAGMA journal_mode = WAL")
    exec("CREATE TABLE IF NOT EXISTS kept (key TEXT PRIMARY KEY, value TEXT NOT NULL)")
    var place = folder
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    try? place.setResourceValues(values)
    load()
  }

  /// The app's own store.
  static let url = URL.applicationSupportDirectory.appending(path: "Teacher/store.sqlite")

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
    var statement: OpaquePointer?
    guard sqlite3_prepare_v2(db, "SELECT key, value FROM kept ORDER BY rowid", -1, &statement, nil) == SQLITE_OK else {
      return
    }
    defer { sqlite3_finalize(statement) }
    while sqlite3_step(statement) == SQLITE_ROW {
      let key = String(cString: sqlite3_column_text(statement, 0))
      values[key] = String(cString: sqlite3_column_text(statement, 1))
      order.append(key)
    }
  }

  private func exec(_ sql: String) { sqlite3_exec(db, sql, nil, nil, nil) }

  private func run(_ sql: String, _ texts: String...) {
    var statement: OpaquePointer?
    guard sqlite3_prepare_v2(db, sql, -1, &statement, nil) == SQLITE_OK else { return }
    defer { sqlite3_finalize(statement) }
    let transient = unsafeBitCast(-1, to: sqlite3_destructor_type.self)
    for (index, text) in texts.enumerated() { sqlite3_bind_text(statement, Int32(index + 1), text, -1, transient) }
    sqlite3_step(statement)
  }
}
