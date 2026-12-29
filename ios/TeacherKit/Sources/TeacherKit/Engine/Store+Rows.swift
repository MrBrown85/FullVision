import Foundation
import SQLite3

/// What the new data layer keeps (layer/app/): a class's marks, the changes waiting to be sent, and what Demo Mode's
/// visitor has done. Rows by a space and a key, read a space at a time, since a year's marks are too many to be read as
/// the app opens. The values are JSON, and only the data layer knows what is in them.
extension Store {
  static let rowTables = """
    CREATE TABLE IF NOT EXISTS rows (
      place INTEGER PRIMARY KEY, space TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, UNIQUE (space, key));
    """

  struct Row {
    let space: String
    let key: String
    let value: String
  }

  /// A space's rows in the order they were first written, as JSON: `[["key", value], …]`. Nil when they can't be read,
  /// which must never look like none.
  func rows(in space: String) -> String? {
    lock.withLock {
      var found: [String] = []
      let answer = query("SELECT key, value FROM rows WHERE space = ? ORDER BY place", space) { row in
        found.append("[\(Self.quoted(text(row, 0))),\(text(row, 1))]")
      }
      return answer == SQLITE_DONE ? "[" + found.joined(separator: ",") + "]" : nil
    }
  }

  /// Several writes, all or none, in the file before this returns: '' once they are, 'full' when there is no room. Each is
  /// `{ space, key, value }`, `{ space, key }` to take one out, `{ space }` for all of a space, or `{ start }` for every
  /// space whose name starts so.
  func write(rows json: String) -> String {
    guard let writes = try? JSONDecoder().decode([[String: String]].self, from: Data(json.utf8)) else {
      return "unreadable"
    }
    return lock.withLock {
      var result = run("BEGIN IMMEDIATE")
      for one in writes where result == SQLITE_DONE { result = write(one) }
      if result == SQLITE_DONE { result = run("COMMIT") }
      guard result != SQLITE_DONE else { return "" }
      run("ROLLBACK")
      return result == SQLITE_FULL ? "full" : "not kept (\(result))"
    }
  }

  private func write(_ one: [String: String]) -> Int32 {
    if let start = one["start"] {
      return start.isEmpty
        ? SQLITE_MISUSE : run("DELETE FROM rows WHERE substr(space, 1, length(?1)) = ?1", start)
    }
    guard let space = one["space"] else { return SQLITE_MISUSE }
    guard let key = one["key"] else { return run("DELETE FROM rows WHERE space = ?", space) }
    guard let value = one["value"] else { return run("DELETE FROM rows WHERE space = ? AND key = ?", space, key) }
    return run(
      """
      INSERT INTO rows (space, key, value) VALUES (?, ?, ?)
      ON CONFLICT (space, key) DO UPDATE SET value = excluded.value
      """, space, key, value)
  }

  /// Every row that can be read, and how that went: what is saved of a damaged store.
  func readableRows() -> (rows: [Row], answer: Int32) {
    var rows: [Row] = []
    let answer = query("SELECT space, key, value FROM rows ORDER BY place") {
      rows.append(Row(space: text($0, 0), key: text($0, 1), value: text($0, 2)))
    }
    return (rows, answer)
  }

  func put(_ row: Row) { _ = write(["space": row.space, "key": row.key, "value": row.value]) }

  private static func quoted(_ text: String) -> String {
    (try? JSONEncoder().encode(text)).flatMap { String(bytes: $0, encoding: .utf8) } ?? "\"\""
  }
}
