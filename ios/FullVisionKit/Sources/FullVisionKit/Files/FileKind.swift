import UniformTypeIdentifiers

/// A kind of office file that is kept as it is and opened in its own app: PowerPoint, Excel, Keynote, Numbers, and for
/// reading, Word and Pages.
public struct FileKind: Equatable, Sendable {
  /// What the server calls it, and the file's ending.
  public let ending: String
  public let app: String
  public let type: String

  public init(ending: String, app: String, type: String) { (self.ending, self.app, self.type) = (ending, app, type) }

  public var what: String { app + " File" }
  public var uti: UTType? { UTType(filenameExtension: ending) }

  /// The ones a student can hand in on their own (s/send-kept.ts).
  public static let kept = [
    FileKind(
      ending: "pptx", app: "PowerPoint",
      type: "application/vnd.openxmlformats-officedocument.presentationml.presentation"),
    FileKind(ending: "ppt", app: "PowerPoint", type: "application/vnd.ms-powerpoint"),
    FileKind(ending: "xlsx", app: "Excel", type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
    FileKind(ending: "xls", app: "Excel", type: "application/vnd.ms-excel"),
    FileKind(ending: "key", app: "Keynote", type: "application/vnd.apple.keynote"),
    FileKind(ending: "numbers", app: "Numbers", type: "application/vnd.apple.numbers"),
  ]

  /// Word and Pages, which a student's writing goes in as, not on their own.
  public static let writing = [
    FileKind(
      ending: "docx", app: "Word", type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
    FileKind(ending: "pages", app: "Pages", type: "application/vnd.apple.pages"),
  ]

  /// Every kind the teacher can be shown.
  public static let all = kept + writing
}
