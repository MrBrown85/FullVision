import Foundation

/// The one way a Mac or iPad screen reads or saves anything (docs/data-api.md). It asks data-api/, which runs in the
/// engine. Its types and calls are made from data-api/ (Door+Made.swift).
public struct Door: Asked {
  static let name = "FullVisionDoor"
  let engine: Engine

  public init(_ engine: Engine) { self.engine = engine }

  /// Whether both ask the same engine.
  public func isSame(as other: Door) -> Bool { engine === other.engine }

  /// The bytes of a file the door has made, which lets go of them.
  public func take(_ address: String) -> Data? {
    defer { engine.store.release(String(address.dropFirst(Engine.fileScheme.count))) }
    return engine.picture(address)
  }

  /// The page rules that run beside it.
  public var rules: Rules { Rules(engine) }
}

/// The page rules (features/*/model), which run in the engine beside the door: which rows and columns a page has, and
/// every word on it, are the web page's own. Its types and calls are made from the rules (Rules+Made.swift).
public struct Rules: Asked {
  static let name = "FullVisionRules"
  let engine: Engine

  public init(_ engine: Engine) { self.engine = engine }
}

/// What the engine answers by name (scripts/teacher-pack/door.mjs and rules.mjs).
protocol Asked: Sendable {
  static var name: String { get }
  var engine: Engine { get }
}

extension Asked {
  /// What it answers.
  func ask<T: Decodable>(_ call: String, _ asked: any Encodable...) async throws -> T {
    let answer = try await engine.call(Self.script(call, asked)) ?? "null"
    return try JSONDecoder().decode(T.self, from: Data(answer.utf8))
  }

  /// A call that answers nothing.
  func tell(_ call: String, _ asked: any Encodable...) async throws {
    _ = try await engine.call(Self.script(call, asked))
  }

  private static func script(_ call: String, _ asked: [any Encodable]) throws -> String {
    let words = try asked.map { String(bytes: try JSONEncoder().encode($0), encoding: .utf8) ?? "null" }
    return "\(name).\(call)(\(words.joined(separator: ", ")))"
  }
}

/// An id. Each kind is a type of its own, so a class's id can't be handed over as a student's.
public protocol DoorId: RawRepresentable, Hashable, Codable, CodingKeyRepresentable, Sendable where RawValue == String {
}
