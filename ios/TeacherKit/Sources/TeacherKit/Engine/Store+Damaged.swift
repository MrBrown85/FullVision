import Foundation
import SQLite3

/// A damaged store keeps nothing written to it, so what can be read of it goes into a new one, which then takes its place.
/// The damaged one stays where it is until the new one is written and checked. With no room for that the store doesn't
/// open, and the next try starts from the same damaged one.
///
/// On the disk: `mending.sqlite` is being written, and means nothing if the app stops. `mended.sqlite` is whole, and its
/// turn has come. `damaged.sqlite` is the one it replaced, kept until the teacher signs out.
extension Store {
  /// SQLite's three files: the store, and the two beside it that hold its newest writes.
  static func files(_ url: URL) -> [URL] { ["", "-wal", "-shm"].map { URL(filePath: url.path + $0) } }
  private func beside(_ name: String) -> URL { url.deletingLastPathComponent().appending(path: name) }
  private var mending: URL { beside("mending.sqlite") }
  private var mended: URL { beside("mended.sqlite") }
  private var aside: URL { beside("damaged.sqlite") }

  /// What was begun of the new store. SQLite's journal is there while one is written, and stays if that couldn't finish:
  /// left behind, it would be played back over the next.
  private func clearMending() {
    for file in Self.files(mending) + [beside("mending.sqlite-journal")] {
      try? FileManager.default.removeItem(at: file)
    }
  }

  static func isDamage(_ answer: Int32) -> Bool { [SQLITE_CORRUPT, SQLITE_NOTADB].contains(answer & 0xff) }

  /// Nothing of the teacher's is left in these when they have signed out.
  func clearDamaged() {
    clearMending()
    for file in [mended, aside].flatMap(Self.files) { try? FileManager.default.removeItem(at: file) }
  }

  /// Puts the new store in the damaged one's place, if one is ready. The app may have stopped at any step of it, so each
  /// step is one that is done or still to do. False if it couldn't.
  func takeMended() -> Bool {
    let disk = FileManager.default
    guard disk.fileExists(atPath: mended.path) else { return true }
    for (from, to) in zip(Self.files(url), Self.files(aside)) where disk.fileExists(atPath: from.path) {
      try? disk.removeItem(at: to)
      do { try disk.moveItem(at: from, to: to) } catch { return false }
    }
    return (try? disk.moveItem(at: mended, to: url)) != nil
  }

  /// Writes what can be read of the damaged store into a new one, and puts it in its place. False, and the damaged one as
  /// it was, if it couldn't all be written.
  func mend() -> Bool {
    clearMending()
    defer { clearMending() }
    guard writeMended() else { return false }
    close()
    for file in Self.files(aside) { try? FileManager.default.removeItem(at: file) }
    guard (try? FileManager.default.moveItem(at: mending, to: mended)) != nil else { return false }
    return takeMended()
  }

  private func writeMended() -> Bool {
    var fresh: OpaquePointer?
    defer { sqlite3_close(fresh) }
    func done(_ sql: String) -> Bool { sqlite3_exec(fresh, sql, nil, nil, nil) == SQLITE_OK }
    guard sqlite3_open_v2(mending.path, &fresh, flags, nil) == SQLITE_OK, done(Self.tables), done("BEGIN") else {
      return false
    }
    for table in ["rows", "files", "waiting", "copies", "kept"] {
      guard carry(table, to: fresh) else { return false }
    }
    guard done("COMMIT") else { return false }
    // Read back from the disk before anything relies on it.
    var said = ""
    let answer = query("PRAGMA quick_check", in: fresh) { said += text($0, 0) }
    return answer == SQLITE_DONE && said == "ok"
  }

  /// Every row of the table that can be read, in order. False if one couldn't be written, or if reading stopped for any
  /// reason but damage: a phone that locks meanwhile can be read later.
  private func carry(_ table: String, to fresh: OpaquePointer?) -> Bool {
    var write: OpaquePointer?
    defer { sqlite3_finalize(write) }
    var isWritten = true
    let answer = query("SELECT * FROM \(table) ORDER BY rowid") { row in
      let columns = sqlite3_column_count(row)
      if write == nil {
        let places = Array(repeating: "?", count: Int(columns)).joined(separator: ", ")
        sqlite3_prepare_v2(fresh, "INSERT OR REPLACE INTO \(table) VALUES (\(places))", -1, &write, nil)
      }
      for column in 0..<columns { sqlite3_bind_value(write, column + 1, sqlite3_column_value(row, column)) }
      // One that breaks the table's own rules was damaged itself.
      let kept = sqlite3_step(write) & 0xff
      if kept != SQLITE_DONE, kept != SQLITE_CONSTRAINT { isWritten = false }
      sqlite3_reset(write)
    }
    // SQLITE_ERROR: the damage took the table itself.
    return isWritten && (answer == SQLITE_DONE || answer & 0xff == SQLITE_ERROR || Self.isDamage(answer))
  }
}
