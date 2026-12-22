import Foundation

/// Today's FullVision, which has every page not built here yet.
enum Today {
  static func at(_ path: String, _ asks: [URLQueryItem] = []) -> URL {
    let url = URL(string: "https://fullvision.ca")!.appending(path: path)
    return asks.isEmpty ? url : url.appending(queryItems: asks)
  }

  static let help = at("/help/")
  static let reportAProblem = at("/dashboard", [URLQueryItem(name: "report", value: "1")])
}
