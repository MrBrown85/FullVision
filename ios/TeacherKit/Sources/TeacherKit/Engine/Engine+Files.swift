import CryptoKit
import Foundation
import JavaScriptCore

/// FullVisionHost.files and FullVisionHost.fetch (scripts/teacher-pack/files.mjs and host.mjs), and how a screen gives
/// the data layer a picture and shows one it has.
extension Engine {
  /// A picture for the data layer, as JavaScript: `addStudentWorkPages(…, [{ blob: \(file), … }])`.
  public func file(_ data: Data, type: String = "image/jpeg") -> String {
    "FullVisionTeacher.file('\(store.put(data, type: type))', \(data.count), '\(type)')"
  }

  /// The bytes at an address the data layer gives a screen: a file of the app's, or one of the sample class's.
  public func picture(_ address: String) -> Data? {
    if address.hasPrefix(Self.fileScheme) { return store.file(String(address.dropFirst(Self.fileScheme.count)))?.data }
    return sample(address)
  }

  static let fileScheme = "fullvision-file:"

  /// A file of Demo Mode's class (assets/sample-…), or what an older class's competencies became, packed into the app.
  private func sample(_ address: String) -> Data? {
    if address == "/curriculum_crosswalk.json" {
      return resources.url(forResource: "curriculum_crosswalk", withExtension: "json").flatMap {
        try? Data(contentsOf: $0)
      }
    }
    let parts = address.split(separator: "/")
    guard parts.count == 3, parts[0] == "assets", parts[1].hasPrefix("sample-"), !parts.contains("..") else {
      return nil
    }
    return resources.resourceURL.flatMap { try? Data(contentsOf: $0.appending(path: parts.joined(separator: "/"))) }
  }

  func installFiles() {
    let store = self.store
    let put: @convention(block) (String, String) -> String = { store.put(Data(base64Encoded: $0) ?? Data(), type: $1) }
    let read: @convention(block) (String) -> Any = { store.file($0)?.data.base64EncodedString() ?? NSNull() }
    let text: @convention(block) (String) -> Any = {
      store.file($0).flatMap { String(bytes: $0.data, encoding: .utf8) } ?? NSNull()
    }
    let release: @convention(block) (String) -> Void = { store.release($0) }
    let waiting: @convention(block) () -> String = { store.waiting() }
    let keep: @convention(block) (String) -> String = { store.keep($0) }
    let save: @convention(block) (String) -> Void = { store.save($0) }
    let of: @convention(block) (String) -> Any = { store.files(of: $0) ?? NSNull() }
    let drop: @convention(block) (String) -> Void = { store.drop($0) }
    let clear: @convention(block) () -> Void = { store.clearFiles() }
    let hash: @convention(block) (String) -> Any = { name in
      store.file(name).map { SHA256.hash(data: $0.data).map { String(format: "%02x", $0) }.joined() } ?? NSNull()
    }
    let parts: [String: Any] = [
      "put": put, "read": read, "text": text, "release": release, "waiting": waiting, "keep": keep, "save": save,
      "of": of, "drop": drop, "clear": clear, "hash": hash,
    ]
    let files = JSValue(newObjectIn: context)
    for (name, block) in parts { files?.setObject(block, forKeyedSubscript: name as NSString) }
    let host = context.objectForKeyedSubscript("FullVisionHost")
    host?.setObject(files, forKeyedSubscript: "files" as NSString)
    host?.setObject(fetch(), forKeyedSubscript: "fetch" as NSString)
    host?.setObject(copies(), forKeyedSubscript: "copies" as NSString)
    host?.setObject(rows(), forKeyedSubscript: "rows" as NSString)
  }

  /// FullVisionHost.rows: what the new data layer keeps (Store+Rows.swift).
  private func rows() -> JSValue? {
    let store = self.store
    let read: @convention(block) (String) -> Any = { store.rows(in: $0) ?? NSNull() }
    let spaces: @convention(block) () -> Any = { store.spaces() ?? NSNull() }
    let write: @convention(block) (String) -> String = { store.write(rows: $0) }
    let rows = JSValue(newObjectIn: context)
    for (name, block) in ["read": read, "spaces": spaces, "write": write] as [String: Any] {
      rows?.setObject(block, forKeyedSubscript: name as NSString)
    }
    return rows
  }

  /// FullVisionHost.copies: the pages of printed reports (scripts/teacher-pack/mac.mjs).
  private func copies() -> JSValue? {
    let store = self.store
    let get: @convention(block) (String) -> Any = { store.copy($0) ?? NSNull() }
    let put: @convention(block) (String, String) -> Bool = { store.keep(copy: $0, $1) }
    let drop: @convention(block) (String) -> Void = { store.drop(copy: $0) }
    let copies = JSValue(newObjectIn: context)
    for (name, block) in ["get": get, "put": put, "drop": drop] as [String: Any] {
      copies?.setObject(block, forKeyedSubscript: name as NSString)
    }
    return copies
  }

  private func fetch() -> @convention(block) (String, JSValue, JSValue) -> Void {
    { [unowned self] json, done, file in
      let reply = Box(done)
      let body = named(file)
      Task { [weak self] in
        guard let self else { return }
        let answer = await load(json, body: body?.data)
        let name = answer.map { store.put($0.data, type: $0.type) }
        self.answer(
          reply,
          [answer?.status ?? 0, name.map { $0 as Any } ?? NSNull(), answer?.data.count ?? 0, answer?.type ?? ""])
      }
    }
  }

  private func load(_ json: String, body: Data?) async -> Network.Loaded? {
    guard let all = (try? JSONSerialization.jsonObject(with: Data(json.utf8))) as? [String: Any],
      let address = all["url"] as? String
    else { return nil }
    if address.hasPrefix("/") {
      let data = sample(address)
      return Network.Loaded(status: data == nil ? 404 : 200, data: data ?? Data(), type: "")
    }
    guard let host else { return nil }
    return await Network.load(
      address, method: all["method"] as? String ?? "GET", headers: all["headers"] as? [String: String] ?? [:],
      body: body ?? (all["text"] as? String).map { Data($0.utf8) }, session: host.connection)
  }

  /// The app's file JavaScript named, or nil when it named none.
  func named(_ file: JSValue) -> Store.File? {
    file.isString ? store.file(file.toString()) : nil
  }
}
