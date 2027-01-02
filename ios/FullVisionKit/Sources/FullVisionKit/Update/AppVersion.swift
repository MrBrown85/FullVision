import Foundation

/// Whether an app is too old to work. fullvision.ca/app-versions.json holds the lowest version of each app that still
/// does, and its page in the App Store. Only Colin's word raises one. With no connection, or an answer that can't be
/// read, no app is too old: it opens as usual.
public struct AppVersion: Sendable {
  /// The app's page in the App Store, or nil while it has none.
  public let page: URL?

  /// What an app too old has to update to, or nil: it still works. `app`: its name in the file.
  public static func tooOld(
    _ answer: Data?, app: String,
    mine: String = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""
  ) -> AppVersion? {
    guard let answer, let apps = try? JSONDecoder().decode([String: Entry].self, from: answer), let entry = apps[app],
      let lowest = numbers(entry.lowest), let mine = numbers(mine), mine.lexicographicallyPrecedes(lowest)
    else { return nil }
    let page = entry.page.flatMap(URL.init(string:))
    return AppVersion(page: page?.scheme == "https" && page?.host() == "apps.apple.com" ? page : nil)
  }

  /// The file as it is now, or nil. `FV_VERSIONS` is a test's own file, by path.
  public static func read() async -> Data? {
    let environment = ProcessInfo.processInfo.environment
    if let path = environment["FV_VERSIONS"] { return try? Data(contentsOf: URL(filePath: path)) }
    // The app a unit test runs in asks nothing of the internet.
    guard environment["XCTestConfigurationFilePath"] == nil else { return nil }
    let settings = URLSessionConfiguration.ephemeral
    settings.timeoutIntervalForRequest = 10
    settings.requestCachePolicy = .reloadIgnoringLocalCacheData
    let server = URLSession(configuration: settings)
    defer { server.finishTasksAndInvalidate() }
    guard let (data, answer) = try? await server.data(from: URL(string: "https://fullvision.ca/app-versions.json")!),
      (answer as? HTTPURLResponse)?.statusCode == 200
    else { return nil }
    return data
  }

  private struct Entry: Decodable {
    let lowest: String
    let page: String?
  }

  /// "1.2" as [1, 2, 0, 0], so that 1.2 is 1.2.0 and 1.10 comes after 1.9. Nil when it isn't a version.
  private static func numbers(_ version: String) -> [Int]? {
    let parts = version.split(separator: ".", omittingEmptySubsequences: false).map { Int($0) }
    guard parts.count <= 4, parts.allSatisfy({ $0 != nil }) else { return nil }
    return parts.compactMap { $0 } + Array(repeating: 0, count: 4 - parts.count)
  }
}
