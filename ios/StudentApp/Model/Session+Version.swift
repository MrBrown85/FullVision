import Foundation
import FullVisionKit

/// Whether this app is too old to work (FullVisionKit, AppVersion). Below the lowest version that does, Update FullVision
/// is all there is, and the app sends nothing. What waits to be sent stays on the phone and goes once it is updated.
extension Session {
  /// Asked as the app comes on screen and at each Background Refresh. The app never waits for the answer.
  func checkVersion() async {
    guard let tooOld = AppVersion.tooOld(await versions(), app: "student") else {
      if mustUpdate != nil { await update(to: nil) }
      return
    }
    await handIns?.saveWriting()
    // Work only this visit has is never taken off the screen: it is asked again the next time the app is on screen, and
    // an app just opened has none.
    guard mustUpdate == nil, !isMaking else { return }
    await update(to: tooOld)
  }

  /// Something is under way, or is kept nowhere but in the open app: a screen the student is working on, photos not yet
  /// handed in, a reflection typed, or a part still going up.
  private var isMaking: Bool {
    handIns?.isMaking == true || recordings?.isMaking == true || quizzes?.open != nil || reflections?.answering != nil
      || typedReflections.values.contains { $0.isTyped }
  }
}
