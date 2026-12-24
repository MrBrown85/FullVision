import Foundation

extension Door {
  /// Keeps a file for the door to take by name, until it lets go of it or puts it with the photos waiting to send.
  public func give(_ data: Data, type: String) -> AppFile {
    AppFile(name: engine.store.put(data, type: type), bytes: Double(data.count))
  }
}
