import Foundation

/// One check under a level: ticked when the work shows it.
public struct RubricCheck: Equatable, Sendable {
  public let id: String
  public let label: String
  public let ticked: Bool

  public init(id: String, label: String, ticked: Bool) { (self.id, self.label, self.ticked) = (id, label, ticked) }
}

/// One level of a criterion: its name, what it asks, its checks, and whether it is the level the work was given.
public struct RubricLevel: Equatable, Sendable {
  public let level: Int
  public let name: String
  public let descriptor: String
  public let checks: [RubricCheck]
  public let you: Bool

  public init(level: Int, name: String, descriptor: String, checks: [RubricCheck], you: Bool = false) {
    (self.level, self.name, self.descriptor, self.checks, self.you) = (level, name, descriptor, checks, you)
  }
}

/// One criterion as a card shows it: its level and words, and every level it has, lowest first.
public struct RubricRow: Equatable, Sendable {
  public let id: String
  public let name: String
  public let level: Double?
  public let text: String
  public let comment: String
  public let beyond: String?
  /// A line for one person alone, on group work.
  public let own: String?
  public let levelName: String?
  public let was: String?
  public let whole: [RubricLevel]

  public init(
    id: String, name: String, level: Double?, text: String, comment: String, beyond: String? = nil,
    own: String? = nil, levelName: String? = nil, was: String? = nil, whole: [RubricLevel] = []
  ) {
    (self.id, self.name, self.level, self.text, self.comment, self.beyond) = (id, name, level, text, comment, beyond)
    (self.own, self.levelName, self.was, self.whole) = (own, levelName, was, whole)
  }
}

/// The words on a rubric card that speak to one reader. The default speaks to a student about their own work; a
/// teacher reading about someone else changes them.
public struct RubricWords: Equatable, Sendable {
  /// What VoiceOver says of the level the work was given.
  public var ownLevel: String
  public var whose: WhoseWords

  public init(ownLevel: String, whose: WhoseWords) { (self.ownLevel, self.whose) = (ownLevel, whose) }

  public static let student = RubricWords(ownLevel: "Your level", whose: .student)
}
