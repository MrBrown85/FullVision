import Foundation

extension Door {
  /// Keeps a file the teacher picked for the data layer, and answers with its name there (data-api/pickedFiles.ts).
  public func hold(_ data: Data, type: String) -> String { engine.store.put(data, type: type) }
}
