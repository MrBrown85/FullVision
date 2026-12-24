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

  static let help = at("/help/")
}
