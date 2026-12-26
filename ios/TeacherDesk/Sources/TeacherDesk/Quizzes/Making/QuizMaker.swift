import AppKit
import ImageIO
import Observation
import TeacherKit
import UniformTypeIdentifiers

/// The quiz on the assessment form while it is open. The questions stay in the app's engine (features/quizzes/mac/maker.ts):
/// this says what was typed or pressed, in the order it was, and shows what the page rules answer.
@MainActor @Observable
final class QuizMaker {
  unowned let form: NewAssessmentModel
  let talking: Talking
  private(set) var shown: Rules.MakerShown?
  /// Why a picture was not taken.
  private(set) var refused = ""
  /// A picture is being made smaller.
  private(set) var isBusy = false
  /// What Save stopped at.
  private(set) var stop: QuizStop?
  var landing: Landing?
  @ObservationIgnored var landed = 0
  let turns = FormTurns()
  private var turn: Task<Void, Never>? {
    get { turns.last }
    set { turns.last = newValue }
  }

  init(_ form: NewAssessmentModel) { (self.form, talking) = (form, Talking(form.desk)) }

  private var rules: Rules { form.desk.door.rules }

  func read() async {
    let now = (try? await rules.readQuizMaker()) ?? nil
    if !Task.isCancelled { show(now) }
  }

  private func show(_ now: Rules.MakerShown?) {
    guard shown != now else { return }
    if let shown, let now, let place = Self.landing(from: shown, to: now) { land(on: place) }
    shown = now
  }

  /// Save stopped. The question it stopped at is open: the part that is wrong gets the keyboard once it is drawn.
  func stopped() async {
    await read()
    let words = shown?.question?.problems.first?.words ?? shown?.passage?.firstProblem ?? ""
    guard !words.isEmpty else { return }
    try? await Task.sleep(for: .milliseconds(100))
    stop = QuizStop(words)
  }

  /// Does it in its turn. The form hears of it after: the quiz can set what the assessment is worth.
  private func change(_ change: @escaping @MainActor (Rules) async throws -> Rules.MakerShown?) {
    let last = turn
    turn = Task {
      await last?.value
      show((try? await change(rules)) ?? nil)
      form.settle()
    }
  }

  /// Every change asked for so far has been made.
  func finish() async { await turn?.value }

  func did(_ does: Rules.QuestionDoes, _ text: String = "", at: String = "") {
    change { try await $0.quizQuestionDid(does, text: text, at: at) }
  }
  func did(_ does: Rules.QuestionDoes, _ isOn: Bool, at: String = "") { did(does, isOn ? "on" : "", at: at) }

  func list(_ does: Rules.ListDoes, _ key: String = "", _ text: String = "") {
    refused = ""
    change { try await $0.quizListDid(does, key: key, text: text) }
  }

  func set(_ does: Rules.SettingDoes, _ text: String) { change { try await $0.quizSettingDid(does, text: text) } }
  func set(_ does: Rules.SettingDoes, _ isOn: Bool) { set(does, isOn ? "on" : "") }

  // MARK: Asking

  private func ask(_ start: @escaping @MainActor (Rules) async throws -> String) {
    let last = turn
    turn = Task {
      await last?.value
      await talking.follow(start)
      await read()
      form.settle()
    }
  }

  func remove(_ key: String) { ask { try await $0.quizQuestionRemoving(key) } }
  func takeOff() { ask { try await $0.quizTakingOff() } }
  func keepMine() { ask { try await $0.quizKeepingMine() } }

  // MARK: Answers only it can give

  func tested(_ typed: String) async -> String {
    await turn?.value
    return (try? await rules.quizAnswerTested(typed)) ?? ""
  }

  /// Brackets round what is chosen in the sentence, or the word at the cursor. Where the cursor goes next.
  func makeBlank(_ chosen: Range<Int>) async -> Int? {
    await turn?.value
    let cursor = (try? await rules.quizBlankMade(Double(chosen.lowerBound), to: Double(chosen.upperBound))) ?? nil
    await read()
    return cursor.map { Int($0) }
  }

  func wantWording() async {
    try? await rules.quizWordingWanted()
    await read()
  }

  // MARK: A picture

  func take(_ data: Data) {
    guard !isBusy else { return }
    (isBusy, refused) = (true, "")
    let last = turn
    // In its turn: Save waits for it, and so does opening another question, which would have had it.
    turn = Task {
      await last?.value
      defer { isBusy = false }
      guard let limits = try? await rules.quizPictureLimits() else { return }
      let made = await Task.detached { QuizPictureFile.made(data, limits) }.value
      switch made {
      case .success(let picture):
        let file = Door.PickedFile(
          file: form.desk.door.hold(picture, type: "image/jpeg"), bytes: Double(picture.count), name: "",
          type: "image/jpeg", pages: [], problem: "")
        do { show(try await rules.quizPictureChosen(file)) } catch { await refuse(.unreadable) }
        form.settle()
      case .failure(let why): await refuse(why)
      }
    }
  }

  private func refuse(_ why: QuizPictureFile.Refused) async {
    refused = (try? await rules.quizPictureRefused(why.rawValue)) ?? ""
  }

  func take(_ file: URL) {
    let isOpened = file.startAccessingSecurityScopedResource()
    defer { if isOpened { file.stopAccessingSecurityScopedResource() } }
    take((try? Data(contentsOf: file)) ?? Data())
  }
}

/// A picture made ready for a question: drawn again on white, never larger than it is, and saved as a JPEG with nothing in
/// it of where or how it was taken. The limits are the web's own (shared/quiz-picture-shrink.ts).
enum QuizPictureFile {
  /// The web's words for each are by these names.
  enum Refused: String, Error { case empty, type, unreadable, tooLarge = "too_large" }

  static let kinds: [UTType] = [.jpeg, .png, .webP, .heic, .heif]

  static func made(_ data: Data, _ limits: Rules.PictureLimits) -> Result<Data, Refused> {
    if data.isEmpty { return .failure(.empty) }
    guard let source = CGImageSourceCreateWithData(data as CFData, nil),
      let type = (CGImageSourceGetType(source) as String?).flatMap(UTType.init), kinds.contains(type)
    else { return .failure(.type) }
    // Upright, as the camera was held. It never makes a small one larger.
    let small: [CFString: Any] = [
      kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceCreateThumbnailWithTransform: true,
      kCGImageSourceThumbnailMaxPixelSize: limits.side,
    ]
    guard let image = CGImageSourceCreateThumbnailAtIndex(source, 0, small as CFDictionary), let drawn = onWhite(image)
    else { return .failure(.unreadable) }
    for quality in limits.qualities {
      guard let made = jpeg(drawn, quality) else { return .failure(.unreadable) }
      if Double(made.count) <= limits.bytes { return .success(made) }
    }
    return .failure(.tooLarge)
  }

  private static func onWhite(_ image: CGImage) -> CGImage? {
    guard
      let canvas = CGContext(
        data: nil, width: image.width, height: image.height, bitsPerComponent: 8, bytesPerRow: 0,
        space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
    else { return nil }
    let all = CGRect(x: 0, y: 0, width: image.width, height: image.height)
    canvas.setFillColor(CGColor(gray: 1, alpha: 1))
    canvas.fill(all)
    canvas.interpolationQuality = .high
    canvas.draw(image, in: all)
    return canvas.makeImage()
  }

  private static func jpeg(_ image: CGImage, _ quality: Double) -> Data? {
    let made = NSMutableData()
    guard let file = CGImageDestinationCreateWithData(made, UTType.jpeg.identifier as CFString, 1, nil) else {
      return nil
    }
    CGImageDestinationAddImage(
      file, image, [kCGImageDestinationLossyCompressionQuality: quality] as CFDictionary)
    return CGImageDestinationFinalize(file) ? made as Data : nil
  }
}
