// Made from data-api/ by scripts/door-swift.mjs. Never edit it: change the door, then run the script.
// swift-format-ignore-file

extension Door {
  public enum Access: String, Codable, CaseIterable, Sendable {
    case none
    case view
    case edit
    case manage
  }

  public struct Account: Decodable, Hashable, Sendable {
    public let name: String
    public let email: String
    public let newEmail: String
  }

  public enum Added: String, Codable, CaseIterable, Sendable {
    case added
    case notAllowed = "not allowed"
    case notFound = "not found"
    case noWords = "no words"
    case noRoom = "no room"
  }

  public struct Assessment: Decodable, Hashable, Sendable, Identifiable {
    public let id: AssessmentId
    public let title: String
    public let scoring: Scoring
    public let outOf: Double?
    public let rows: [Row]
    public let onRubric: Bool
    public let categoryId: CategoryId?
    public let moduleId: ModuleId?
    public let competencyIds: [CompetencyId]
    public let assigned: String
    public let due: String
    public let assignedShort: String
    public let dueShort: String
    public let together: Together?
    public let needsCategory: Bool
    public let colour: String
    public let someSeparate: Bool
    public let factor: String
  }

  public struct AssessmentId: DoorId {
    public let rawValue: String
    public init(rawValue: String) {
      self.rawValue = rawValue
    }
  }

  public struct Band: Decodable, Hashable, Sendable {
    public let points: String
    public let students: [StudentId]
    public let parts: [LevelPart]
  }

  public struct Below: Decodable, Hashable, Sendable {
    public let studentId: StudentId
    public let isMissing: Bool
    public let text: String
    public let level: Double
    public let name: String
  }

  public struct Benchmark: Decodable, Hashable, Sendable {
    public let total: Double
    public let windows: [ReadingWindow]
    public let latest: ReadingWindow?
    public let moves: ReadingMoves?
  }

  public enum BlankStatus: String, Codable, CaseIterable, Sendable {
    case missing
    case excused
  }

  public struct Bulletin: Decodable, Hashable, Sendable, Identifiable {
    public enum Kind: String, Codable, CaseIterable, Sendable {
      case announcement
      case reminder
    }
    public enum State: String, Codable, CaseIterable, Sendable {
      case posted
      case waiting
      case stalled
    }
    public let id: BulletinId
    public let kind: Kind
    public let words: String
    public let link: BulletinLink?
    public let files: [BulletinFile]
    public let isPinned: Bool
    public let pinnedUntil: String
    public let posted: String
    public let state: State
    public let seen: BulletinSeen?
    public let reactions: String
    public let work: BulletinWork?
  }

  public struct BulletinFile: Decodable, Hashable, Sendable {
    public enum Kind: String, Codable, CaseIterable, Sendable {
      case pdf
      case photo
    }
    public let kind: Kind
    public let name: String
    public let pages: Double
  }

  public struct BulletinId: DoorId {
    public let rawValue: String
    public init(rawValue: String) {
      self.rawValue = rawValue
    }
  }

  public struct BulletinLink: Decodable, Hashable, Sendable {
    public let href: String
    public let site: String
    public let name: String
  }

  public struct BulletinSeen: Decodable, Hashable, Sendable {
    public let words: String
    public let notSeen: String
    public let percent: Double
  }

  public struct BulletinWork: Decodable, Hashable, Sendable, Identifiable {
    public let id: AssessmentId
    public let title: String
  }

  public enum BulletinsState: String, Codable, CaseIterable, Sendable {
    case here
    case coming
    case failed
    case missing
  }

  public struct CameIn: Decodable, Hashable, Sendable {
    public enum How: String, Codable, CaseIterable, Sendable {
      case paper
      case teacher
      case student
    }
    public let how: How
    public let day: String
    public let photos: Double
    public let what: String
  }

  public struct Category: Codable, Hashable, Sendable, Identifiable {
    public var id: CategoryId
    public var name: String
    public var colour: String
    public var pill: Pill
    public var weight: Double
    public init(id: CategoryId, name: String, colour: String, pill: Pill, weight: Double) {
      self.id = id
      self.name = name
      self.colour = colour
      self.pill = pill
      self.weight = weight
    }
  }

  public struct CategoryGrade: Decodable, Hashable, Sendable {
    public let name: String
    public let share: Double
    public let grade: Shown
    public let fill: Double
  }

  public struct CategoryId: DoorId {
    public let rawValue: String
    public init(rawValue: String) {
      self.rawValue = rawValue
    }
  }

  public struct Cell: Codable, Hashable, Sendable {
    public var classId: ClassId
    public var studentId: StudentId
    public var assessmentId: AssessmentId
    public init(classId: ClassId, studentId: StudentId, assessmentId: AssessmentId) {
      self.classId = classId
      self.studentId = studentId
      self.assessmentId = assessmentId
    }
  }

  public struct CellShown: Decodable, Hashable, Sendable {
    public enum Kind: String, Codable, CaseIterable, Sendable {
      case none
      case level
      case points
      case complete
      case incomplete
      case missing
      case excused
      case dibels
    }
    public let text: String
    public let level: Double
    public let kind: Kind
    public let lines: [String]
    public let word: String
    public let late: Bool
    public let outOf: Double?
    public let outOfRange: Bool
    public let separate: Bool
  }

  public struct CellWaiting: Decodable, Hashable, Sendable {
    public let draft: Bool
    public let toGrade: Bool
    public let revising: Bool
    public let asked: String?
    public let cameIn: CameIn?
  }

  public struct ChangeId: DoorId {
    public let rawValue: String
    public init(rawValue: String) {
      self.rawValue = rawValue
    }
  }

  public struct CheckId: DoorId {
    public let rawValue: String
    public init(rawValue: String) {
      self.rawValue = rawValue
    }
  }

  public struct ClassChoice: Decodable, Hashable, Sendable, Identifiable {
    public let id: ClassId
    public let name: String
  }

  public struct ClassCompetencies: Codable, Hashable, Sendable {
    public var folders: [Folder]
    public var loose: [Competency]
    public init(folders: [Folder], loose: [Competency]) {
      self.folders = folders
      self.loose = loose
    }
  }

  public struct ClassDetails: Codable, Hashable, Sendable, Identifiable {
    public var id: ClassId
    public var firstId: String
    public var name: String
    public var block: String
    public var blockLabel: String
    public var grade: String
    public var description: String
    public var lateWork: String
    public var archived: Bool
    public var colour: String
    public var problem: NotRead?
    public var students: Double?
    public init(id: ClassId, firstId: String, name: String, block: String, blockLabel: String, grade: String, description: String, lateWork: String, archived: Bool, colour: String, problem: NotRead?, students: Double?) {
      self.id = id
      self.firstId = firstId
      self.name = name
      self.block = block
      self.blockLabel = blockLabel
      self.grade = grade
      self.description = description
      self.lateWork = lateWork
      self.archived = archived
      self.colour = colour
      self.problem = problem
      self.students = students
    }
  }

  public struct ClassFigure: Decodable, Hashable, Sendable {
    public let text: String
    public let level: Double
    public let word: String
    public let fill: Double
  }

  public struct ClassId: DoorId {
    public let rawValue: String
    public init(rawValue: String) {
      self.rawValue = rawValue
    }
  }

  public enum ClassState: String, Codable, CaseIterable, Sendable {
    case coming
    case here
    case unchecked
    case offline
    case failed
  }

  public struct Column: Decodable, Hashable, Sendable {
    public enum Takes: String, Codable, CaseIterable, Sendable {
      case piece
      case row
      case nothing
    }
    public let rowId: RowId
    public let takes: Takes
    public let name: String
    public let isCode: Bool
    public let colour: String
    public let about: String
    public let folder: String
    public let iCan: [String]
  }

  public struct Competency: Codable, Hashable, Sendable, Identifiable {
    public var id: CompetencyId
    public var name: String
    public init(id: CompetencyId, name: String) {
      self.id = id
      self.name = name
    }
  }

  public struct CompetencyId: DoorId {
    public let rawValue: String
    public init(rawValue: String) {
      self.rawValue = rawValue
    }
  }

  public struct Completion: Decodable, Hashable, Sendable {
    public let complete: [StudentId]
    public let incomplete: [StudentId]
    public let unmarked: [StudentId]
    public let missing: [StudentId]
    public let excused: [StudentId]
  }

  public struct Count: Decodable, Hashable, Sendable {
    public let total: Double
    public let students: [StudentId]
    public let assessments: [AssessmentId]
  }

  public struct Designation: Codable, Hashable, Sendable {
    public var code: String
    public var name: String
    public var words: String
    public var needsIep: Bool
    public var isModified: Bool
    public init(code: String, name: String, words: String, needsIep: Bool, isModified: Bool) {
      self.code = code
      self.name = name
      self.words = words
      self.needsIep = needsIep
      self.isModified = isModified
    }
  }

  public enum DetailRefusal: String, Codable, CaseIterable, Sendable {
    case notAllowed = "not allowed"
    case blankName = "blank name"
  }

  public struct Feedback: Decodable, Hashable, Sendable {
    public let written: Double
    public let without: [StudentId]
  }

  public struct Folder: Codable, Hashable, Sendable, Identifiable {
    public var id: FolderId
    public var name: String
    public var competencies: [Competency]
    public init(id: FolderId, name: String, competencies: [Competency]) {
      self.id = id
      self.name = name
      self.competencies = competencies
    }
  }

  public struct FolderId: DoorId {
    public let rawValue: String
    public init(rawValue: String) {
      self.rawValue = rawValue
    }
  }

  public struct GradeMove: Decodable, Hashable, Sendable {
    public let isUp: Bool
    public let words: String
  }

  public struct GradeUnit: Codable, Hashable, Sendable {
    public var studentId: StudentId
    public var group: String
    public var members: [StudentId]
    public init(studentId: StudentId, group: String, members: [StudentId]) {
      self.studentId = studentId
      self.group = group
      self.members = members
    }
  }

  public enum GradingStyle: String, Codable, CaseIterable, Sendable {
    case proficiency
    case letter
    case both
  }

  public struct HandedIn: Decodable, Hashable, Sendable {
    public let words: String
    public let grade: Shown
  }

  public struct KeptPrinting: Decodable, Hashable, Sendable {
    public enum Paper: String, Codable, CaseIterable, Sendable {
      case letter
      case legal
    }
    public enum Size: String, Codable, CaseIterable, Sendable {
      case normal
      case compact
    }
    public enum Students: String, Codable, CaseIterable, Sendable {
      case both
      case name
      case number
    }
    public enum SortBy: String, Codable, CaseIterable, Sendable {
      case last
      case first
      case number
    }
    public let paper: Paper
    public let size: Size
    public let students: Students
    public let sortBy: SortBy
    public let finalGrade: Bool
    public let average: Bool
    public let late: Bool
  }

  public struct Level: Codable, Hashable, Sendable {
    public var level: Int
    public var plusMinus: Int
    public init(level: Int, plusMinus: Int) {
      self.level = level
      self.plusMinus = plusMinus
    }
  }

  public struct LevelCount: Decodable, Hashable, Sendable {
    public let level: Double
    public let name: String
    public let students: [StudentId]
  }

  public struct LevelPart: Decodable, Hashable, Sendable {
    public let level: Double
    public let count: Double
  }

  public enum LevelWords: String, Codable, CaseIterable, Sendable {
    case auto
    case show
    case hide
  }

  public struct LinePoint: Decodable, Hashable, Sendable {
    public let across: Double
    public let up: Double
  }

  public struct MadeFile: Decodable, Hashable, Sendable {
    public let name: String
    public let address: String
  }

  public struct MapLine: Decodable, Hashable, Sendable, Identifiable {
    public let id: RowId
    public let name: String
  }

  public struct MapSection: Decodable, Hashable, Sendable {
    public let name: String
    public let lines: [MapLine]
  }

  public struct Mark: Decodable, Hashable, Sendable {
    public let levels: [RowId: Level]
    public let points: Double?
    public let complete: Bool?
    public let status: Status?
    public let locked: Bool
    public let comment: String
  }

  public struct MissingPiece: Decodable, Hashable, Sendable {
    public let title: String
    public let day: String
    public let gain: Double?
  }

  public struct Module: Codable, Hashable, Sendable, Identifiable {
    public var id: ModuleId
    public var name: String
    public var colour: String
    public init(id: ModuleId, name: String, colour: String) {
      self.id = id
      self.name = name
      self.colour = colour
    }
  }

  public struct ModuleId: DoorId {
    public let rawValue: String
    public init(rawValue: String) {
      self.rawValue = rawValue
    }
  }

  public struct NewObservation: Codable, Hashable, Sendable {
    public var text: String
    public var type: ObservationType?
    public var context: ObservationContext?
    public var tagIds: [TagId]
    public var studentId: StudentId
    public var assessmentId: AssessmentId?
    public var mapLineId: RowId?
    public var starterId: StarterId?
    public init(text: String, type: ObservationType?, context: ObservationContext?, tagIds: [TagId], studentId: StudentId, assessmentId: AssessmentId?, mapLineId: RowId?, starterId: StarterId?) {
      self.text = text
      self.type = type
      self.context = context
      self.tagIds = tagIds
      self.studentId = studentId
      self.assessmentId = assessmentId
      self.mapLineId = mapLineId
      self.starterId = starterId
    }
  }

  public struct NewStarter: Codable, Hashable, Sendable {
    public var text: String
    public var type: ObservationType?
    public var context: ObservationContext?
    public var tagIds: [TagId]
    public init(text: String, type: ObservationType?, context: ObservationContext?, tagIds: [TagId]) {
      self.text = text
      self.type = type
      self.context = context
      self.tagIds = tagIds
    }
  }

  public enum NotRead: String, Codable, CaseIterable, Sendable {
    case offline
    case failed
  }

  public struct Observation: Decodable, Hashable, Sendable, Identifiable {
    public let id: ObservationId
    public let studentId: StudentId
    public let text: String
    public let type: ObservationType?
    public let isFromReflection: Bool
  }

  public enum ObservationContext: String, Codable, CaseIterable, Sendable {
    case wholeClass = "whole-class"
    case smallGroup = "small-group"
    case independent
    case presentation
    case discussion
  }

  public struct ObservationId: DoorId {
    public let rawValue: String
    public init(rawValue: String) {
      self.rawValue = rawValue
    }
  }

  public enum ObservationType: String, Codable, CaseIterable, Sendable {
    case strength
    case growth
    case concern
    case note
  }

  public struct Overall: Decodable, Hashable, Sendable {
    public let grades: [Shown]
    public let word: String
    public let sortsBy: Double?
  }

  public struct Pill: Codable, Hashable, Sendable {
    public var fill: String
    public var words: String
    public init(fill: String, words: String) {
      self.fill = fill
      self.words = words
    }
  }

  public struct PointsShown: Decodable, Hashable, Sendable {
    public let points: String
    public let outOf: String
    public let percent: String
    public let bonus: Bool
  }

  public struct Reader: Decodable, Hashable, Sendable {
    public let studentId: StudentId
    public let words: String
    public let correct: Double
  }

  public struct ReadingCount: Decodable, Hashable, Sendable {
    public let level: Double
    public let name: String
    public let readers: [Reader]
  }

  public enum ReadingField: String, Codable, CaseIterable, Sendable {
    case orfWrc
    case orfErrors
    case mazeCorrect
    case mazeIncorrect
  }

  public struct ReadingLevel: Decodable, Hashable, Sendable {
    public let level: Double
    public let name: String
  }

  public struct ReadingMove: Decodable, Hashable, Sendable {
    public let studentId: StudentId
    public let from: ReadingLevel
    public let to: ReadingLevel
  }

  public struct ReadingMoves: Decodable, Hashable, Sendable {
    public let up: Double
    public let same: Double
    public let down: [ReadingMove]
  }

  public struct ReadingWindow: Decodable, Hashable, Sendable {
    public let name: String
    public let tested: Double
    public let words: String
    public let accuracy: String
    public let levels: [ReadingCount]
  }

  public struct ReadingWindowName: Decodable, Hashable, Sendable {
    public let key: WindowKey
    public let name: String
    public let isPicked: Bool
  }

  public enum Refusal: String, Codable, CaseIterable, Sendable {
    case notAllowed = "not allowed"
    case notFound = "not found"
    case locked
    case wrongKindOfMark = "wrong kind of mark"
    case notAPossibleMark = "not a possible mark"
    case noRoom = "no room"
  }

  public struct ResultRow: Decodable, Hashable, Sendable, Identifiable {
    public let id: RowId
    public let name: String
    public let levels: [LevelCount]
    public let average: Shown
  }

  public enum ResultsBy: String, Codable, CaseIterable, Sendable {
    case rubric
    case competency
  }

  public struct Returned: Decodable, Hashable, Sendable {
    public let students: [StudentId]
    public let names: [String]
  }

  public struct RosterBadge: Decodable, Hashable, Sendable {
    public let text: String
    public let level: Double
    public let title: String
  }

  public enum RosterOrder: String, Codable, CaseIterable, Sendable {
    case firstName
    case lastName
    case gradeLow
    case missing
    case flagged
  }

  public struct RosterRow: Decodable, Hashable, Sendable {
    public let student: Student
    public let badges: [RosterBadge]
  }

  public enum RosterShow: String, Codable, CaseIterable, Sendable {
    case grade
    case percent
    case both
    case none
  }

  public struct Row: Decodable, Hashable, Sendable, Identifiable {
    public let id: RowId
    public let name: String
  }

  public struct RowCell: Codable, Hashable, Sendable {
    public var classId: ClassId
    public var studentId: StudentId
    public var assessmentId: AssessmentId
    public var rowId: RowId?
    public init(classId: ClassId, studentId: StudentId, assessmentId: AssessmentId, rowId: RowId?) {
      self.classId = classId
      self.studentId = studentId
      self.assessmentId = assessmentId
      self.rowId = rowId
    }
  }

  public struct RowId: DoorId {
    public let rawValue: String
    public init(rawValue: String) {
      self.rawValue = rawValue
    }
  }

  public enum RowKind: String, Codable, CaseIterable, Sendable {
    case blank
    case missing
    case excused
    case late
  }

  public struct RowShown: Decodable, Hashable, Sendable {
    public let text: String
    public let level: Double
    public let word: String
    public let mixed: Bool
    public let wholePercent: String
  }

  public enum RubricColumns: String, Codable, CaseIterable, Sendable {
    case criteria
    case competencies
  }

  public struct Saved: Decodable, Hashable, Sendable {
    public let saved: Bool
    public let why: Refusal?
  }

  public struct Saving: Decodable, Hashable, Sendable {
    public enum State: String, Codable, CaseIterable, Sendable {
      case saved
      case saving
      case problem
    }
    public let state: State
    public let words: String
  }

  public struct SchoolClass: Decodable, Hashable, Sendable, Identifiable {
    public let id: ClassId
    public let name: String
    public let gradingStyle: GradingStyle
    public let archived: Bool
  }

  public struct ScoreBox: Decodable, Hashable, Sendable {
    public let text: String
    public let outOf: String
    public let percent: String
    public let factored: String
  }

  public struct ScoreSpread: Decodable, Hashable, Sendable {
    public let levels: [SpreadLevel]
    public let bands: [Band]
    public let dots: [SpreadDot]
    public let ticks: [SpreadMark]
    public let median: SpreadMark
  }

  public enum ScoresAs: String, Codable, CaseIterable, Sendable {
    case proficiency
    case percent
    case points
  }

  public enum Scoring: String, Codable, CaseIterable, Sendable {
    case levels
    case points
    case complete
    case dibels
  }

  public struct Shown: Decodable, Hashable, Sendable {
    public let text: String
    public let level: Double
  }

  public struct Span: Decodable, Hashable, Sendable {
    public let median: String
    public let lowest: String
    public let highest: String
    public let range: String
  }

  public struct SpreadDot: Decodable, Hashable, Sendable {
    public let at: Double
    public let words: String
    public let studentId: StudentId
    public let level: Double
  }

  public struct SpreadLevel: Decodable, Hashable, Sendable {
    public let level: Double
    public let name: String
    public let students: [StudentId]
    public let points: String
  }

  public struct SpreadMark: Decodable, Hashable, Sendable {
    public let at: Double
    public let words: String
  }

  public struct Standing: Decodable, Hashable, Sendable {
    public let scored: Double
    public let total: Double
    public let missing: [StudentId]
    public let excused: [StudentId]
    public let late: [StudentId]
  }

  public struct Starter: Decodable, Hashable, Sendable, Identifiable {
    public let id: StarterId
    public let text: String
    public let type: ObservationType?
    public let context: ObservationContext?
    public let tags: [Tag]
  }

  public struct StarterId: DoorId {
    public let rawValue: String
    public init(rawValue: String) {
      self.rawValue = rawValue
    }
  }

  public enum Status: String, Codable, CaseIterable, Sendable {
    case missing
    case excused
    case late
  }

  public struct Student: Codable, Hashable, Sendable, Identifiable {
    public var id: StudentId
    public var name: String
    public var shortName: String
    public var firstName: String
    public var lastName: String
    public var pronouns: String
    public var number: String
    public var flagged: Bool
    public var initials: String
    public var colour: String
    public var designations: [Designation]
    public init(id: StudentId, name: String, shortName: String, firstName: String, lastName: String, pronouns: String, number: String, flagged: Bool, initials: String, colour: String, designations: [Designation]) {
      self.id = id
      self.name = name
      self.shortName = shortName
      self.firstName = firstName
      self.lastName = lastName
      self.pronouns = pronouns
      self.number = number
      self.flagged = flagged
      self.initials = initials
      self.colour = colour
      self.designations = designations
    }
  }

  public struct StudentCard: Decodable, Hashable, Sendable {
    public let grade: Shown
    public let word: String
    public let move: GradeMove?
    public let line: [LinePoint]
    public let categories: [CategoryGrade]
    public let missing: [MissingPiece]
    public let more: Double
    public let withAll: HandedIn?
  }

  public enum StudentDetail: String, Codable, CaseIterable, Sendable {
    case lastName
    case firstName
    case preferred
    case pronouns
    case number
    case born
  }

  public struct StudentId: DoorId {
    public let rawValue: String
    public init(rawValue: String) {
      self.rawValue = rawValue
    }
  }

  public enum StudentOrder: String, Codable, CaseIterable, Sendable {
    case lastName
    case firstName
    case proficiency
    case gradeLow
    case missing
    case flagged
  }

  public enum StudentRefusal: String, Codable, CaseIterable, Sendable {
    case notAllowed = "not allowed"
    case blankFirstName = "blank first name"
    case notSaved = "not saved"
  }

  public struct StudentRow: Codable, Hashable, Sendable, Identifiable {
    public var id: StudentId
    public var key: String
    public var fullName: String
    public var lastName: String
    public var firstName: String
    public var preferred: String
    public var pronouns: String
    public var number: String
    public var born: String
    public var designations: [Designation]
    public var ell: Bool
    public init(id: StudentId, key: String, fullName: String, lastName: String, firstName: String, preferred: String, pronouns: String, number: String, born: String, designations: [Designation], ell: Bool) {
      self.id = id
      self.key = key
      self.fullName = fullName
      self.lastName = lastName
      self.firstName = firstName
      self.preferred = preferred
      self.pronouns = pronouns
      self.number = number
      self.born = born
      self.designations = designations
      self.ell = ell
    }
  }

  public enum StudentSort: String, Codable, CaseIterable, Sendable {
    case lastName
    case firstName
  }

  public struct Tag: Decodable, Hashable, Sendable, Identifiable {
    public let id: TagId
    public let name: String
    public let colour: String
  }

  public struct TagGroup: Decodable, Hashable, Sendable {
    public let name: String
    public let tags: [Tag]
  }

  public struct TagId: DoorId {
    public let rawValue: String
    public init(rawValue: String) {
      self.rawValue = rawValue
    }
  }

  public struct Term: Decodable, Hashable, Sendable {
    public let number: Double
    public let name: String
    public let starts: String
    public let ends: String
  }

  public struct ToReturn: Decodable, Hashable, Sendable {
    public let students: [StudentId]
    public let who: String
    public let leftOut: String
  }

  public enum Together: String, Codable, CaseIterable, Sendable {
    case pair
    case group
  }

  public struct TrendPoint: Decodable, Hashable, Sendable {
    public let title: String
    public let day: String
    public let text: String
    public let fill: Double
    public let isThis: Bool
  }

  public enum TypedDetail: String, Codable, CaseIterable, Sendable {
    case name
    case block
    case description
    case lateWork
  }

  public struct Undone: Codable, Hashable, Sendable {
    public var cell: RowCell?
    public init(cell: RowCell?) {
      self.cell = cell
    }
  }

  public struct Waiting: Decodable, Hashable, Sendable {
    public let toGrade: Count?
    public let toReturn: Count?
    public let questions: Count?
  }

  public enum WindowKey: String, Codable, CaseIterable, Sendable {
    case boy
    case moy
    case eoy
  }

  public struct WorkCopy: Codable, Hashable, Sendable {
    public var classId: ClassId
    public var assessmentId: AssessmentId
    public var className: String
    public init(classId: ClassId, assessmentId: AssessmentId, className: String) {
      self.classId = classId
      self.assessmentId = assessmentId
      self.className = className
    }
  }
}

/// Every read and save, by the door’s own name. What each does is said there.
extension Door {
  public func accessTo(_ classId: ClassId) async throws -> Access { try await ask("accessTo", classId) }
  public func addObservation(_ classId: ClassId, observation: NewObservation) async throws -> Added { try await ask("addObservation", classId, observation) }
  public func addStarter(_ starter: NewStarter) async throws -> StarterId? { try await ask("addStarter", starter) }
  public func addTag(_ classId: ClassId, name: String) async throws -> TagId? { try await ask("addTag", classId, name) }
  public func beginUndo() async throws -> Double { try await ask("beginUndo") }
  public func canUndo(_ id: ChangeId) async throws -> Bool { try await ask("canUndo", id) }
  public func canUndoSince(_ classId: ClassId, since: Double) async throws -> Bool { try await ask("canUndoSince", classId, since) }
  public func clearScore(_ cell: Cell) async throws -> Saved { try await ask("clearScore", cell) }
  public func countToGrade() async throws -> Double? { try await ask("countToGrade") }
  public func findCopies(_ classId: ClassId, assessmentId: AssessmentId) async throws -> [WorkCopy] { try await ask("findCopies", classId, assessmentId) }
  public func followBulletins(_ classId: ClassId) async throws { try await tell("followBulletins", classId) }
  public func forgetClasses() async throws { try await tell("forgetClasses") }
  public func hasMarkedBlanks(_ classId: ClassId, assessmentId: AssessmentId) async throws -> Bool { try await ask("hasMarkedBlanks", classId, assessmentId) }
  public func hasMarkedRow(_ classId: ClassId, studentId: StudentId) async throws -> Bool { try await ask("hasMarkedRow", classId, studentId) }
  public func hasScore(_ cell: RowCell) async throws -> Bool { try await ask("hasScore", cell) }
  public func isDemo() async throws -> Bool { try await ask("isDemo") }
  public func isLocked() async throws -> Bool { try await ask("isLocked") }
  public func isOffline() async throws -> Bool { try await ask("isOffline") }
  public func isTakingBack(_ classId: ClassId, assessmentId: AssessmentId, studentId: StudentId) async throws -> Bool { try await ask("isTakingBack", classId, assessmentId, studentId) }
  public func isTooOld() async throws -> Bool { try await ask("isTooOld") }
  public func keepReturned() async throws { try await tell("keepReturned") }
  public func lastChange(_ classId: ClassId) async throws -> ChangeId? { try await ask("lastChange", classId) }
  public func leaveBulletins() async throws { try await tell("leaveBulletins") }
  public func lookForQuizzes(_ classId: ClassId) async throws { try await tell("lookForQuizzes", classId) }
  public func makeAllMyData() async throws -> MadeFile? { try await ask("makeAllMyData") }
  public func markBlankCells(_ classId: ClassId, assessmentId: AssessmentId, studentIds: [StudentId], status: BlankStatus) async throws -> Double { try await ask("markBlankCells", classId, assessmentId, studentIds, status) }
  public func markRowCells(_ classId: ClassId, studentId: StudentId, assessmentIds: [AssessmentId], kinds: [RowKind], status: BlankStatus?) async throws -> Double { try await ask("markRowCells", classId, studentId, assessmentIds, kinds, status) }
  public func openClass(_ classId: ClassId) async throws -> Bool { try await ask("openClass", classId) }
  public func openClassId() async throws -> ClassId? { try await ask("openClassId") }
  public func openDemo() async throws -> ClassId? { try await ask("openDemo") }
  public func openFullVision() async throws -> ClassId? { try await ask("openFullVision") }
  public func openSignedIn() async throws -> ClassId? { try await ask("openSignedIn") }
  public func pickWindow(_ assessmentId: AssessmentId, window: WindowKey) async throws { try await tell("pickWindow", assessmentId, window) }
  public func pointsProblem(_ cell: Cell, points: Double) async throws -> String { try await ask("pointsProblem", cell, points) }
  public func pointsTyped(_ cell: Cell, text: String) async throws -> PointsShown? { try await ask("pointsTyped", cell, text) }
  public func readAccount() async throws -> Account? { try await ask("readAccount") }
  public func readAssessments(_ classId: ClassId) async throws -> [Assessment] { try await ask("readAssessments", classId) }
  public func readBelow(_ classId: ClassId, assessmentId: AssessmentId) async throws -> [Below] { try await ask("readBelow", classId, assessmentId) }
  public func readBenchmark(_ classId: ClassId, assessmentId: AssessmentId) async throws -> Benchmark { try await ask("readBenchmark", classId, assessmentId) }
  public func readCategories(_ classId: ClassId) async throws -> [Category] { try await ask("readCategories", classId) }
  public func readCellShown(_ classId: ClassId, studentId: StudentId, assessmentId: AssessmentId) async throws -> CellShown { try await ask("readCellShown", classId, studentId, assessmentId) }
  public func readCellWaiting(_ classId: ClassId, studentId: StudentId, assessmentId: AssessmentId) async throws -> CellWaiting { try await ask("readCellWaiting", classId, studentId, assessmentId) }
  public func readClass(_ classId: ClassId) async throws -> SchoolClass? { try await ask("readClass", classId) }
  public func readClassAgain(_ classId: ClassId) async throws { try await tell("readClassAgain", classId) }
  public func readClassAverage(_ classId: ClassId, assessmentId: AssessmentId) async throws -> Shown { try await ask("readClassAverage", classId, assessmentId) }
  public func readClassDetails(_ classId: ClassId) async throws -> ClassDetails? { try await ask("readClassDetails", classId) }
  public func readClassFigure(_ classId: ClassId, assessmentId: AssessmentId) async throws -> ClassFigure { try await ask("readClassFigure", classId, assessmentId) }
  public func readClassOverall(_ classId: ClassId) async throws -> Shown { try await ask("readClassOverall", classId) }
  public func readClassState(_ classId: ClassId) async throws -> ClassState { try await ask("readClassState", classId) }
  public func readClassesIn(_ first: ClassId) async throws { try await tell("readClassesIn", first) }
  public func readColumns(_ classId: ClassId, assessmentIds: [AssessmentId], rubrics: RubricColumns, only: [CompetencyId]) async throws -> [[Column]] { try await ask("readColumns", classId, assessmentIds, rubrics, only) }
  public func readCompetencies(_ classId: ClassId) async throws -> ClassCompetencies { try await ask("readCompetencies", classId) }
  public func readCompletion(_ classId: ClassId, assessmentId: AssessmentId) async throws -> Completion { try await ask("readCompletion", classId, assessmentId) }
  public func readCourseShare(_ classId: ClassId, assessmentId: AssessmentId) async throws -> Double? { try await ask("readCourseShare", classId, assessmentId) }
  public func readDeletionDay() async throws -> String? { try await ask("readDeletionDay") }
  public func readEveryClass() async throws -> [ClassDetails] { try await ask("readEveryClass") }
  public func readFeedback(_ classId: ClassId, assessmentId: AssessmentId) async throws -> Feedback { try await ask("readFeedback", classId, assessmentId) }
  public func readGrade(_ classId: ClassId, studentId: StudentId) async throws -> Shown { try await ask("readGrade", classId, studentId) }
  public func readLevelCounts(_ classId: ClassId, assessmentId: AssessmentId) async throws -> [LevelCount] { try await ask("readLevelCounts", classId, assessmentId) }
  public func readMaking() async throws -> String { try await ask("readMaking") }
  public func readMap(_ classId: ClassId) async throws -> [MapSection] { try await ask("readMap", classId) }
  public func readMark(_ cell: Cell) async throws -> Mark { try await ask("readMark", cell) }
  public func readModules(_ classId: ClassId) async throws -> [Module] { try await ask("readModules", classId) }
  public func readNamesWidth() async throws -> Double? { try await ask("readNamesWidth") }
  public func readNewestFirst() async throws -> Bool { try await ask("readNewestFirst") }
  public func readObservationsOn(_ classId: ClassId, assessmentId: AssessmentId) async throws -> [Observation] { try await ask("readObservationsOn", classId, assessmentId) }
  public func readOverall(_ classId: ClassId, studentId: StudentId) async throws -> Overall { try await ask("readOverall", classId, studentId) }
  public func readPicker(_ open: ClassId) async throws -> [ClassChoice] { try await ask("readPicker", open) }
  public func readPointsShown(_ classId: ClassId, studentId: StudentId, assessmentId: AssessmentId) async throws -> PointsShown? { try await ask("readPointsShown", classId, studentId, assessmentId) }
  public func readPronouns() async throws -> [String] { try await ask("readPronouns") }
  public func readResultRows(_ classId: ClassId, assessmentId: AssessmentId, by: ResultsBy) async throws -> [ResultRow] { try await ask("readResultRows", classId, assessmentId, by) }
  public func readReturned(_ classId: ClassId, assessmentId: AssessmentId, studentIds: [StudentId]) async throws -> Returned { try await ask("readReturned", classId, assessmentId, studentIds) }
  public func readRoster(_ classId: ClassId) async throws -> [Student] { try await ask("readRoster", classId) }
  public func readRosterBadges(_ classId: ClassId, studentId: StudentId) async throws -> [RosterBadge] { try await ask("readRosterBadges", classId, studentId) }
  public func readRosterOpen() async throws -> Bool { try await ask("readRosterOpen") }
  public func readRosterOrder(_ classId: ClassId) async throws -> RosterOrder { try await ask("readRosterOrder", classId) }
  public func readRosterRows(_ classId: ClassId) async throws -> [RosterRow] { try await ask("readRosterRows", classId) }
  public func readRosterShow(_ classId: ClassId) async throws -> RosterShow { try await ask("readRosterShow", classId) }
  public func readRosterShows(_ classId: ClassId) async throws -> [RosterShow] { try await ask("readRosterShows", classId) }
  public func readRowAverage(_ classId: ClassId, assessmentId: AssessmentId, rowId: RowId) async throws -> Shown { try await ask("readRowAverage", classId, assessmentId, rowId) }
  public func readRowCells(_ classId: ClassId, studentId: StudentId, assessmentIds: [AssessmentId], kinds: [RowKind]) async throws -> [AssessmentId] { try await ask("readRowCells", classId, studentId, assessmentIds, kinds) }
  public func readRowShown(_ classId: ClassId, studentId: StudentId, assessmentId: AssessmentId, rowId: RowId) async throws -> RowShown { try await ask("readRowShown", classId, studentId, assessmentId, rowId) }
  public func readRubricColumns(_ classId: ClassId) async throws -> RubricColumns { try await ask("readRubricColumns", classId) }
  public func readSaving() async throws -> Saving { try await ask("readSaving") }
  public func readScoreSpread(_ classId: ClassId, assessmentId: AssessmentId) async throws -> ScoreSpread? { try await ask("readScoreSpread", classId, assessmentId) }
  public func readSpan(_ classId: ClassId, assessmentId: AssessmentId) async throws -> Span? { try await ask("readSpan", classId, assessmentId) }
  public func readStanding(_ classId: ClassId, assessmentId: AssessmentId) async throws -> Standing { try await ask("readStanding", classId, assessmentId) }
  public func readStarters() async throws -> [Starter] { try await ask("readStarters") }
  public func readStudentCard(_ classId: ClassId, studentId: StudentId) async throws -> StudentCard { try await ask("readStudentCard", classId, studentId) }
  public func readStudents(_ classId: ClassId, order: StudentOrder) async throws -> [Student] { try await ask("readStudents", classId, order) }
  public func readTags(_ classId: ClassId) async throws -> [TagGroup] { try await ask("readTags", classId) }
  public func readTeacherName() async throws -> String? { try await ask("readTeacherName") }
  public func readTermShown(_ classId: ClassId) async throws -> Double? { try await ask("readTermShown", classId) }
  public func readTerms(_ classId: ClassId) async throws -> [Term] { try await ask("readTerms", classId) }
  public func readTitlesHeight() async throws -> Double? { try await ask("readTitlesHeight") }
  public func readToReturn(_ classId: ClassId, assessmentId: AssessmentId, studentIds: [StudentId]) async throws -> ToReturn? { try await ask("readToReturn", classId, assessmentId, studentIds) }
  public func readTrend(_ classId: ClassId, assessmentId: AssessmentId) async throws -> [TrendPoint] { try await ask("readTrend", classId, assessmentId) }
  public func readWaiting(_ classId: ClassId, studentIds: [StudentId], assessmentIds: [AssessmentId]) async throws -> Waiting { try await ask("readWaiting", classId, studentIds, assessmentIds) }
  public func redoLast(_ classId: ClassId) async throws -> Undone? { try await ask("redoLast", classId) }
  public func redoSince(_ classId: ClassId, since: Double) async throws -> Undone? { try await ask("redoSince", classId, since) }
  public func refreshBulletins(_ classId: ClassId) async throws { try await tell("refreshBulletins", classId) }
  public func resetDemo() async throws { try await tell("resetDemo") }
  public func restoreAccount() async throws { try await tell("restoreAccount") }
  public func returnGrades(_ classId: ClassId, assessmentId: AssessmentId, studentIds: [StudentId]) async throws -> Bool { try await ask("returnGrades", classId, assessmentId, studentIds) }
  public func saveClassDetail(_ classId: ClassId, detail: TypedDetail, typed: String) async throws -> DetailRefusal? { try await ask("saveClassDetail", classId, detail, typed) }
  public func saveStudentDetail(_ classId: ClassId, studentId: StudentId, detail: StudentDetail, typed: String) async throws -> StudentRefusal? { try await ask("saveStudentDetail", classId, studentId, detail, typed) }
  public func setComment(_ cell: Cell, comment: String) async throws -> Saved { try await ask("setComment", cell, comment) }
  public func setComplete(_ cell: Cell, complete: Bool?) async throws -> Saved { try await ask("setComplete", cell, complete) }
  public func setDesignation(_ classId: ClassId, studentId: StudentId, code: String, has: Bool) async throws -> StudentRefusal? { try await ask("setDesignation", classId, studentId, code, has) }
  public func setFlagged(_ classId: ClassId, studentId: StudentId, flagged: Bool) async throws { try await tell("setFlagged", classId, studentId, flagged) }
  public func setLevel(_ cell: Cell, rowId: RowId, level: Level?) async throws -> Saved { try await ask("setLevel", cell, rowId, level) }
  public func setLevelWords(_ words: LevelWords) async throws { try await tell("setLevelWords", words) }
  public func setNamesWidth(_ width: Double?) async throws { try await tell("setNamesWidth", width) }
  public func setNewestFirst(_ newestFirst: Bool) async throws { try await tell("setNewestFirst", newestFirst) }
  public func setPoints(_ cell: Cell, points: Double?) async throws -> Saved { try await ask("setPoints", cell, points) }
  public func setRosterOpen(_ open: Bool) async throws { try await tell("setRosterOpen", open) }
  public func setRosterOrder(_ classId: ClassId, order: RosterOrder) async throws { try await tell("setRosterOrder", classId, order) }
  public func setRosterShow(_ classId: ClassId, show: RosterShow) async throws { try await tell("setRosterShow", classId, show) }
  public func setRubricColumns(_ classId: ClassId, columns: RubricColumns) async throws { try await tell("setRubricColumns", classId, columns) }
  public func setStatus(_ cell: Cell, status: Status?) async throws -> Saved { try await ask("setStatus", cell, status) }
  public func setTitlesHeight(_ height: Double?) async throws { try await tell("setTitlesHeight", height) }
  public func showTerm(_ classId: ClassId, term: Double?) async throws { try await tell("showTerm", classId, term) }
  public func signOut(_ force: Bool) async throws -> String? { try await ask("signOut", force) }
  public func takeBackGrades(_ classId: ClassId, assessmentId: AssessmentId, studentIds: [StudentId]) async throws { try await tell("takeBackGrades", classId, assessmentId, studentIds) }
  public func takeBackNow() async throws { try await tell("takeBackNow") }
  public func takeBackSoon(_ classId: ClassId, assessmentId: AssessmentId, studentId: StudentId) async throws { try await tell("takeBackSoon", classId, assessmentId, studentId) }
  public func trySavingAgain() async throws { try await tell("trySavingAgain") }
  public func typeComplete(_ cell: Cell, complete: Bool?) async throws -> Saved { try await ask("typeComplete", cell, complete) }
  public func typeLevel(_ cell: Cell, level: Int?) async throws -> Saved { try await ask("typeLevel", cell, level) }
  public func typePlusMinus(_ cell: Cell, rowId: RowId, sign: Int) async throws -> Saved? { try await ask("typePlusMinus", cell, rowId, sign) }
  public func typePoints(_ cell: Cell, points: Double?) async throws -> Saved { try await ask("typePoints", cell, points) }
  public func typeRowLevel(_ cell: Cell, rowId: RowId, level: Int?) async throws -> Saved { try await ask("typeRowLevel", cell, rowId, level) }
  public func undoChange(_ id: ChangeId) async throws -> Undone? { try await ask("undoChange", id) }
  public func undoLast(_ classId: ClassId) async throws -> Undone? { try await ask("undoLast", classId) }
  public func undoSince(_ classId: ClassId, since: Double) async throws -> Undone? { try await ask("undoSince", classId, since) }
  public func unmarkBlankCells(_ classId: ClassId, assessmentId: AssessmentId) async throws { try await tell("unmarkBlankCells", classId, assessmentId) }
  public func unmarkRowCells(_ classId: ClassId, studentId: StudentId) async throws { try await tell("unmarkRowCells", classId, studentId) }
}
