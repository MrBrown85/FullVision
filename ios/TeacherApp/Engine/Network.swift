import Foundation

/// One request the data layer makes (scripts/teacher-pack/host.mjs): { method, path, query, headers, body,
/// bodyBase64 }, sent to the server with the publishable key and the teacher's token. Answers (status, text); status 0
/// when there was no answer, which the data layer reads as offline and keeps the save.
enum Network {
  static func send(_ json: String, token: String?, session: URLSession = .shared) async -> (status: Int, text: String) {
    guard let request = request(json, token: token),
      let (data, response) = try? await session.data(for: request),
      let status = (response as? HTTPURLResponse)?.statusCode
    else { return (0, "") }
    return (status, String(bytes: data, encoding: .utf8) ?? "")
  }

  static func request(_ json: String, token: String?) -> URLRequest? {
    guard let all = try? JSONSerialization.jsonObject(with: Data(json.utf8)) as? [String: Any],
      let path = all["path"] as? String,
      var parts = URLComponents(url: Server.url.appending(path: path), resolvingAgainstBaseURL: false)
    else { return nil }
    if let query = all["query"] as? [[String]], !query.isEmpty {
      parts.queryItems = query.compactMap { $0.count == 2 ? URLQueryItem(name: $0[0], value: $0[1]) : nil }
    }
    guard let url = parts.url else { return nil }
    var request = URLRequest(url: url, timeoutInterval: 30)
    request.httpMethod = (all["method"] as? String) ?? "GET"
    request.setValue(Server.key, forHTTPHeaderField: "apikey")
    request.setValue("Bearer " + (token ?? Server.key), forHTTPHeaderField: "Authorization")
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    for (name, value) in (all["headers"] as? [String: String]) ?? [:] {
      request.setValue(value, forHTTPHeaderField: name)
    }
    if let base64 = all["bodyBase64"] as? String {
      request.httpBody = Data(base64Encoded: base64)
    } else if let body = all["body"], !(body is NSNull) {
      request.httpBody = try? JSONSerialization.data(withJSONObject: body, options: [.fragmentsAllowed])
    }
    return request
  }
}
