import Foundation

/// The web page's sentences for recordings (s/rec-words.ts, s/rec-link-check.ts), word for word.
extension Recording {
  /// What is wrong with a pasted link.
  enum LinkProblem: Error, Equatable {
    case empty, bad, space, http, scheme, long

    var words: String {
      switch self {
      case .empty: "Paste the link to the recording first."
      case .bad:
        "This is not a valid link. Copy the whole link, including https://, and paste it here."
      case .space: "This link contains a space. Copy the whole link again."
      case .http:
        "This link starts with http://. Only links that start with https:// are accepted. Check the link, or upload the file instead."
      case .scheme: "Only links that start with https:// are accepted. Check the link, or upload the file instead."
      case .long: "This link is too long. Share the file again to get a shorter link, or upload the file instead."
      }
    }
  }

  /// A link the server takes: https, no spaces, a host with a dot, no name or password, at most 2,000 characters.
  static func check(_ text: String) -> Result<String, LinkProblem> {
    let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
    if t.isEmpty { return .failure(.empty) }
    if t.contains(where: \.isWhitespace) { return .failure(.space) }
    if t.count > 2000 { return .failure(.long) }
    guard let url = URLComponents(string: t), let scheme = url.scheme?.lowercased() else { return .failure(.bad) }
    if scheme == "http" { return .failure(.http) }
    if scheme != "https" { return .failure(t.contains("//") || url.host == nil ? .scheme : .bad) }
    guard url.user == nil, url.password == nil, let host = url.host,
      (host.firstIndex(of: ".") ?? host.startIndex) > host.startIndex
    else { return .failure(.bad) }
    return .success(t)
  }

  static func words(_ refusal: Refusal) -> String {
    switch refusal.code {
    case "already_sent", "locked": "This recording is already handed in. Withdraw it to change it."
    case "grading_started", "cannot_change": "Grading has started, so this recording cannot be changed now."
    case "work_closed": "This assignment is closed, so the recording cannot be changed or handed in now."
    case "uploading": "A part is still uploading. Wait for it to finish, then try again."
    case "no_parts": "Add a recording first, then hand it in."
    case "not_yours": "Only the person who recorded a part can change its sound."
    case "not_in_group": "You are no longer in this group."
    case "too_many_parts": "This recording has the maximum number of parts. Delete one to add another."
    case "not_audio", "bad_file": "This sound could not be saved. Record it again."
    case "class_full": "The class has no space for more recordings. Tell your teacher."
    case "too_many", "too_many_uploading": "Too many attempts. Wait one minute, then try again."
    case "revision_open": "Your teacher asked for a revision. Open Returned for Revision to hand it in again."
    case "not_found", "gone", "missing": "This part is no longer available. Close this recording and open it again."
    case "kind_off", "send_off": "Your teacher changed how this assignment is handed in."
    default: "The change was not saved. Check the internet connection and try again."
    }
  }
}
