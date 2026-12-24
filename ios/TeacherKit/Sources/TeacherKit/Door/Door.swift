import Foundation

/// The one way a Mac or iPad screen reads or saves anything (docs/data-api.md). It asks data-api/, which runs in the
/// engine. Its types and calls are made from data-api/ (Door+Made.swift).
public struct Door: Asked {
  static let name = "FullVisionDoor"
  static let saves = Saves.door
  // Its words can be the server's, and hold a student's: only what kind of error it was. No connection is no fault.
  static func fault(_ words: String) -> String? {
    if words.contains("Failed to fetch") || words.hasPrefix("AbortError") { return nil }
    let kind = words.prefix(while: \.isLetter)
    return kind.hasSuffix("Error") ? String(kind) : "failed"
  }
  let engine: Engine

  public init(_ engine: Engine) { self.engine = engine }

  /// Whether both ask the same engine.
  public func isSame(as other: Door) -> Bool { engine === other.engine }

  /// The bytes of a file the door has made, which lets go of them.
  public func take(_ address: String) -> Data? {
    defer { engine.store.release(String(address.dropFirst(Engine.fileScheme.count))) }
    return engine.picture(address)
  }

  /// The bytes at an address the server lets be had for a minute, over the connection everything else goes over.
  public func fetch(_ address: String) async -> Data? {
    guard let host = engine.host,
      let found = await Network.load(address, method: "GET", headers: [:], body: nil, session: host.connection),
      found.status == 200
    else { return nil }
    return found.data
  }

  /// Keeps a picture the app has made, for the door to send. Its name, which the door lets go of.
  public func hold(_ data: Data, type: String = "image/jpeg") -> String { engine.store.put(data, type: type) }

  /// The bytes at an address the door gives a screen to show. They stay the door's.
  public func picture(_ address: String) -> Data? {
    guard address.hasPrefix("data:"), let at = address.range(of: ";base64,") else { return engine.picture(address) }
    return Data(base64Encoded: String(address[at.upperBound...]))
  }

  /// The page rules that run beside it.
  public var rules: Rules { Rules(engine) }
}

/// The page rules (features/*/model), which run in the engine beside the door: which rows and columns a page has, and
/// every word on it, are the web page's own. Its types and calls are made from the rules (Rules+Made.swift).
public struct Rules: Asked {
  static let name = "FullVisionRules"
  static let saves = Saves.rules
  static func fault(_ words: String) -> String? { words }
  let engine: Engine

  public init(_ engine: Engine) { self.engine = engine }
}

/// What the engine answers by name (scripts/teacher-pack/door.mjs and rules.mjs).
protocol Asked: Sendable {
  static var name: String { get }
  /// Its calls that save something of the teacher's.
  static var saves: Set<String> { get }
  /// What to report of a failure, or nil when it is no fault of the app's.
  static func fault(_ words: String) -> String?
  var engine: Engine { get }
}

/// Screens ask with `try?`: a fault is reported here, or nobody would hear of it.
extension Asked {
  /// What it answers.
  func ask<T: Decodable>(_ call: String, _ asked: any Encodable...) async throws -> T {
    let answer = try await answer(call, asked) ?? "null"
    do {
      return try JSONDecoder().decode(T.self, from: Data(answer.utf8))
    } catch {
      // Not the error's own words, which can hold a student's.
      engine.failed("\(Self.name).\(call): the answer is not \(T.self)")
      throw error
    }
  }

  /// A call that answers nothing.
  func tell(_ call: String, _ asked: any Encodable...) async throws {
    _ = try await answer(call, asked)
  }

  private func answer(_ call: String, _ asked: [any Encodable]) async throws -> String? {
    do {
      let answer = try await engine.call(Self.script(call, asked))
      if Self.saves.contains(call) { engine.saved(call, true) }
      return answer
    } catch Engine.Failure.script(let words) {
      if let fault = Self.fault(words) { engine.failed("\(Self.name).\(call): \(fault)") }
      if Self.saves.contains(call) { engine.saved(call, false) }
      throw Engine.Failure.script(words)
    }
  }

  private static func script(_ call: String, _ asked: [any Encodable]) throws -> String {
    let words = try asked.map { String(bytes: try JSONEncoder().encode($0), encoding: .utf8) ?? "null" }
    return "\(name).\(call)(\(words.joined(separator: ", ")))"
  }
}

/// An id. Each kind is a type of its own, so a class's id can't be handed over as a student's.
public protocol DoorId: RawRepresentable, Hashable, Codable, CodingKeyRepresentable, Sendable where RawValue == String {
}

/// A list by these crosses as an object, by its words.
extension Rules.PieceFilter: CodingKeyRepresentable {}
