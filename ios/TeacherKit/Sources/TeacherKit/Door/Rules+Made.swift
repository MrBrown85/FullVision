// Made from features/*/model by scripts/door-swift.mjs. Never edit it: change the rule, then run the script.
// swift-format-ignore-file

/// What the door gives, by the name a rule knows it by.
extension Rules {
  public typealias Added = Door.Added
  public typealias Assessment = Door.Assessment
  public typealias AssessmentId = Door.AssessmentId
  public typealias BlankStatus = Door.BlankStatus
  public typealias Bulletin = Door.Bulletin
  public typealias BulletinFile = Door.BulletinFile
  public typealias BulletinId = Door.BulletinId
  public typealias BulletinLink = Door.BulletinLink
  public typealias BulletinSeen = Door.BulletinSeen
  public typealias BulletinWork = Door.BulletinWork
  public typealias BulletinsState = Door.BulletinsState
  public typealias Category = Door.Category
  public typealias CategoryId = Door.CategoryId
  public typealias Cell = Door.Cell
  public typealias CellShown = Door.CellShown
  public typealias CellWaiting = Door.CellWaiting
  public typealias ChangeId = Door.ChangeId
  public typealias CheckId = Door.CheckId
  public typealias ClassCompetencies = Door.ClassCompetencies
  public typealias ClassDetails = Door.ClassDetails
  public typealias ClassFigure = Door.ClassFigure
  public typealias ClassId = Door.ClassId
  public typealias ClassState = Door.ClassState
  public typealias Column = Door.Column
  public typealias CompetencyId = Door.CompetencyId
  public typealias Designation = Door.Designation
  public typealias GradeUnit = Door.GradeUnit
  public typealias KeptPrinting = Door.KeptPrinting
  public typealias LevelCount = Door.LevelCount
  public typealias MapSection = Door.MapSection
  public typealias Module = Door.Module
  public typealias ModuleId = Door.ModuleId
  public typealias NewStarter = Door.NewStarter
  public typealias ObservationContext = Door.ObservationContext
  public typealias ObservationType = Door.ObservationType
  public typealias Overall = Door.Overall
  public typealias PointsShown = Door.PointsShown
  public typealias ReadingField = Door.ReadingField
  public typealias ReadingMove = Door.ReadingMove
  public typealias ReadingWindowName = Door.ReadingWindowName
  public typealias ResultsBy = Door.ResultsBy
  public typealias RowId = Door.RowId
  public typealias RowShown = Door.RowShown
  public typealias RubricColumns = Door.RubricColumns
  public typealias ScoreBox = Door.ScoreBox
  public typealias ScoresAs = Door.ScoresAs
  public typealias Shown = Door.Shown
  public typealias SpreadDot = Door.SpreadDot
  public typealias SpreadMark = Door.SpreadMark
  public typealias Standing = Door.Standing
  public typealias Starter = Door.Starter
  public typealias StarterId = Door.StarterId
  public typealias Status = Door.Status
  public typealias Student = Door.Student
  public typealias StudentCard = Door.StudentCard
  public typealias StudentDetail = Door.StudentDetail
  public typealias StudentId = Door.StudentId
  public typealias StudentRefusal = Door.StudentRefusal
  public typealias StudentRow = Door.StudentRow
  public typealias StudentSort = Door.StudentSort
  public typealias TagGroup = Door.TagGroup
  public typealias TagId = Door.TagId
  public typealias TrendPoint = Door.TrendPoint
  public typealias Undone = Door.Undone
  public typealias WindowKey = Door.WindowKey
  public typealias WorkCopy = Door.WorkCopy
}

extension Rules {
  public struct Attached: Codable, Hashable, Sendable {
    public var page: String
    public var version: String
    public var browser: String
    public init(page: String, version: String, browser: String) {
      self.page = page
      self.version = version
      self.browser = browser
    }
  }

  public struct AverageCardShown: Decodable, Hashable, Sendable {
    public let average: ClassFigure
    public let scored: String
    public let levels: [LevelCount]
    public let figures: [CardFigure]
    public let standing: Standing
  }

  public struct BarPart: Decodable, Hashable, Sendable {
    public let level: Double
    public let height: Double
  }

  public struct BarShown: Decodable, Hashable, Sendable {
    public let key: String
    public let points: String
    public let count: Double
    public let words: String
    public let stack: [BarPart]
  }

  public struct Beside: Decodable, Hashable, Sendable {
    public let status: BlankStatus?
    public let score: String
    public let level: Double
    public let levelName: String
    public let move: ReadingMove?
  }

  public struct BlockChoice: Decodable, Hashable, Sendable, Identifiable {
    public let id: String
    public let name: String
  }

  public struct Box: Decodable, Hashable, Sendable {
    public let text: String
    public let scoring: BoxScoring
    public let selects: Bool
    public let hasPercent: Bool
    public let label: String
  }

  public struct BoxLeft: Decodable, Hashable, Sendable {
    public let saves: Bool
    public let place: Place?
    public let opensNext: Bool
  }

  public enum BoxScoring: String, Codable, CaseIterable, Sendable {
    case points
    case levels
  }

  public struct BulletinFeed: Decodable, Hashable, Sendable {
    public let sections: [BulletinSection]
    public let empty: NoBulletins?
  }

  public struct BulletinFileShown: Decodable, Hashable, Sendable {
    public let name: String
    public let pages: String
  }

  public struct BulletinSection: Decodable, Hashable, Sendable {
    public let name: String
    public let isPinned: Bool
    public let cards: [BulletinShown]
  }

  public struct BulletinShown: Decodable, Hashable, Sendable {
    public let bulletin: Bulletin
    public let label: String
    public let time: String
    public let files: [BulletinFileShown]
    public let problem: String
  }

  public struct BulletinsPage: Decodable, Hashable, Sendable {
    public let state: BulletinsState
    public let isPageOn: Bool
    public let mayViewAsStudent: Bool
    public let readers: ReadersSaid
    public let feed: BulletinFeed
  }

  public struct CardCheck: Decodable, Hashable, Sendable, Identifiable {
    public let id: CheckId
    public let words: String
    public let isTicked: Bool
  }

  public struct CardChecklist: Decodable, Hashable, Sendable {
    public let text: String
    public let spoken: String
  }

  public struct CardFigure: Decodable, Hashable, Sendable {
    public let name: String
    public let value: String
  }

  public struct CardLevel: Decodable, Hashable, Sendable {
    public let key: Double
    public let name: String
    public let short: String
    public let number: String
    public let level: Double
    public let isChosen: Bool
    public let tip: String
    public let spoken: String
    public let words: String
    public let checks: [CardCheck]
  }

  public struct CardSign: Decodable, Hashable, Sendable {
    public let label: String
    public let isOn: Bool
    public let isOff: Bool
  }

  public struct CardSigns: Decodable, Hashable, Sendable {
    public let label: String
    public let minus: CardSign
    public let plus: CardSign
  }

  public enum CellAction: String, Codable, CaseIterable, Sendable {
    case edit
    case clear
    case observe
    case takeBack
    case missing
    case excused
    case late
  }

  public struct CellChose: Decodable, Hashable, Sendable {
    public let opensBox: Bool
    public let observes: Bool
    public let words: String
    public let told: Told?
  }

  public struct CellMenuLine: Decodable, Hashable, Sendable, Identifiable {
    public let id: CellAction
    public let name: String
    public let off: String
  }

  public struct CellOfRow: Decodable, Hashable, Sendable {
    public let key: String
    public let level: Double
    public let count: Double
    public let words: String
    public let strength: Double
  }

  public enum Changing: String, Codable, CaseIterable, Sendable {
    case name
    case email
    case password
  }

  public enum Chart: String, Codable, CaseIterable, Sendable {
    case bars
    case donut
    case dots
  }

  public struct ChartChoice: Decodable, Hashable, Sendable, Identifiable {
    public let id: Chart
    public let name: String
    public let shown: String
  }

  public struct Chip: Decodable, Hashable, Sendable {
    public let key: String
    public let text: String
    public let without: Filters
  }

  public struct Choices: Codable, Hashable, Sendable {
    public var view: View
    public var order: RowOrder
    public var search: String
    public var filters: Filters
    public var show: Show
    public init(view: View, order: RowOrder, search: String, filters: Filters, show: Show) {
      self.view = view
      self.order = order
      self.search = search
      self.filters = filters
      self.show = show
    }
  }

  public struct ClassLine: Decodable, Hashable, Sendable {
    public let classId: ClassId
    public let name: String
    public let isThis: Bool
    public let text: String
    public let fill: Double
  }

  public struct ClassTab: Decodable, Hashable, Sendable, Identifiable {
    public let id: String
    public let name: String
  }

  public struct CompletionPart: Decodable, Hashable, Sendable {
    public enum Kind: String, Codable, CaseIterable, Sendable {
      case complete
      case incomplete
      case unmarked
      case missing
      case excused
    }
    public let kind: Kind
    public let name: String
    public let count: Double
  }

  public struct ContextNamed: Decodable, Hashable, Sendable, Identifiable {
    public let id: ObservationContext
    public let name: String
  }

  public struct Copies: Decodable, Hashable, Sendable {
    public let text: String
    public let done: String
    public let failed: String
  }

  public struct DesignationCell: Decodable, Hashable, Sendable {
    public let others: [Designation]
    public let needsIep: Bool
    public let isModified: Bool
  }

  public struct DotShown: Decodable, Hashable, Sendable {
    public let at: Double
    public let words: String
    public let studentId: StudentId
    public let level: Double
    public let bottom: Double
  }

  public struct Draft: Codable, Hashable, Sendable {
    public var about: Subject
    public var text: String
    public var note: Note
    public var studentIds: [StudentId]
    public init(about: Subject, text: String, note: Note, studentIds: [StudentId]) {
      self.about = about
      self.text = text
      self.note = note
      self.studentIds = studentIds
    }
  }

  public struct EmptyPage: Decodable, Hashable, Sendable {
    public let text: String
    public let wayOut: WayOut?
  }

  public struct ExportFile: Decodable, Hashable, Sendable {
    public let name: String
    public let text: String
  }

  public enum FieldName: String, Codable, CaseIterable, Sendable {
    case name
    case email
    case current
    case next
    case again
  }

  public struct Figure: Decodable, Hashable, Sendable {
    public let name: String
    public let text: String
    public let more: String
    public let level: Double
  }

  public struct FilterLists: Codable, Hashable, Sendable {
    public var categories: [Category]
    public var modules: [Module]
    public var competencies: ClassCompetencies
    public init(categories: [Category], modules: [Module], competencies: ClassCompetencies) {
      self.categories = categories
      self.modules = modules
      self.competencies = competencies
    }
  }

  public struct Filters: Codable, Hashable, Sendable {
    public var categories: [CategoryId]
    public var competencies: [CompetencyId]
    public var modules: [ModuleId]
    public var students: [StudentId]
    public init(categories: [CategoryId], competencies: [CompetencyId], modules: [ModuleId], students: [StudentId]) {
      self.categories = categories
      self.competencies = competencies
      self.modules = modules
      self.students = students
    }
  }

  public struct GraderBar: Decodable, Hashable, Sendable {
    public let name: String
    public let title: String
    public let countsAs: String
    public let needsCategory: Bool
    public let previous: GraderStep
    public let next: GraderStep
  }

  public struct GraderBenchmark: Decodable, Hashable, Sendable {
    public let window: WindowKey
    public let windows: [ReadingWindowName]
    public let measures: [Measure]
    public let foot: [MeasureFigure]
  }

  public struct GraderCard: Decodable, Hashable, Sendable {
    public let rowId: RowId
    public let name: String
    public let codes: [String]
    public let words: String
    public let barLabel: String
    public let levels: [CardLevel]
    public let signs: CardSigns?
    public let isNotScored: Bool
    public let checklist: CardChecklist?
  }

  public struct GraderComment: Decodable, Hashable, Sendable {
    public let placeholder: String
    public let text: String
    public let savesAfter: Double
  }

  public enum GraderFocus: String, Codable, CaseIterable, Sendable {
    case card
    case score
    case comment
    case number
    case check
    case question
    case page
  }

  public struct GraderGrade: Decodable, Hashable, Sendable {
    public enum Tone: String, Codable, CaseIterable, Sendable {
      case level
      case ink
      case muted
    }
    public let words: String
    public let tone: Tone
    public let level: Double
  }

  public struct GraderKey: Decodable, Hashable, Sendable {
    public enum Does: String, Codable, CaseIterable, Sendable {
      case nothing
      case taken
      case previous
      case next
      case cardAbove
      case cardBelow
      case level
      case plusMinus
      case saveNext
      case putBack
      case leave
      case close
      case undo
      case redo
    }
    public let does: Does
    public let level: Double
    public let sign: Int
  }

  public struct GraderPlace: Codable, Hashable, Sendable {
    public var classId: ClassId
    public var assessmentId: AssessmentId
    public var studentId: StudentId
    public var order: [StudentId]
    public var byGroup: Bool
    public var opened: GradeUnit?
    public init(classId: ClassId, assessmentId: AssessmentId, studentId: StudentId, order: [StudentId], byGroup: Bool, opened: GradeUnit?) {
      self.classId = classId
      self.assessmentId = assessmentId
      self.studentId = studentId
      self.order = order
      self.byGroup = byGroup
      self.opened = opened
    }
  }

  public struct GraderScore: Decodable, Hashable, Sendable {
    public let text: String
    public let outOf: String
    public let percent: String
    public let factored: String
    public let spoken: String
  }

  public struct GraderShown: Decodable, Hashable, Sendable {
    public enum Kind: String, Codable, CaseIterable, Sendable {
      case standard
      case advanced
      case singlePoint
      case competencies
      case points
      case complete
      case dibels
    }
    public enum LevelWords: String, Codable, CaseIterable, Sendable {
      case always
      case whenWide
      case never
    }
    public let cell: Cell
    public let endsOn: StudentId
    public let kind: Kind
    public let bar: GraderBar
    public let heading: String
    public let notHere: String
    public let note: String
    public let statuses: [StatusButton]
    public let isLocked: Bool
    public let cards: [GraderCard]
    public let checklistsOpen: Bool
    public let checklistWidth: Double
    public let levelWords: LevelWords
    public let levelWordsWidth: Double
    public let offersLevelWords: Bool
    public let score: GraderScore?
    public let startsOnScore: Bool
    public let complete: MarkOn?
    public let benchmark: GraderBenchmark?
    public let comment: GraderComment?
    public let grade: GraderGrade?
  }

  public struct GraderStep: Decodable, Hashable, Sendable {
    public let label: String
    public let studentId: StudentId?
  }

  public struct GraderTold: Decodable, Hashable, Sendable {
    public let words: String
    public let lasts: Double
    public let change: ChangeId?
  }

  public struct KeyEntry: Decodable, Hashable, Sendable {
    public enum Mark: String, Codable, CaseIterable, Sendable {
      case level1
      case level2
      case level3
      case level4
      case missing
      case excused
      case late
      case separate
      case none
      case draft
      case toGrade
      case photos
      case revising
      case asked
    }
    public let mark: Mark
    public let name: String
  }

  public struct LinePlace: Decodable, Hashable, Sendable {
    public let x: Double
    public let y: Double
  }

  public struct LineSize: Decodable, Hashable, Sendable {
    public let width: Double
    public let height: Double
  }

  public struct ListLine: Decodable, Hashable, Sendable, Identifiable {
    public let id: String
    public let name: String
    public let count: Double
  }

  public enum MarkOn: String, Codable, CaseIterable, Sendable {
    case complete
    case incomplete
    case neither
  }

  public struct Measure: Decodable, Hashable, Sendable {
    public let name: String
    public let hint: String
    public let boxes: [MeasureBox]
    public let figures: [MeasureFigure]
  }

  public struct MeasureBox: Decodable, Hashable, Sendable {
    public let field: ReadingField
    public let label: String
    public let spoken: String
    public let text: String
  }

  public struct MeasureFigure: Decodable, Hashable, Sendable {
    public let label: String
    public let text: String
    public let level: Double
  }

  public struct Measured: Codable, Hashable, Sendable {
    public var longestName: Double
    public var longestTitle: Double
    public var gridWidth: Double
    public var isShort: Bool
    public var isTall: Bool
    public var namesKept: Double?
    public var titlesKept: Double?
    public init(longestName: Double, longestTitle: Double, gridWidth: Double, isShort: Bool, isTall: Bool, namesKept: Double?, titlesKept: Double?) {
      self.longestName = longestName
      self.longestTitle = longestTitle
      self.gridWidth = gridWidth
      self.isShort = isShort
      self.isTall = isTall
      self.namesKept = namesKept
      self.titlesKept = titlesKept
    }
  }

  public struct MovesShown: Decodable, Hashable, Sendable {
    public let up: Double
    public let same: Double
    public let down: Double
  }

  public enum NameAction: String, Codable, CaseIterable, Sendable {
    case page
    case only
    case observe
    case copy
    case undo
    case missing
    case excuse
    case clear
  }

  public struct NameCardShown: Decodable, Hashable, Sendable {
    public let said: StudentCard
    public let grade: String
    public let bars: String
    public let shares: [String]
    public let places: [LinePlace]
    public let lineSize: LineSize
    public let lineWords: String
    public let missingHead: String
    public let gainsHead: String
    public let gains: [String]
    public let more: String
  }

  public struct NameChose: Decodable, Hashable, Sendable {
    public let opensPage: Bool
    public let observes: Bool
    public let only: [StudentId]?
    public let copies: Copies?
    public let told: Told?
  }

  public struct NameMenuLine: Decodable, Hashable, Sendable, Identifiable {
    public let id: NameAction
    public let name: String
    public let count: Double?
    public let off: String
    public let list: [[ListLine]]
  }

  public struct NameRow: Codable, Hashable, Sendable {
    public var classId: ClassId
    public var studentId: StudentId
    public var shown: [AssessmentId]
    public var only: [StudentId]
    public init(classId: ClassId, studentId: StudentId, shown: [AssessmentId], only: [StudentId]) {
      self.classId = classId
      self.studentId = studentId
      self.shown = shown
      self.only = only
    }
  }

  public struct NamesFolded: Decodable, Hashable, Sendable {
    public let title: String
    public let count: String
    public let fill: Double?
    public let show: String
    public let hide: String
    public let students: [Student]
  }

  public struct NoBulletins: Decodable, Hashable, Sendable {
    public let title: String
    public let hint: String
  }

  public struct Note: Codable, Hashable, Sendable {
    public var type: ObservationType?
    public var context: ObservationContext?
    public var tagIds: [TagId]
    public var assessmentId: AssessmentId?
    public var mapLineId: RowId?
    public var sentence: String?
    public init(type: ObservationType?, context: ObservationContext?, tagIds: [TagId], assessmentId: AssessmentId?, mapLineId: RowId?, sentence: String?) {
      self.type = type
      self.context = context
      self.tagIds = tagIds
      self.assessmentId = assessmentId
      self.mapLineId = mapLineId
      self.sentence = sentence
    }
  }

  public struct NoteShown: Decodable, Hashable, Sendable {
    public let about: String
    public let everyone: [Student]
    public let types: [TypeNamed]
    public let contexts: [ContextNamed]
    public let tags: [TagGroup]
    public let starters: [Starter]
    public let work: [WorkNamed]
    public let map: [MapSection]
  }

  public struct ObservationSeen: Decodable, Hashable, Sendable, Identifiable {
    public let id: String
    public let student: Student
    public let isPrivate: Bool
    public let isCovered: Bool
    public let text: String
    public let mark: String
    public let type: String
  }

  public struct Offer: Decodable, Hashable, Sendable, Identifiable {
    public let id: String
    public let name: String
    public let type: ObservationType?
    public let sets: String
    public let colour: String
  }

  public struct Offers: Decodable, Hashable, Sendable {
    public let heading: String
    public let note: String
    public let lines: [Offer]
    public let isReady: Bool
  }

  public enum Opens: String, Codable, CaseIterable, Sendable {
    case grade
    case results
    case edit
    case print
  }

  public struct Paper: Decodable, Hashable, Sendable {
    public let width: Double
    public let height: Double
    public let margin: Double
  }

  public struct Place: Codable, Hashable, Sendable {
    public var row: Double
    public var column: Double
    public init(row: Double, column: Double) {
      self.row = row
      self.column = column
    }
  }

  public struct Places: Decodable, Hashable, Sendable {
    public let all: [String]
    public let shown: [String]
  }

  public struct Pressed: Decodable, Hashable, Sendable {
    public let isTaken: Bool
    public let box: Box?
    public let opensGrader: Bool
    public let words: String
    public let isRefusal: Bool
    public let goesDown: Bool
    public let told: Told?
  }

  public struct PrintBox: Decodable, Hashable, Sendable {
    public let className: String
    public let options: PrintOptions
    public let takes: PrintTakes
    public let picks: [PrintPick]
    public let hasUndated: Bool
    public let paper: Paper
    public let pages: [PrintedPage]
    public let summary: String
    public let print: String
    public let fileName: String
  }

  public struct PrintChoices: Codable, Hashable, Sendable {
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
    public enum Sheet: String, Codable, CaseIterable, Sendable {
      case grades
      case blank
      case attendance
    }
    public enum Work: String, Codable, CaseIterable, Sendable {
      case all
      case shown
      case pick
    }
    public var paper: Paper
    public var size: Size
    public var students: Students
    public var sortBy: SortBy
    public var finalGrade: Bool
    public var average: Bool
    public var late: Bool
    public var sheet: Sheet
    public var term: String
    public var from: String
    public var to: String
    public var undated: Bool
    public var work: Work
    public var picked: [AssessmentId]
    public var scoresAs: ScoresAs
    public init(paper: Paper, size: Size, students: Students, sortBy: SortBy, finalGrade: Bool, average: Bool, late: Bool, sheet: Sheet, term: String, from: String, to: String, undated: Bool, work: Work, picked: [AssessmentId], scoresAs: ScoresAs) {
      self.paper = paper
      self.size = size
      self.students = students
      self.sortBy = sortBy
      self.finalGrade = finalGrade
      self.average = average
      self.late = late
      self.sheet = sheet
      self.term = term
      self.from = from
      self.to = to
      self.undated = undated
      self.work = work
      self.picked = picked
      self.scoresAs = scoresAs
    }
  }

  public struct PrintOption: Decodable, Hashable, Sendable, Identifiable {
    public let id: String
    public let name: String
  }

  public struct PrintOptions: Decodable, Hashable, Sendable {
    public let sheet: [PrintOption]
    public let term: [PrintOption]
    public let work: [PrintOption]
    public let scoresAs: [PrintOption]
    public let students: [PrintOption]
    public let sortBy: [PrintOption]
    public let paper: [PrintOption]
    public let size: [PrintOption]
  }

  public struct PrintPick: Decodable, Hashable, Sendable, Identifiable {
    public let id: AssessmentId
    public let name: String
    public let day: String
  }

  public struct PrintTakes: Decodable, Hashable, Sendable {
    public let work: Bool
    public let scores: Bool
    public let finalGrade: Bool
  }

  public struct PrintedPage: Decodable, Hashable, Sendable {
    public let at: String
    public let html: String
  }

  public struct Question: Decodable, Hashable, Sendable {
    public let title: String
    public let message: String
    public let yes: String
    public let isDanger: Bool
  }

  public struct ReadersSaid: Decodable, Hashable, Sendable {
    public let withoutCard: String
    public let paused: String
  }

  public struct ReadingPart: Decodable, Hashable, Sendable {
    public let key: String
    public let level: Double
    public let count: Double
    public let words: String
  }

  public struct ReadingShown: Decodable, Hashable, Sendable {
    public let windows: [WindowShown]
    public let moves: MovesShown?
  }

  public struct Refused: Codable, Hashable, Sendable {
    public var what: StudentChange
    public var reason: StudentRefusal
    public var over: String
    public init(what: StudentChange, reason: StudentRefusal, over: String) {
      self.what = what
      self.reason = reason
      self.over = over
    }
  }

  public struct ReportTyped: Decodable, Hashable, Sendable {
    public let typed: String
    public let canSend: Bool
    public let attached: String
    public let whole: String
  }

  public struct ResultsLook: Codable, Hashable, Sendable {
    public var by: ResultsBy
    public var chart: Chart
    public init(by: ResultsBy, chart: Chart) {
      self.by = by
      self.chart = chart
    }
  }

  public struct ResultsShown: Decodable, Hashable, Sendable {
    public let title: String
    public let about: String
    public let prints: String
    public let look: ResultsLook
    public let picked: String?
    public let figures: [Figure]
    public let levels: [LevelCount]
    public let lead: String
    public let standing: Standing?
    public let completion: [CompletionPart]
    public let completionWords: String
    public let average: Shown
    public let others: [ClassLine]
    public let trend: TrendShown?
    public let rows: RowsShown?
    public let spread: SpreadShown?
    public let reading: ReadingShown?
    public let lists: [StudentsListed]
    public let names: NamesFolded?
    public let seen: Seen?
  }

  public struct ResultsWay: Decodable, Hashable, Sendable, Identifiable {
    public let id: ResultsBy
    public let name: String
  }

  public struct RowOfCounts: Decodable, Hashable, Sendable, Identifiable {
    public let id: RowId
    public let name: String
    public let cells: [CellOfRow]
    public let average: Shown
  }

  public enum RowOrder: String, Codable, CaseIterable, Sendable {
    case lastUp
    case lastDown
    case firstUp
    case firstDown
    case overallLow
    case overallHigh
  }

  public struct RowsShown: Decodable, Hashable, Sendable {
    public let name: String
    public let ways: [ResultsWay]
    public let levels: [LevelCount]
    public let rows: [RowOfCounts]
  }

  public struct Said: Decodable, Hashable, Sendable {
    public let news: String
    public let problem: String
    public let at: FieldName?
  }

  public struct Seen: Decodable, Hashable, Sendable {
    public let count: Double
    public let newest: [ObservationSeen]
  }

  public struct Sent: Decodable, Hashable, Sendable {
    public let draft: Draft
    public let added: Added?
    public let toFlag: [Student]
  }

  public struct Sheet: Decodable, Hashable, Sendable {
    public let pieces: [SheetPiece]
    public let rows: [SheetRow]
    public let classOverall: Shown
    public let newestFirst: Bool
    public let rubrics: RubricColumns
    public let hasRubrics: Bool
    public let show: Show
    public let shows: [SheetShow]
    public let sorts: Sorts
    public let filtered: [AssessmentId]?
    public let key: [KeyEntry]
    public let empty: EmptyPage?
  }

  public struct SheetColumn: Decodable, Hashable, Sendable {
    public let key: String
    public let row: Column?
    public let left: Double
    public let width: Double
    public let startsGroup: Bool
    public let isAlt: Bool
    public let average: [String]
    public let averageLevel: Double
  }

  public struct SheetMark: Decodable, Hashable, Sendable {
    public let shown: CellShown
    public let waiting: CellWaiting
  }

  public struct SheetPiece: Decodable, Hashable, Sendable {
    public let assessment: Assessment
    public let line: String
    public let needs: String
    public let needsTip: String
    public let category: Category?
    public let badges: [String]
    public let returns: String
    public let returnsTip: String
    public let columns: [SheetColumn]
    public let width: Double
  }

  public struct SheetRow: Decodable, Hashable, Sendable {
    public let student: Student
    public let overall: Overall
    public let waits: [Show]
    public let marks: [SheetMark]
    public let scores: [SheetScore]
  }

  public struct SheetScore: Decodable, Hashable, Sendable {
    public let level: RowShown?
    public let points: PointsShown?
    public let tip: String
    public let spoken: String
  }

  public struct SheetShow: Decodable, Hashable, Sendable, Identifiable {
    public let id: Show
    public let name: String
    public let count: Double?
    public let tip: String
    public let next: Show
  }

  public enum Show: String, Codable, CaseIterable, Sendable {
    case all
    case toGrade
    case toReturn
    case questions
  }

  public struct ShowChoice: Decodable, Hashable, Sendable, Identifiable {
    public let id: Show
    public let name: String
    public let count: Double?
    public let tip: String
  }

  public struct Sizes: Decodable, Hashable, Sendable {
    public let names: Double
    public let titles: Double
    public let titleRoom: Double
    public let row: Double
    public let edge: Double
  }

  public struct SliceShown: Decodable, Hashable, Sendable {
    public let key: String
    public let level: Double
    public let name: String
    public let points: String
    public let count: Double
    public let share: String
  }

  public struct SortButton: Decodable, Hashable, Sendable {
    public let order: String
    public let tip: String
  }

  public struct Sorts: Decodable, Hashable, Sendable {
    public let student: SortButton
    public let nextName: RowOrder
    public let overallTip: String
    public let nextOverall: RowOrder
  }

  public struct SpreadShown: Decodable, Hashable, Sendable {
    public let name: String
    public let charts: [ChartChoice]
    public let median: SpreadMark
    public let bars: [BarShown]
    public let slices: [SliceShown]
    public let total: String
    public let dots: [DotShown]
    public let ticks: [SpreadMark]
  }

  public struct StatusButton: Decodable, Hashable, Sendable {
    public let status: Status
    public let label: String
    public let isOn: Bool
  }

  public struct Stepped: Decodable, Hashable, Sendable {
    public let place: Place?
    public let leaves: Bool
  }

  public struct StudentBox: Decodable, Hashable, Sendable, Identifiable {
    public let id: StudentDetail
    public let head: String
    public let says: String
  }

  public enum StudentChange: String, Codable, CaseIterable, Sendable {
    case lastName
    case firstName
    case preferred
    case pronouns
    case number
    case born
    case given
  }

  public struct StudentListed: Decodable, Hashable, Sendable {
    public let status: BlankStatus?
    public let score: String
    public let level: Double
    public let levelName: String
    public let move: ReadingMove?
    public let student: Student
  }

  public struct StudentTab: Decodable, Hashable, Sendable {
    public enum Shows: String, Codable, CaseIterable, Sendable {
      case notLoaded = "not loaded"
      case addStudents = "add students"
      case table
    }
    public let shows: Shows
    public let canChange: Bool
    public let rows: [StudentRow]
    public let places: Places
    public let note: String
    public let says: String
  }

  public struct StudentsListed: Decodable, Hashable, Sendable {
    public let key: String
    public let title: String
    public let students: [StudentListed]
    public let first: Double
    public let showAll: String
    public let hasMarking: Bool
    public let observe: String
  }

  public struct Subject: Codable, Hashable, Sendable {
    public var classId: ClassId
    public var studentIds: [StudentId]
    public var workId: AssessmentId?
    public var canChange: Bool
    public init(classId: ClassId, studentIds: [StudentId], workId: AssessmentId?, canChange: Bool) {
      self.classId = classId
      self.studentIds = studentIds
      self.workId = workId
      self.canChange = canChange
    }
  }

  public enum TitleAction: String, Codable, CaseIterable, Sendable {
    case `return`
    case grade
    case results
    case edit
    case print
    case missing
    case excused
    case undoBlanks
    case takeBack
  }

  public struct TitleChose: Decodable, Hashable, Sendable {
    public let told: Told?
    public let question: Question?
    public let opens: Opens?
  }

  public struct TitleMenu: Decodable, Hashable, Sendable {
    public let groups: [[TitleMenuLine]]
    public let average: String
    public let note: String
  }

  public struct TitleMenuLine: Decodable, Hashable, Sendable, Identifiable {
    public let id: TitleAction
    public let name: String
  }

  public struct Told: Codable, Hashable, Sendable {
    public var words: String
    public var undoes: Undoes?
    public init(words: String, undoes: Undoes?) {
      self.words = words
      self.undoes = undoes
    }
  }

  public struct TrendPlace: Decodable, Hashable, Sendable {
    public let x: Double
    public let y: Double
  }

  public struct TrendShown: Decodable, Hashable, Sendable {
    public let label: String
    public let words: String
    public let points: [TrendPoint]
    public let places: [TrendPlace]
  }

  public struct TypeNamed: Decodable, Hashable, Sendable, Identifiable {
    public let id: ObservationType
    public let name: String
  }

  public struct Typed: Codable, Hashable, Sendable {
    public var name: String
    public var email: String
    public var current: String
    public var next: String
    public var again: String
    public init(name: String, email: String, current: String, next: String, again: String) {
      self.name = name
      self.email = email
      self.current = current
      self.next = next
      self.again = again
    }
  }

  public struct Undoes: Codable, Hashable, Sendable {
    public var change: ChangeId?
    public var takingBack: Cell?
    public init(change: ChangeId?, takingBack: Cell?) {
      self.change = change
      self.takingBack = takingBack
    }
  }

  public enum View: String, Codable, CaseIterable, Sendable {
    case scores
    case competencies
  }

  public enum WayOut: String, Codable, CaseIterable, Sendable {
    case addStudents
    case clearFilters
    case clearSearch
    case showAllStudents
  }

  public struct WindowShown: Decodable, Hashable, Sendable {
    public let name: String
    public let parts: [ReadingPart]
  }

  public struct Work: Codable, Hashable, Sendable {
    public var classId: ClassId
    public var assessmentId: AssessmentId
    public var shown: [StudentId]
    public init(classId: ClassId, assessmentId: AssessmentId, shown: [StudentId]) {
      self.classId = classId
      self.assessmentId = assessmentId
      self.shown = shown
    }
  }

  public struct WorkNamed: Decodable, Hashable, Sendable, Identifiable {
    public let id: AssessmentId
    public let name: String
  }

  public struct Written: Decodable, Hashable, Sendable {
    public let draft: Draft
    public let caret: Double?
  }

  public enum BulletinsLabels {
    public static let bulletins = "Bulletins"
    public static let pageOff = "Students cannot see Bulletins until the Student Page is turned on."
    public static let classSettings = "Class Settings →"
    public static let write = "Write a Bulletin in Today’s FullVision"
    public static let viewAsStudent = "Find View as Student in Today’s FullVision"
    public static let change = "Open in Today’s FullVision"
    public static let delete = "Delete in Today’s FullVision"
    public static let openFile = "Opens in Today’s FullVision"
    public static let linkAsks = "Students are asked before it opens"
    public static let linkedTo = "Linked to"
  }

  public enum ClassResultsLabels {
    public static let close = "Close Class Results"
    public static let grade = "Grade This Assessment"
    public static let edit = "Edit Assessment Details"
    public static let classAverage = "Class Average"
    public static let results = "Results"
    public static let average = "Average"
    public static let scoreSpread = "Score Spread"
    public static let scored = "Scored"
    public static let belowProficient = "Below Proficient"
    public static let missing = "Missing"
    public static let clear = "Clear"
    public static let otherClasses = "Other Classes"
    public static let thisClass = "This Class"
    public static let feedback = "Feedback Written"
    public static let observations = "Observations"
    public static let seeAll = "See All"
    public static let complete = "Complete"
    public static let showNames = "Show Names"
    public static let hideNames = "Hide Names"
    public static let incomplete = "Incomplete"
    public static let unmarked = "Unmarked"
    public static let excused = "Excused"
    public static let markMissing = "Mark Missing"
    public static let markExcused = "Mark Excused"
    public static let byWindow = "By Window"
    public static let notTested = "Not Tested Yet"
    public static let movedUp = "Moved Up"
    public static let same = "Same"
    public static let movedDown = "Moved Down"
    public static let record = "Record an Observation"
  }

  public enum ClassSettingsLabels {
    public static let classSettings = "Class Settings"
    public static let classes = "Classes"
    public static let newClass = "+ New Class"
    public static let archived = "Archived"
    public static let restore = "Restore from Backup"
    public static let openGradebook = "Open Gradebook"
    public static let classActions = "Class Actions"
    public static let classActionsTip = "Class Actions, in Today’s FullVision"
    public static let loading = "Loading this class…"
    public static let offline = "This class needs a connection to open the first time after the update."
    public static let failed = "This Class Didn’t Load"
    public static let tryAgain = "Try Again"
    public static let tryingAgain = "Trying Again…"
    public static let notBuilt = "This tab isn’t in the new FullVision yet."
    public static let openInToday = "Open It in Today’s FullVision"
    public static let classDetails = "Class Details"
    public static let className = "Class Name"
    public static let gradeLevel = "Grade Level"
    public static let none = "None"
    public static let changeInToday = "Change in Today’s FullVision"
    public static let block = "Block"
    public static let otherBlock = "Other Block or Group"
    public static let otherBlockExample = "Other, e.g. Lunch club"
    public static let description = "Description"
    public static let descriptionExample = "Optional course description…"
    public static let lateWork = "Late Work Policy"
    public static let lateWorkExample = "e.g. Late assignments lose 10% per day, up to 3 days."
    public static let lateWorkHint = "Optional. Printed reports with a Score Distribution block show it."
    public static let needsName = "A class needs a name."
    public static let cantChange = "This class can’t be changed."
    public static let findStudent = "Find a Student"
    public static let clearSearch = "Clear Search"
    public static let scrollSideways = "Scroll sideways for more columns."
    public static let importRoster = "Import Roster"
    public static let addStudent = "Add Student"
    public static let addYourStudents = "Add Your Students"
    public static let aboutLists = "A class list from MyEducation BC goes in as it is, and so does any spreadsheet saved as CSV."
    public static let getList = "Get a Class List From MyEducation BC"
    public static let noStudents = "No students in this class yet."
    public static let designations = "Designations"
    public static let addDesignation = "Add a designation"
    public static let remove = "Remove"
    public static let iep = "IEP"
    public static let modified = "MOD"
    public static let ell = "ELL"
    public static let englishLearner = "English language learner"
    public static let needsFirstName = "First name is required."
    public static let notSaved = "The change was not saved. Try again."
  }

  public enum GradebookLabels {
    public static let scores = "Scores"
    public static let competencies = "Competencies"
    public static let viewMode = "View Mode"
    public static let search = "Search…"
    public static let searchStudents = "Search Students"
    public static let clearSearch = "Clear Search"
    public static let filter = "Filter"
    public static let category = "Category"
    public static let modules = "Modules"
    public static let removeFilter = "Remove Filter"
    public static let show = "Show"
    public static let newAssessment = "+ New Assessment"
    public static let more = "More"
    public static let export = "Export"
    public static let newestFirst = "Newest First"
    public static let newestFirstTip = "Put the latest assessments on the left"
    public static let student = "Student"
    public static let overall = "Overall"
    public static let classAverage = "Class Average"
    public static let averageShort = "Avg"
    public static let proficiency = "Proficiency"
    public static let completion = "Completion"
    public static let viewResults = "View Class Results"
    public static let rubricColumns = "Rubric Columns"
    public static let rubricsByCompetency = "Rubrics by Competency"
    public static let rubricsByCriterion = "Rubrics by Criterion"
    public static let addStudents = "Add Students"
    public static let clearFilters = "Clear Filters"
    public static let showAllStudents = "Show All Students"
    public static let namesWidth = "Names Column Width"
    public static let namesWidthTip = "Drag to widen the names. Double-click to fit them."
    public static let titlesHeight = "Titles Row Height"
    public static let key = "Key"
    public static let bonusUnit = "bonus"
  }

  public enum GraderLabels {
    public static let done = "Done"
    public static let previousStudent = "Previous Student"
    public static let nextStudent = "Next Student"
    public static let previous = "Previous"
    public static let next = "Next"
    public static let needsCategory = "Needs a Category"
    public static let needsCategoryTip = "This class has categories, so this work needs one. Edit the assignment to choose one."
    public static let untitled = "Assessment"
    public static let rubric = "Rubric"
    public static let competencies = "Competencies"
    public static let missing = "Missing"
    public static let excused = "Excused"
    public static let late = "Late"
    public static let status = "Status"
    public static let more = "More"
    public static let grade = "Grade"
    public static let level = "Level"
    public static let score = "Score"
    public static let scoreHint = "Type the points earned. Up to twice the total counts as extra credit."
    public static let notScored = "Not Scored"
    public static let notGraded = "Not Graded"
    public static let checklist = "Checklist"
    public static let lower = "−"
    public static let higher = "+"
    public static let workOn = "Work On"
    public static let standard = "Proficient Standard"
    public static let wentBeyond = "Went Beyond"
    public static let levelWords = "Level Words"
    public static let mark = "Mark"
    public static let markHint = "Click again to clear the mark."
    public static let complete = "Complete"
    public static let incomplete = "Incomplete"
    public static let overallComment = "Overall Comment"
    public static let scoreCleared = "Score cleared"
    public static let benchmarkWindow = "Benchmark window"
    public static let noGrade = "Doesn’t count toward grades"
    public static let fluency = "Oral Reading Fluency"
    public static let fluencyShort = "ORF"
    public static let maze = "Maze"
    public static let notSaved = "What you typed wasn’t saved. This grade changed on another device."
    public static let rowsApart = "Part of this is graded for each student. Grade it in today’s FullVision."
    public static let quizAnswers = "Its quiz answers aren’t here yet. Assess them in today’s FullVision."
  }

  public enum GradesPrintLabels {
    public static let printGrades = "Print Grades"
    public static let previousPage = "Previous Page"
    public static let nextPage = "Next Page"
    public static let nothingToPrint = "Nothing to Print"
    public static let whatToPrint = "What to Print"
    public static let sheet = "Sheet"
    public static let term = "Term"
    public static let from = "From"
    public static let to = "To"
    public static let undated = "Undated Assessments"
    public static let assessments = "Assessments"
    public static let pickAssessments = "Pick Assessments"
    public static let scores = "Scores"
    public static let students = "Students"
    public static let showAs = "Show As"
    public static let sortBy = "Sort By"
    public static let page = "Page"
    public static let paper = "Paper"
    public static let textSize = "Text Size"
    public static let include = "Include"
    public static let finalGrade = "Final Grade"
    public static let classAverageRow = "Class Average Row"
    public static let lateMarks = "Late Marks"
  }

  public enum ObservationsLabels {
    public static let addObservation = "Add Observation"
    public static let add = "Add"
    public static let note = "Observation note"
    public static let whatNoticed = "What did you notice?"
    public static let suggestions = "Suggestions"
    public static let type = "Type"
    public static let tags = "Tags"
    public static let addTag = "Add Tag"
    public static let newTag = "New custom tag"
    public static let remove = "Remove"
    public static let context = "Context"
    public static let assessment = "Assessment"
    public static let competency = "Competency"
    public static let none = "None"
    public static let student = "Student"
    public static let selectStudents = "Select students"
    public static let starter = "Starter"
    public static let editStarters = "Edit My Starters…"
    public static let saveAsStarter = "Save as Starter"
    public static let saveStarter = "Save Starter"
    public static let leaveOutNames = "Leave out student names so it works for anyone."
    public static let savesStarter = "Saves to My Sentence Starters for all your classes."
    public static let concernAdded = "Concern added."
    public static let flag = "Flag"
    public static let notNow = "Not Now"
    public static let close = "Close"
    public static let observations = "Observations"
    public static let searchAndEdit = "Search and Edit in Today’s FullVision"
    public static let linkedCompetency = "Linked competency"
    public static let privateTip = "Private: never printed or sent home"
    public static let showMore = "Show More"
    public static let checking = "Checking for updates…"
  }

  public enum ReportLabels {
    public static let title = "Report a Problem"
    public static let describe = "Describe the Problem"
    public static let noNames = "Do not include student names."
    public static let demo = "Reports are sent from a signed-in account."
    public static let send = "Send"
    public static let sending = "Sending"
    public static let copy = "Copy Text"
    public static let copied = "Copied"
    public static let done = "Done"
  }

  public enum SharedLabels {
    public static let undo = "Undo"
    public static let cancel = "Cancel"
    public static let missing = "Missing"
    public static let excused = "Excused"
    public static let late = "Late"
    public static let missingMark = "M"
    public static let excusedMark = "EXC"
    public static let lateMark = "L"
    public static let separateMark = "S"
    public static let hidden = "Hidden on screen."
    public static let show = "Show"
    public static let hide = "Hide"
    public static let offline = "Offline. Changes will be saved when you reconnect."
    public static let tryAgain = "Try Again"
    public static let updated = "FullVision Was Updated"
  }
}

/// Every rule a screen asks for, by its own name. What each does is said there.
extension Rules {
  public func averageCardAt(_ classId: ClassId, assessmentId: AssessmentId) async throws -> AverageCardShown? { try await ask("averageCardAt", classId, assessmentId) }
  public func blockChoices() async throws -> [BlockChoice] { try await ask("blockChoices") }
  public func blockChosen(_ block: String, typedBeside: String) async throws -> String { try await ask("blockChosen", block, typedBeside) }
  public func boxDone(_ cell: Cell, text: String, isTyped: Bool, scoring: BoxScoring) async throws -> String { try await ask("boxDone", cell, text, isTyped, scoring) }
  public func boxLeft(_ view: View, at: Place, key: String, hasShift: Bool, rows: Double, columns: Double) async throws -> BoxLeft { try await ask("boxLeft", view, at, key, hasShift, rows, columns) }
  public func boxTicked(_ cell: Cell, rowId: RowId, checkId: CheckId, isOn: Bool) async throws -> GraderTold? { try await ask("boxTicked", cell, rowId, checkId, isOn) }
  public func cellChose(_ cell: Cell, action: CellAction) async throws -> CellChose { try await ask("cellChose", cell, action) }
  public func cellMenuAt(_ cell: Cell) async throws -> [[CellMenuLine]] { try await ask("cellMenuAt", cell) }
  public func cellNow(_ place: GraderPlace) async throws -> Cell? { try await ask("cellNow", place) }
  public func changeTyped(_ what: Changing, typed: Typed, now: String) async throws -> Said { try await ask("changeTyped", what, typed, now) }
  public func chips(_ filters: Filters, has: FilterLists) async throws -> [Chip] { try await ask("chips", filters, has) }
  public func classBadge(_ of: ClassDetails) async throws -> String { try await ask("classBadge", of) }
  public func classLine(_ of: ClassDetails, state: ClassState) async throws -> String { try await ask("classLine", of, state) }
  public func classTabs() async throws -> [ClassTab] { try await ask("classTabs") }
  public func commentLeft(_ cell: Cell, text: String) async throws -> GraderTold? { try await ask("commentLeft", cell, text) }
  public func designationCell(_ of: StudentRow) async throws -> DesignationCell { try await ask("designationCell", of) }
  public func draftAdded(_ draft: Draft, offered: [Student]) async throws -> Sent { try await ask("draftAdded", draft, offered) }
  public func draftTyped(_ draft: Draft, caret: Double) async throws -> Written { try await ask("draftTyped", draft, caret) }
  public func exportFile(_ classId: ClassId) async throws -> ExportFile { try await ask("exportFile", classId) }
  public func firstChoices() async throws -> Choices { try await ask("firstChoices") }
  public func flaggedWords(_ students: [Student]) async throws -> String { try await ask("flaggedWords", students) }
  public func graderKeyDoes(_ key: String, focus: GraderFocus, isTyped: Bool, hasShift: Bool, hasModifier: Bool, isHeld: Bool) async throws -> GraderKey { try await ask("graderKeyDoes", key, focus, isTyped, hasShift, hasModifier, isHeld) }
  public func headingAfter(_ at: Double, key: String, count: Double) async throws -> Double? { try await ask("headingAfter", at, key, count) }
  public func isBegun(_ draft: Draft) async throws -> Bool { try await ask("isBegun", draft) }
  public func keepPrintChoices(_ classId: ClassId, choices: PrintChoices) async throws { try await tell("keepPrintChoices", classId, choices) }
  public func keyOf(_ about: Subject) async throws -> String { try await ask("keyOf", about) }
  public func keyPressed(_ view: View, cell: Cell, rowId: RowId?, key: String?) async throws -> Pressed { try await ask("keyPressed", view, cell, rowId, key) }
  public func levelPicked(_ cell: Cell, rowId: RowId, key: Double) async throws -> GraderTold? { try await ask("levelPicked", cell, rowId, key) }
  public func longestBlock() async throws -> Double { try await ask("longestBlock") }
  public func markPicked(_ cell: Cell, isComplete: Bool) async throws -> GraderTold? { try await ask("markPicked", cell, isComplete) }
  public func nameCardAt(_ classId: ClassId, studentId: StudentId) async throws -> NameCardShown { try await ask("nameCardAt", classId, studentId) }
  public func nameChose(_ row: NameRow, id: String) async throws -> NameChose { try await ask("nameChose", row, id) }
  public func nameMenuAt(_ row: NameRow) async throws -> [[NameMenuLine]] { try await ask("nameMenuAt", row) }
  public func notSaved() async throws -> GraderTold { try await ask("notSaved") }
  public func noteShown(_ draft: Draft) async throws -> NoteShown { try await ask("noteShown", draft) }
  public func numberLeft(_ cell: Cell, window: WindowKey, field: ReadingField, text: String) async throws -> GraderTold? { try await ask("numberLeft", cell, window, field, text) }
  public func offerTook(_ draft: Draft, caret: Double, id: String) async throws -> Written { try await ask("offerTook", draft, caret, id) }
  public func offersAt(_ draft: Draft, caret: Double) async throws -> Offers? { try await ask("offersAt", draft, caret) }
  public func openDraft(_ about: Subject, kept: Draft?) async throws -> Draft { try await ask("openDraft", about, kept) }
  public func openOn(_ place: GraderPlace, studentId: StudentId) async throws -> GraderPlace { try await ask("openOn", place, studentId) }
  public func openPrintBox(_ classId: ClassId) async throws -> PrintChoices { try await ask("openPrintBox", classId) }
  public func otherBlock(_ block: String) async throws -> String { try await ask("otherBlock", block) }
  public func plusMinusPicked(_ cell: Cell, rowId: RowId, sign: Int) async throws -> GraderTold? { try await ask("plusMinusPicked", cell, rowId, sign) }
  public func readBulletinsPage(_ classId: ClassId) async throws -> BulletinsPage { try await ask("readBulletinsPage", classId) }
  public func readClassHeader(_ classId: ClassId) async throws -> String { try await ask("readClassHeader", classId) }
  public func readGrader(_ place: GraderPlace) async throws -> GraderShown? { try await ask("readGrader", place) }
  public func readPrintBox(_ classId: ClassId, choices: PrintChoices, shown: [AssessmentId]?) async throws -> PrintBox { try await ask("readPrintBox", classId, choices, shown) }
  public func readSheet(_ classId: ClassId, choices: Choices) async throws -> Sheet { try await ask("readSheet", classId, choices) }
  public func readStudentTab(_ classId: ClassId, order: StudentSort, all: [String], shown: [String], find: String) async throws -> StudentTab { try await ask("readStudentTab", classId, order, all, shown, find) }
  public func refusalSays(_ reasons: [StudentRefusal]) async throws -> String { try await ask("refusalSays", reasons) }
  public func refusalsAfter(_ refusals: [Refused], row: StudentRow, what: StudentChange, reason: StudentRefusal?) async throws -> [Refused] { try await ask("refusalsAfter", refusals, row, what, reason) }
  public func refusalsLeft(_ refusals: [Refused], row: StudentRow) async throws -> [Refused] { try await ask("refusalsLeft", refusals, row) }
  public func refusedWords(_ added: Added) async throws -> String { try await ask("refusedWords", added) }
  public func report(_ typed: String, attached: Attached) async throws -> String { try await ask("report", typed, attached) }
  public func reportTyped(_ typed: String, attached: Attached) async throws -> ReportTyped { try await ask("reportTyped", typed, attached) }
  public func resultsAt(_ classId: ClassId, assessmentId: AssessmentId, look: ResultsLook?, key: String?, copies: [WorkCopy]) async throws -> ResultsShown? { try await ask("resultsAt", classId, assessmentId, look, key, copies) }
  public func returnAsked(_ work: Work) async throws -> Question? { try await ask("returnAsked", work) }
  public func returnConfirmed(_ work: Work) async throws -> Bool { try await ask("returnConfirmed", work) }
  public func says(_ what: String, of: StudentRow) async throws -> String { try await ask("says", what, of) }
  public func scoreLeft(_ cell: Cell, text: String) async throws -> GraderTold? { try await ask("scoreLeft", cell, text) }
  public func shownAfter(_ place: GraderPlace, undone: Undone?) async throws -> StudentId? { try await ask("shownAfter", place, undone) }
  public func sizesOf(_ measured: Measured) async throws -> Sizes { try await ask("sizesOf", measured) }
  public func starterKept(_ draft: Draft, starter: NewStarter) async throws -> Draft? { try await ask("starterKept", draft, starter) }
  public func starterOf(_ draft: Draft) async throws -> NewStarter { try await ask("starterOf", draft) }
  public func starterTook(_ draft: Draft, id: StarterId, start: Double, end: Double) async throws -> Written { try await ask("starterTook", draft, id, start, end) }
  public func statusPicked(_ cell: Cell, status: Status) async throws -> GraderTold? { try await ask("statusPicked", cell, status) }
  public func stepped(_ view: View, at: Place?, key: String, hasShift: Bool, rows: Double, columns: Double) async throws -> Stepped { try await ask("stepped", view, at, key, hasShift, rows, columns) }
  public func studentBoxes() async throws -> [StudentBox] { try await ask("studentBoxes") }
  public func takeBackConfirmed(_ work: Work) async throws { try await tell("takeBackConfirmed", work) }
  public func titleAt(_ x: Double, up: Double, ends: [Double]) async throws -> Double? { try await ask("titleAt", x, up, ends) }
  public func titleChose(_ work: Work, action: TitleAction) async throws -> TitleChose { try await ask("titleChose", work, action) }
  public func titleMenuAt(_ work: Work) async throws -> TitleMenu { try await ask("titleMenuAt", work) }
  public func toldBack(_ told: Told) async throws -> Undone? { try await ask("toldBack", told) }
  public func toldStands(_ told: Told) async throws -> Bool { try await ask("toldStands", told) }
  public func withNewTag(_ draft: Draft, name: String) async throws -> Draft { try await ask("withNewTag", draft, name) }
}
