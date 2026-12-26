/// What is round every page asks for several things at once, in one question each (scripts/teacher-pack/door.mjs).
struct FrameAsks: Asked {
  static let name = "FullVisionFrame"
  static let saves: Set<String> = []
  static func fault(_ words: String) -> String? { Door.fault(words) }
  let engine: Engine
}

extension Door {
  /// What the window shows round a page, and whether it takes changes. Nil where it couldn't be read.
  public struct Frame: Decodable, Sendable {
    public let classId: ClassId?
    public let classes: [ClassChoice]?
    public let saving: Saving?
    public let isOffline: Bool?
    public let isTooOld: Bool?
    public let isLocked: Bool?
    /// The server can be asked for work.
    public let canLook: Bool?
    public let teacherName: String?

    /// Whether nothing a page shows is different. A save that couldn't be made is.
    public func isSameButSaves(as last: Frame?) -> Bool {
      guard let last else { return false }
      return classId == last.classId && classes == last.classes && isOffline == last.isOffline
        && isTooOld == last.isTooOld && isLocked == last.isLocked && canLook == last.canLook
        && teacherName == last.teacherName && (saving?.state == .problem) == (last.saving?.state == .problem)
    }
  }

  /// The student list beside a page, and how the teacher has it.
  public struct StudentList: Decodable, Sendable {
    public let order: RosterOrder
    public let show: RosterShow
    public let shows: [RosterShow]
    public let rows: [RosterRow]
  }

  public func readFrame() async throws -> Frame { try await FrameAsks(engine: engine).ask("readFrame") }

  public func readList(_ classId: ClassId) async throws -> StudentList {
    try await FrameAsks(engine: engine).ask("readList", classId)
  }
}
