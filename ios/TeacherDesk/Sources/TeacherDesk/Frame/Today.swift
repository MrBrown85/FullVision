import Foundation
import TeacherKit

/// Today's FullVision, which has every page not built here yet.
enum Today {
  static func at(_ path: String, _ asks: [URLQueryItem] = []) -> URL {
    let url = URL(string: "https://fullvision.ca")!.appending(path: path)
    return asks.isEmpty ? url : url.appending(queryItems: asks)
  }

  /// A page the rules give as its path and query.
  static func page(_ address: String) -> URL { URL(string: "https://fullvision.ca" + address)! }

  /// Class Settings, on this class and tab.
  static func classSettings(_ classId: Door.ClassId, tab: String) -> URL {
    let asks = [URLQueryItem(name: "manage", value: tab), URLQueryItem(name: "class", value: classId.rawValue)]
    return at("/dashboard", asks)
  }

  static let help = at("/help/")
}
