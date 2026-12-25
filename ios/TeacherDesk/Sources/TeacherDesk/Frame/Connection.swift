import Network

extension Desk {
  /// Whether there is internet: once at the start, and whenever that changes.
  public nonisolated static func connection() -> AsyncStream<Bool> {
    AsyncStream { feed in
      let monitor = NWPathMonitor()
      monitor.pathUpdateHandler = { feed.yield($0.status == .satisfied) }
      feed.onTermination = { _ in monitor.cancel() }
      monitor.start(queue: .main)
    }
  }
}
