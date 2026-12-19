import Foundation

// The contract's names, without the generator's prefix.
public typealias PageReply = Components.Schemas.PageReply
public typealias Assessment = Components.Schemas.Assessment
public typealias PieceResult = Components.Schemas.PieceResult
public typealias ResultRow = Components.Schemas.ResultRow
public typealias ResultStep = Components.Schemas.ResultStep
public typealias ResultCheck = Components.Schemas.ResultCheck
public typealias Learning = Components.Schemas.Learning
public typealias OpenedClass = Components.Schemas.OpenedClass
public typealias CardRequest = Components.Schemas.CardRequest
public typealias CardReply = Components.Schemas.CardReply
public typealias VerifyRequest = Components.Schemas.VerifyRequest
public typealias VerifyReply = Components.Schemas.VerifyReply
public typealias AddCardRequest = Components.Schemas.AddCardRequest
public typealias PageRequest = Components.Schemas.PageRequest
public typealias SeenRequest = Components.Schemas.SeenRequest
public typealias SeenReply = Components.Schemas.SeenReply
public typealias Resource = Components.Schemas.Resource
public typealias HandoutRequest = Components.Schemas.HandoutRequest
public typealias HandoutPage = Components.Schemas.HandoutPage
public typealias HandoutLinksReply = Components.Schemas.HandoutLinksReply
public typealias HandoutOriginalReply = Components.Schemas.HandoutOriginalReply
public typealias HandoutFileReply = Components.Schemas.HandoutFileReply
public typealias DoneRequest = Components.Schemas.DoneRequest
public typealias DoneReply = Components.Schemas.DoneReply
public typealias ClassRequest = Components.Schemas.ClassRequest
public typealias PieceRequest = Components.Schemas.PieceRequest
public typealias WorkReply = Components.Schemas.WorkReply
public typealias Work = Components.Schemas.Work
public typealias SentWork = Components.Schemas.SentWork
public typealias SendPage = Components.Schemas.SendPage
public typealias StartRequest = Components.Schemas.StartRequest
// The writing's own types are the Kit's (WritingBody, WritingBlock, WritingItem, WritingRun); these are the server's.
public typealias WireWritingRun = Components.Schemas.WritingRun
public typealias WireWritingBlock = Components.Schemas.WritingBlock
public typealias WireWritingBody = Components.Schemas.WritingBody
public typealias WireWritingItem = Components.Schemas.WritingItem
public typealias WritingSendRequest = Components.Schemas.WritingSendRequest
public typealias StartReply = Components.Schemas.StartReply
public typealias UploadLink = Components.Schemas.UploadLink
public typealias FinishRequest = Components.Schemas.FinishRequest
public typealias FinishReply = Components.Schemas.FinishReply
public typealias UnsendReply = Components.Schemas.UnsendReply
public typealias WorkFile = Components.Schemas.WorkFile
public typealias FileLinksReply = Components.Schemas.FileLinksReply
public typealias Draft = Components.Schemas.Draft
public typealias FileStartRequest = Components.Schemas.FileStartRequest
public typealias FileStartReply = Components.Schemas.FileStartReply
public typealias FileFinishRequest = Components.Schemas.FileFinishRequest
public typealias FileFinishReply = Components.Schemas.FileFinishReply
public typealias OriginalStartRequest = Components.Schemas.OriginalStartRequest
public typealias OriginalStartReply = Components.Schemas.OriginalStartReply
public typealias OriginalFinishRequest = Components.Schemas.OriginalFinishRequest
public typealias OriginalFinishReply = Components.Schemas.OriginalFinishReply
public typealias SentWriting = Components.Schemas.SentWriting
public typealias WritingReply = Components.Schemas.WritingReply
public typealias WritingSaveRequest = Components.Schemas.WritingSaveRequest
public typealias WritingSaveReply = Components.Schemas.WritingSaveReply
public typealias FeedbackReply = Components.Schemas.FeedbackReply
public typealias Revision = Components.Schemas.Revision
public typealias BulletinsReply = Components.Schemas.BulletinsReply
public typealias Bulletin = Components.Schemas.Bulletin
public typealias BulletinFile = Components.Schemas.BulletinFile
public typealias NewBulletins = Components.Schemas.NewBulletins
public typealias BulletinSeenRequest = Components.Schemas.BulletinSeenRequest
public typealias BulletinFilesRequest = Components.Schemas.BulletinFilesRequest
public typealias BulletinFilesReply = Components.Schemas.BulletinFilesReply
public typealias BulletinReactReply = Components.Schemas.BulletinReactReply
public typealias ReflectionsReply = Components.Schemas.ReflectionsReply
public typealias ReflectionRow = Components.Schemas.ReflectionRow
public typealias ReflectionRequest = Components.Schemas.ReflectionRequest
public typealias ReflectionReply = Components.Schemas.ReflectionReply
public typealias ReflectionPart = Components.Schemas.ReflectionPart
public typealias CourseGoal = Components.Schemas.CourseGoal
public typealias Question = Components.Schemas.Question
public typealias AnswersReply = Components.Schemas.AnswersReply
public typealias QuestionOptions = Components.Schemas.QuestionOptions
public typealias QuizListReply = Components.Schemas.QuizListReply
public typealias GroupWorkReply = Components.Schemas.GroupWorkReply
public typealias GroupWork = Components.Schemas.GroupWork
public typealias TeamRequest = Components.Schemas.TeamRequest
public typealias TeamReply = Components.Schemas.TeamReply
public typealias Team = Components.Schemas.Team
public typealias TeamMember = Components.Schemas.TeamMember
public typealias QuizListRow = Components.Schemas.QuizListRow
public typealias QuizReply = Components.Schemas.QuizReply
public typealias QuizInfo = Components.Schemas.QuizInfo
public typealias QuizTry = Components.Schemas.QuizTry
public typealias QuizQuestion = Components.Schemas.QuizQuestion
public typealias QuizChoice = Components.Schemas.QuizChoice
public typealias QuizBody = Components.Schemas.QuizBody
public typealias QuizItem = Components.Schemas.QuizItem
public typealias QuizPassage = Components.Schemas.QuizPassage
public typealias QuizSaveReply = Components.Schemas.QuizSaveReply
public typealias QuizSendReply = Components.Schemas.QuizSendReply
public typealias QuizResultReply = Components.Schemas.QuizResultReply
public typealias QuizResultQuestion = Components.Schemas.QuizResultQuestion
public typealias QuizTotal = Components.Schemas.QuizTotal
public typealias QuizCorrections = Components.Schemas.QuizCorrections
public typealias QuizRequest = Components.Schemas.QuizRequest
public typealias QuizPictureRequest = Components.Schemas.QuizPictureRequest
public typealias QuizPictureReply = Components.Schemas.QuizPictureReply

// A quiz's answers are free-form, the runtime's own type. They reach the app as JSON bytes: the app links this package,
// not the runtime.
extension Components.Schemas.QuizReply.answersPayload {
  public var json: [String: Data] { additionalProperties.compactMapValues { try? JSONEncoder().encode($0) } }
  public init(json: [String: Data]) {
    self.init(
      additionalProperties: json.compactMapValues {
        try? JSONDecoder().decode(Components.Schemas.QuizValue.self, from: $0)
      })
  }
}
extension Components.Schemas.QuizResultQuestion {
  public var yourAnswerJSON: Data? { try? JSONEncoder().encode(your_answer) }
  public var answerJSON: Data? { answer.flatMap { try? JSONEncoder().encode($0) } }
  public var acceptedJSON: [Data] { (accepted ?? []).compactMap { try? JSONEncoder().encode($0) } }
  public var fixJSON: Data? { fix.flatMap { try? JSONEncoder().encode($0.answer) } }
}
public typealias ReflectRequest = Components.Schemas.ReflectRequest
public typealias ReflectionSent = Components.Schemas.ReflectionSent
public typealias ReplyRequest = Components.Schemas.ReplyRequest
public typealias ReplySent = Components.Schemas.ReplySent
public typealias AnswerSeenRequest = Components.Schemas.AnswerSeenRequest
public typealias ReflectReply = Components.Schemas.ReflectReply
public typealias AnswerSeenReply = Components.Schemas.AnswerSeenReply
public typealias Reflection = Components.Schemas.Reflection
public typealias LastPlan = Components.Schemas.LastPlan
public typealias PieceFeedback = Components.Schemas.PieceFeedback
public typealias RecSettings = Components.Schemas.RecSettings
public typealias RecSummary = Components.Schemas.RecSummary
public typealias RecListRow = Components.Schemas.RecListRow
public typealias RecListReply = Components.Schemas.RecListReply
public typealias RecPart = Components.Schemas.RecPart
public typealias RecMember = Components.Schemas.RecMember
public typealias RecReply = Components.Schemas.RecReply
public typealias RecRequest = Components.Schemas.RecRequest
public typealias RecPartStartRequest = Components.Schemas.RecPartStartRequest
public typealias RecPatch = Components.Schemas.RecPatch
public typealias RecPartRequest = Components.Schemas.RecPartRequest
public typealias RecPartStartReply = Components.Schemas.RecPartStartReply
public typealias RecPartReply = Components.Schemas.RecPartReply
public typealias RecDeleteReply = Components.Schemas.RecDeleteReply
public typealias TakeInfo = Components.Schemas.TakeInfo
public typealias TakeStartRequest = Components.Schemas.TakeStartRequest
public typealias TakeStartReply = Components.Schemas.TakeStartReply
public typealias TakeLinksRequest = Components.Schemas.TakeLinksRequest
public typealias TakeLinksReply = Components.Schemas.TakeLinksReply
public typealias TakeListRequest = Components.Schemas.TakeListRequest
public typealias TakeListReply = Components.Schemas.TakeListReply
public typealias TakeReadRequest = Components.Schemas.TakeReadRequest
public typealias TakeReadReply = Components.Schemas.TakeReadReply
public typealias TakeDropRequest = Components.Schemas.TakeDropRequest
public typealias TakeDropReply = Components.Schemas.TakeDropReply
public typealias RecLinksReply = Components.Schemas.RecLinksReply
public typealias RecSendReply = Components.Schemas.RecSendReply
public typealias RecUnsendReply = Components.Schemas.RecUnsendReply
public typealias RecLinkReply = Components.Schemas.RecLinkReply
public typealias Takes = Components.Schemas.Takes
public typealias RecSentLink = Components.Schemas.RecSentLink
public typealias RecRevise = Components.Schemas.RecRevise
extension Components.Schemas.RecPart: Identifiable {}
public typealias RecTranscriptSent = Components.Schemas.RecTranscriptSent
public typealias RecTranscriptLine = Components.Schemas.RecTranscriptLine
public typealias RecMoveRequest = Components.Schemas.RecMoveRequest
public typealias RecOrderReply = Components.Schemas.RecOrderReply
public typealias RecSplitRequest = Components.Schemas.RecSplitRequest
public typealias RecSplitReply = Components.Schemas.RecSplitReply
public typealias RecComment = Components.Schemas.RecComment
public typealias RecCriterion = Components.Schemas.RecCriterion
public typealias RecFeedbackReply = Components.Schemas.RecFeedbackReply
public typealias RecTranscript = Components.Schemas.RecTranscript
public typealias QuizFixReply = Components.Schemas.QuizFixReply
public typealias FeedbackRequest = Components.Schemas.FeedbackRequest
public typealias Before = Components.Schemas.Before
public typealias BeforeRow = Components.Schemas.BeforeRow
public typealias Mark = Components.Schemas.Mark
public typealias PageMarks = Components.Schemas.PageMarks
public typealias MarkedFile = Components.Schemas.MarkedFile
public typealias MarkupReply = Components.Schemas.MarkupReply
public typealias MarksCount = Components.Schemas.MarksCount
