import SwiftUI

/// Pages the teacher shared, each a picture behind a link that soon stops working. A page is fetched when it is first
/// shown, and kept in memory only, until Sign Out or another class.
@MainActor
public final class SharedPages {
  private struct Links {
    let at: Date
    let asking: Task<[URL], Never>
  }

  private let fetch: (URL) async throws -> Data
  private let ask: (String) async -> [URL]
  private var links: [String: Links] = [:]
  private var pages: [String: Task<Data?, Never>] = [:]
  /// Pictures already made, until the phone is short of memory.
  private let made = NSCache<NSString, UIImage>()

  /// `fetch`: the bytes at a link. `ask`: the links of one handout's or file's pages, in order.
  public init(fetch: @escaping (URL) async throws -> Data, ask: @escaping (String) async -> [URL]) {
    (self.fetch, self.ask) = (fetch, ask)
  }

  /// Page `at` (from 0) as a picture small enough for a card, or nil when it did not come.
  public func preview(_ id: String, _ at: Int) async -> UIImage? {
    guard let data = await page(id, at), let image = UIImage(data: data), image.size.width > 0 else { return nil }
    let width = min(720, image.size.width)
    let small = await image.byPreparingThumbnail(
      ofSize: CGSize(width: width, height: width * image.size.height / image.size.width))
    if let small { made.setObject(small, forKey: "\(id)/\(at)" as NSString) }
    return small
  }

  /// The same picture at once, when it has been made.
  func ready(_ id: String, _ at: Int) -> UIImage? { made.object(forKey: "\(id)/\(at)" as NSString) }

  /// A PDF of every page, or nil when any is missing, so a student never reads part as if it were all of it.
  public func pdf(_ id: String) async -> Data? {
    let count = await urls(id, at: .now).count
    let asked = (0..<count).map { at in Task { await page(id, at) } }
    var all: [Data] = []
    for page in asked { if let data = await page.value { all.append(data) } }
    guard count > 0, all.count == count else { return nil }
    return await Task.detached { HandoutFile.pdf(of: all) }.value
  }

  /// One page's picture. A link that fails is asked for once more, with new links.
  private func page(_ id: String, _ at: Int) async -> Data? {
    let key = "\(id)/\(at)"
    if let asked = pages[key] { return await asked.value }
    let asking = Task { () -> Data? in
      for again in [false, true] {
        let urls = await urls(id, at: .now, again: again)
        if urls.indices.contains(at), let data = try? await fetch(urls[at]), UIImage(data: data) != nil {
          return data
        }
      }
      return nil
    }
    pages[key] = asking
    let data = await asking.value
    if data == nil { pages[key] = nil }
    return data
  }

  /// The pages' links. Each is signed for 60 seconds, so ones older than 45 are asked for again (s/handouts.ts).
  private func urls(_ id: String, at now: Date, again: Bool = false) async -> [URL] {
    if let kept = links[id], now.timeIntervalSince(kept.at) < (again ? 1 : 45) { return await kept.asking.value }
    let asking = Task { await ask(id) }
    links[id] = Links(at: now, asking: asking)
    let urls = await asking.value
    if urls.isEmpty { links[id] = nil }
    return urls
  }
}
