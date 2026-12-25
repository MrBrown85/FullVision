import Foundation
import SQLite3

/// Pictures and files (scripts/teacher-pack/files.mjs): one the app has just taken or read is in memory under a name;
/// one waiting to go to the server is in the store's file with the photo queue's record of it, so it outlives the
/// app. The data layer has only the names.
extension Store {
  struct File: Sendable {
    let data: Data
    let type: String
  }

  static let fileTables = """
    CREATE TABLE IF NOT EXISTS files (name TEXT PRIMARY KEY, type TEXT NOT NULL, bytes BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS copies (id TEXT PRIMARY KEY, pages TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS waiting (id TEXT PRIMARY KEY, meta TEXT NOT NULL, photo TEXT NOT NULL, thumb TEXT);
    """

  /// Takes a file, in memory until the queue keeps it. Its name.
  func put(_ data: Data, type: String) -> String {
    let name = UUID().uuidString.lowercased()
    lock.withLock { loose[name] = File(data: data, type: type) }
    return name
  }

  func file(_ name: String) -> File? { lock.withLock { found(name) } }

  /// Lets go of a file in memory. One the queue keeps stays.
  func release(_ name: String) { lock.withLock { _ = loose.removeValue(forKey: name) } }

  /// The photo queue's records, oldest first, as a JSON list.
  func waiting() -> String {
    lock.withLock {
      var records: [String] = []
      query("SELECT meta FROM waiting ORDER BY rowid") { records.append(text($0, 0)) }
      return "[" + records.joined(separator: ",") + "]"
    }
  }

  private struct Page {
    let id: String
    let meta: String
    let photo: String
    let thumb: String?

    init?(_ item: [String: Any]) {
      guard let record = item["meta"] as? [String: Any], let id = record["id"] as? String,
        let meta = Store.json(record), let photo = item["photo"] as? String
      else { return nil }
      self.id = id
      self.meta = meta
      self.photo = photo
      thumb = item["thumb"] as? String
    }
  }

  /// Keeps pages and their files, all or none: '' once they are in the file, 'full' when the phone has no room.
  func keep(_ json: String) -> String {
    let items = (try? JSONSerialization.jsonObject(with: Data(json.utf8))) as? [[String: Any]] ?? []
    let pages = items.compactMap(Page.init)
    guard !pages.isEmpty, pages.count == items.count else { return "unreadable" }
    return lock.withLock {
      let names = pages.flatMap { [$0.photo, $0.thumb].compactMap(\.self) }
      guard names.allSatisfy({ found($0) != nil }) else { return "a file is gone" }
      var result = run("BEGIN IMMEDIATE")
      for name in names where result == SQLITE_DONE {
        guard let file = loose[name] else { continue }
        result = run("INSERT OR REPLACE INTO files (name, type, bytes) VALUES (?, ?, ?)", name, file.type, file.data)
      }
      for page in pages where result == SQLITE_DONE {
        result = run(
          "INSERT OR REPLACE INTO waiting (id, meta, photo, thumb) VALUES (?, ?, ?, ?)", page.id, page.meta, page.photo,
          page.thumb)
      }
      if result == SQLITE_DONE { result = run("COMMIT") }
      guard result == SQLITE_DONE else {
        run("ROLLBACK")
        return result == SQLITE_FULL ? "full" : "not kept (\(result))"
      }
      names.forEach { loose[$0] = nil }
      return ""
    }
  }

  /// One record, changed. Nothing if it has gone.
  func save(_ json: String) {
    guard let record = (try? JSONSerialization.jsonObject(with: Data(json.utf8))) as? [String: Any],
      let id = record["id"] as? String
    else { return }
    lock.withLock { _ = run("UPDATE waiting SET meta = ? WHERE id = ?", json, id) }
  }

  /// A record's two files, `{ photo: { file, size, type }, thumb }`, or nil.
  func files(of id: String) -> String? {
    lock.withLock {
      var names: [String: String]?
      query("SELECT photo, thumb FROM waiting WHERE id = ?", id) { row in
        names = ["photo": text(row, 0)]
        if sqlite3_column_type(row, 1) != SQLITE_NULL { names?["thumb"] = text(row, 1) }
      }
      guard let names else { return nil }
      let files = names.compactMapValues { name in
        found(name).map { ["file": name, "size": $0.data.count, "type": $0.type] as [String: Any] }
      }
      return Self.json(files)
    }
  }

  /// Records gone, and the files no other record has.
  func drop(_ json: String) {
    let ids = (try? JSONDecoder().decode([String].self, from: Data(json.utf8))) ?? []
    lock.withLock {
      run("BEGIN IMMEDIATE")
      for id in ids { run("DELETE FROM waiting WHERE id = ?", id) }
      run(
        """
        DELETE FROM files WHERE name NOT IN
          (SELECT photo FROM waiting UNION SELECT thumb FROM waiting WHERE thumb IS NOT NULL)
        """)
      run("COMMIT")
    }
  }

  /// Every record and file gone, as signing out leaves it.
  func clearFiles() {
    lock.withLock {
      loose = [:]
      run("DELETE FROM waiting")
      run("DELETE FROM files")
    }
  }

  // A printed report's pages, by the copy's id, read only when it is opened. A class's worth is too big for `kept`,
  // which is all read as the app opens.

  func copy(_ id: String) -> String? {
    lock.withLock {
      var pages: String?
      query("SELECT pages FROM copies WHERE id = ?", id) { pages = text($0, 0) }
      return pages
    }
  }

  /// False when the disk is full.
  func keep(copy id: String, _ pages: String) -> Bool {
    lock.withLock { run("INSERT OR REPLACE INTO copies (id, pages) VALUES (?, ?)", id, pages) == SQLITE_DONE }
  }

  func drop(copy id: String) { lock.withLock { _ = run("DELETE FROM copies WHERE id = ?", id) } }

  private static func json(_ value: Any) -> String? {
    (try? JSONSerialization.data(withJSONObject: value)).flatMap { String(bytes: $0, encoding: .utf8) }
  }

  private func found(_ name: String) -> File? {
    if let file = loose[name] { return file }
    var file: File?
    query("SELECT type, bytes FROM files WHERE name = ?", name) { row in
      let count = Int(sqlite3_column_bytes(row, 1))
      file = File(data: sqlite3_column_blob(row, 1).map { Data(bytes: $0, count: count) } ?? Data(), type: text(row, 0))
    }
    return file
  }
}
