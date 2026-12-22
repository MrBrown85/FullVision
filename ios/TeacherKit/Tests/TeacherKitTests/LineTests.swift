import Foundation
import Network
import Testing

@testable import TeacherKit

/// The real WebSocket, against a small server on this Mac.
struct LineTests {
  @Test func speaksHearsAndSaysWhenItIsDown() async throws {
    let server = try await Echo()
    let line = try #require(ServerLine(server.address, over: .shared, server: server.site))
    #expect(await line.open())
    line.say("one")
    line.say("two")
    #expect(await line.hear() == "one")
    #expect(await line.hear() == "two")
    server.drop()
    #expect(await line.hear() == nil)
  }

  @Test func hangingUpEndsTheWait() async throws {
    let server = try await Echo()
    let line = try #require(ServerLine(server.address, over: .shared, server: server.site))
    #expect(await line.open())
    let waiting = Task { await line.hear() }
    try await Task.sleep(for: .milliseconds(50))
    line.hangUp()
    #expect(await waiting.value == nil)
  }

  @Test func nobodyThereIsNotOpen() async throws {
    let server = try await Echo()
    server.close()
    try await Task.sleep(for: .milliseconds(100))
    let line = try #require(ServerLine(server.address, over: .shared, server: server.site))
    #expect(await line.open() == false)
  }

  /// The address holds the project's key, and the words the teacher's token: they go to no one else.
  @Test(arguments: ["wss://example.com/realtime", "ws://\(Server.url.host()!)/realtime", "https://example.com"])
  func onlyFullVisionsOwnServer(_ address: String) throws {
    #expect(ServerLine(try #require(URL(string: address)), over: .shared) == nil)
  }
}

/// Says back what it hears.
private final class Echo: @unchecked Sendable {
  private let listener: NWListener
  private let connections = Locked<[NWConnection]>([])
  let site: URL
  var address: URL { URL(string: "ws://localhost:\(site.port!)/live")! }

  init() async throws {
    let setup = NWParameters.tcp
    let socket = NWProtocolWebSocket.Options()
    socket.autoReplyPing = true
    setup.defaultProtocolStack.applicationProtocols.insert(socket, at: 0)
    setup.requiredInterfaceType = .loopback
    let listener = try NWListener(using: setup)
    self.listener = listener
    let connections = connections
    listener.newConnectionHandler = { connection in
      connections.set(connections.get() + [connection])
      connection.start(queue: .global())
      Self.echo(connection)
    }
    let port = await withCheckedContinuation { (done: CheckedContinuation<UInt16, Never>) in
      listener.stateUpdateHandler = { if $0 == .ready { done.resume(returning: listener.port!.rawValue) } }
      listener.start(queue: .global())
    }
    site = URL(string: "http://localhost:\(port)")!
  }

  private static func echo(_ connection: NWConnection) {
    connection.receiveMessage { data, context, _, problem in
      guard problem == nil, let data, let context else { return }
      connection.send(content: data, contentContext: context, completion: .idempotent)
      echo(connection)
    }
  }

  func drop() { connections.get().forEach { $0.forceCancel() } }
  func close() { listener.cancel() }
  deinit { listener.cancel() }
}
