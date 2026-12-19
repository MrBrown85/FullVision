import Foundation
import JavaScriptCore

/// FullVisionHost (scripts/teacher-pack/host.mjs): the network, the session, the curriculum bank
/// and the files (Engine+Files.swift).
extension Engine {
  func installHost() {
    let request: @convention(block) (String, JSValue, JSValue) -> Void = { [unowned self] json, done, file in
      let reply = Box(done)
      let body = named(file)?.data
      Task { [weak self] in
        let answer: (status: Int, text: String) = await self?.host?.send(json, file: body) ?? (0, "")
        self?.queue.async { reply.value.call(withArguments: [answer.status, answer.text]) }
      }
    }
    let session: @convention(block) () -> Any = { [unowned self] in
      if let json = host?.sessionJSON() { return json }
      return NSNull()
    }
    let refresh: @convention(block) (JSValue) -> Void = { [unowned self] done in
      let reply = Box(done)
      Task { [weak self] in
        let fresh = await self?.host?.refresh()
        self?.queue.async { reply.value.call(withArguments: [fresh.map { $0 as Any } ?? NSNull()]) }
      }
    }
    let changed: @convention(block) (String, String) -> Void = { [changed] in changed($0, $1) }
    let signOut: @convention(block) () -> Void = { [unowned self] in host?.signOut() }
    let curriculum: @convention(block) () -> Any = { [unowned self] in
      guard let url = resources.url(forResource: "curriculum", withExtension: "json") else { return NSNull() }
      return (try? String(contentsOf: url, encoding: .utf8)) ?? NSNull()
    }
    let origin: @convention(block) () -> String = { Server.url.absoluteString }
    let parts: [(String, Any)] = [
      ("__hostRequest", request), ("__hostSession", session), ("__hostRefresh", refresh),
      ("__hostSignOut", signOut), ("__hostCurriculum", curriculum), ("__hostOrigin", origin),
      ("__hostChanged", changed),
    ]
    for (name, block) in parts { context.setObject(block, forKeyedSubscript: name as NSString) }
    context.evaluateScript(
      """
      globalThis.FullVisionHost = {
        request: __hostRequest, session: __hostSession, refresh: __hostRefresh,
        signOut: __hostSignOut, curriculum: __hostCurriculum, origin: __hostOrigin, changed: __hostChanged,
      };
      """)
    installFiles()
  }
}
