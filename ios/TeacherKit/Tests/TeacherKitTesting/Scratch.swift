import Foundation

/// Where the tests put what they make on disk. Left behind, it filled the Mac GitHub's jobs run on: 110 GB of stores in a
/// day (Dec 24 2026).
public enum Scratch {
  /// This run's own folder. All of it goes as the run ends, whatever failed. What a run that died leaves behind goes as a
  /// later one starts (ios/test-mac.sh, by this name).
  private static let folder: URL = {
    let url = URL.temporaryDirectory.appending(path: "fullvision-tests-\(UUID().uuidString)")
    try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
    atexit { Scratch.empty() }
    return url
  }()

  private static func empty() { try? FileManager.default.removeItem(at: folder) }

  /// A place for a file of this kind, with a name nothing else has.
  public static func file(_ kind: String) -> URL { folder.appending(path: "\(UUID().uuidString).\(kind)") }

  /// A new folder.
  public static func made() throws -> URL {
    let url = folder.appending(path: UUID().uuidString)
    try FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
    return url
  }

  /// A store in a folder of its own, which goes when the store does. Not when its test ends: a window still closing may
  /// be using it.
  public static func store<Store: AnyObject>(_ open: (URL) -> Store?) -> Store {
    let own = folder.appending(path: UUID().uuidString)
    let store = open(own.appending(path: "store.sqlite"))!
    objc_setAssociatedObject(store, Folder.key, Folder(own), .OBJC_ASSOCIATION_RETAIN)
    return store
  }

  private final class Folder: Sendable {
    /// Only its address is used, and it is never written to.
    nonisolated(unsafe) static let key = UnsafeRawPointer(UnsafeMutableRawPointer.allocate(byteCount: 1, alignment: 1))
    let url: URL
    init(_ url: URL) { self.url = url }
    deinit { try? FileManager.default.removeItem(at: url) }
  }
}
