import Foundation
import StudentAPI
import UIKit

/// What the open class shows outside the app (Model/Outside.swift): its work, its newest bulletin and that photo, the
/// work that came back unopened, and Reflect.
extension Session {
  func showOutside() async {
    guard let page else { return }
    var glance = Outside.glance(page) { [quizzes] in quizzes?.offer($0) == .see }
    glance.back = page.listed.filter(isNew).map { Glance.Back(id: $0.id, title: $0.title, enrollment: page.enrollment) }
    if let reflections, let list = reflections.list {
      let open = list.filter { $0.state == "open" }.sorted { ($0.closes_on ?? "~") < ($1.closes_on ?? "~") }
      glance.reflect = Glance.Reflect(
        open: open.count, next: open.first?.title, closes: open.first.flatMap { Day($0.closes_on)?.date })
    }
    var photo: Data?
    if let bulletins, let list = bulletins.list {
      let newest = list.max { ($0.posted_at) < ($1.posted_at) }
      let picture = newest?.files.count == 1 && newest?.files.first?.kind == "photo" ? newest?.files.first : nil
      if let newest {
        glance.news = Glance.News(
          id: newest.id, body: newest.body, at: Day.moment(newest.posted_at), new: !bulletins.isSeen(newest),
          photo: picture != nil)
      }
      if let picture { photo = await bulletins.pages.preview(picture.id, 0)?.jpegData(compressionQuality: 0.7) }
    }
    await outside.show(glance, photo: photo)
  }

  /// The bulletins and Reflect, read, then shown outside the app too.
  func readOutside(_ bulletins: Bulletins, _ reflections: Reflections) async {
    async let news: Void = bulletins.read()
    async let reflect: Void = reflections.read()
    _ = await (news, reflect)
    await showOutside()
  }

  /// A widget, the Hand In control, a reminder or Search was tapped: fullvision://<place>/<id>?class=<enrollment>
  /// (Glance.link), in that class.
  func follow(_ url: URL) async {
    guard url.scheme == "fullvision", signedIn != nil else { return }
    followed += 1
    everyClass = false
    let enrollment = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first { $0.name == "class" }?
      .value
    if let enrollment, page?.enrollment != enrollment,
      page?.reply.classes.contains(where: { $0.enrollment_id == enrollment }) == true
    {
      await switchClass(to: enrollment)
    }
    let id = url.pathComponents.dropFirst().first
    switch url.host() {
    case "piece": (section, bringUp) = (.assignments, id)
    case "handin":
      (section, bringUp) = (.assignments, id)
      if let id, let piece = page?.piece(id), piece.takesWork {
        handIns?.open(piece, piece.stand == .revise ? .revision : .new)
      }
    case "feedback": (section, feedbackUp) = (.learning, id)
    case "bulletins": section = .bulletins
    case "reflect": section = .reflect
    default: section = .assignments
    }
  }
}
