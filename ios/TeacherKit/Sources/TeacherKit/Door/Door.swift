import Foundation

/// The one way a Mac or iPad screen reads or saves anything (docs/data-api.md). It asks data-api/, which runs in the
/// engine. Its types and calls are made from data-api/ (Door+Made.swift).
public struct Door: Sendable {
  let engine: Engine

  public init(_ engine: Engine) { self.engine = engine }

  /// Whether both ask the same engine.
  public func isSame(as other: Door) -> Bool { engine === other.engine }

  /// What the door answers.
  func ask<T: Decodable>(_ name: String, _ asked: any Encodable...) async throws -> T {
    let answer = try await engine.call(Self.script(name, asked)) ?? "null"
    return try JSONDecoder().decode(T.self, from: Data(answer.utf8))
  }

  /// A call that answers nothing.
  func tell(_ name: String, _ asked: any Encodable...) async throws {
    _ = try await engine.call(Self.script(name, asked))
  }

  private static func script(_ name: String, _ asked: [any Encodable]) throws -> String {
    let words = try asked.map { String(bytes: try JSONEncoder().encode($0), encoding: .utf8) ?? "null" }
    return "FullVisionDoor.\(name)(\(words.joined(separator: ", ")))"
  }
}

/// An id. Each kind is a type of its own, so a class's id can't be handed over as a student's.
public protocol DoorId: RawRepresentable, Hashable, Codable, CodingKeyRepresentable, Sendable where RawValue == String {
}
