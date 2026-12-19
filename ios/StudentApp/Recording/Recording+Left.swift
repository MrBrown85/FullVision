import Foundation

/// Recording Stopped (s/rec-listen.ts, artboard 7): a take that did not finish, because the app closed, the phone died
/// or it was recorded on another phone or computer, found again on the phone or on the server. Keep Recording keeps
/// it as a part and records the next; Save It as It Is keeps it; Start This Part Over deletes it.
extension Recording {
  /// Looks for a take of this piece left unfinished, other than the ones uploading now.
  func findLeft() async {
    guard canChange, takesRecording, left == nil else { return }
    left = await session.takes.left(piece, skipping: Set(uploads.compactMap(\.take.kept)))
  }

  /// Keeps what was saved as a part. Its sound is read through Apple's own decoder, so a take begun in a browser
  /// that the iPhone can play works too; one it cannot open says so.
  func keepLeft() async -> Bool {
    guard let saved = left else { return false }
    message = ""
    guard let joined = session.takes.whole(saved.take) else {
      message = "This phone could not find what was saved. Start This Part Over, or try again."
      return false
    }
    defer { try? FileManager.default.removeItem(at: joined) }
    do throws(AudioFile.Refused) {
      var take = try await AudioFile.take(from: joined)
      take.kept = saved.take
      left = nil
      await add(take)
      return true
    } catch {
      message =
        "This recording was started on a computer whose sound an iPhone cannot open. Open it on that computer to keep it, or Start This Part Over."
      return false
    }
  }

  /// Start This Part Over: what was saved goes, here and on the server.
  func dropLeft() {
    guard let saved = left else { return }
    session.takes.done(saved.take)
    left = nil
  }
}
