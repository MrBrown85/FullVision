import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The pages of work a teacher adds, from the Mac's own file to the server: a signed-in class, and what the server was
/// asked for (docs/plans/add-work-parity.md, U). A page that is lost here is lost for good.
@MainActor @Suite(.inTime, .serialized)
struct AddWorkKeepingTests {
  private typealias Json = [String: Any]
  private static let submission = "f0000000-0000-4000-8000-000000000009"
  private let mac: OneMac
  private let work: Door.AssessmentId
  private let student: Door.StudentId
  private let folder = FileManager.default.temporaryDirectory.appending(path: "kept-\(UUID().uuidString)")

  init() throws {
    mac = try OneMac()
    var one = try OneClassChanged()
    try one.takeWork(mac, isSent: false)
    one.serve(mac)
    work = Door.AssessmentId(rawValue: try #require(one.list("assessments").first?["id"] as? String))
    student = Door.StudentId(rawValue: try #require(one.list("students").first?["enrollment_id"] as? String))
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
  }

  // MARK: The server

  private struct Place {
    let file: String
    let base: String
    var path: String { base + ".jpg" }
    var thumb: String { base + "-thumb.jpg" }
  }

  private func path(_ page: Int) throws -> Place {
    let file = "f0000000-0000-4000-8000-00000000001\(page)"
    let one = try OneClassChanged()
    let course = try #require(one.course["id"] as? String)
    let base = [course, work.rawValue, student.rawValue, Self.submission, file].joined(separator: "/")
    return Place(file: file, base: base)
  }

  /// Takes the upload, and has it once it is finished.
  private func takes(_ pages: Int, how mode: String = "new") throws {
    let files = try (1...pages).map { page -> Json in
      let at = try path(page)
      return ["file_id": at.file, "page": page, "path": at.path, "thumb_path": at.thumb]
    }
    mac.server.answer(
      "start_work_upload",
      [
        "result": "ready", "submission_id": Self.submission, "mode": mode, "bucket": "student-photos",
        "finish_by": "2099-01-01T00:00:00Z", "files": files,
      ] as Json)
    mac.server.answer(
      "finish_work_upload",
      ["result": "sent", "submission": try handedIn(Self.submission, by: "teacher", pages)] as Json)
  }

  private func handedIn(_ id: String, by who: String, _ pages: Int) throws -> Json {
    let files = try (1...pages).map { page -> Json in
      let at = try path(page)
      return [
        "id": at.file, "page": page, "path": at.path, "thumb_path": at.thumb, "added_by": who,
        "sha256": String(repeating: "c", count: 64),
      ]
    }
    return [
      "id": id, "assessment_id": work.rawValue, "enrollment_id": student.rawValue, "version": 1, "state": "sent",
      "sent_by": who, "on_paper": false, "is_late": false, "created_at": "2026-12-01T17:40:00Z",
      "sent_at": "2026-12-01T17:41:00Z", "files": files,
    ]
  }

  /// The student hands in first, and the server takes no more from the teacher.
  private func studentIsFirst() throws {
    var list = try #require(
      try JSONSerialization.jsonObject(
        with: JSONSerialization.data(withJSONObject: [
          "bucket": "student-photos", "course": ["send_work": true, "keep_photos_until": "end_of_year"],
          "assessments": [["id": work.rawValue, "students_send": "photos", "after_due": "keep", "group_work": "each"]],
          "uploads": [Any](),
        ])) as? Json)
    list["submissions"] = [try handedIn("f0000000-0000-4000-8000-000000000001", by: "student", 1)]
    mac.server.answer("list_course_submissions_since", list)
    mac.server.answer("start_work_upload", ["result": "already_sent"])
  }

  private var uploads: [String] { mac.server.requests.map(\.name).filter { $0.hasSuffix(".jpg") } }
  private func names(_ pages: ClosedRange<Int>) throws -> [String] {
    try pages.flatMap { page in
      let at = try path(page)
      return [at.file + ".jpg", at.file + "-thumb.jpg"]
    }
  }

  // MARK: The Mac

  /// How many pages wait in this Mac's own file.
  private var waiting: Int {
    let all = (try? JSONSerialization.jsonObject(with: Data(mac.store.waiting().utf8))) as? [Any]
    return all?.count ?? 0
  }

  private func open(_ desk: Desk) async throws -> AddWorkModel {
    desk.place = .addWork(work)
    try await until { desk.work?.page?.rows.isEmpty == false }
    return try #require(desk.work)
  }

  private func own(_ model: AddWorkModel) -> Rules.SpotShown? {
    model.page?.rows.first { $0.studentId == student }?.own
  }

  private func add(_ pages: Int, on model: AddWorkModel) async throws {
    let files = try (1...pages).map { page -> URL in
      let url = folder.appending(path: "page \(page).jpg")
      let image = NSImage(size: NSSize(width: 300, height: 400), flipped: false) { box in
        NSColor.white.setFill()
        box.fill()
        ("Page \(page)" as NSString).draw(
          at: NSPoint(x: 40, y: 200), withAttributes: [.font: NSFont.systemFont(ofSize: 60)])
        return true
      }
      let rep = try #require(image.tiffRepresentation.flatMap(NSBitmapImageRep.init))
      try #require(rep.representation(using: .jpeg, properties: [:])).write(to: url)
      return url
    }
    model.give(files, to: student)
    try await until { own(model)?.files.count == pages }
    model.add()
    // Sending is over: with no internet it is waited for a while, and the page can't be left before.
    // The pages first: before they are here, it may not have begun.
    try await until {
      guard waiting == pages else { return false }
      await model.read()
      return !model.isRunning
    }
  }

  @Test("U1 U2 U3: pages are in the Mac's file first, go up once in order, and go from it once the server has them all")
  func pagesGoUpOnceAndStayUntilTheServerHasThem() async throws {
    try takes(2)
    mac.server.hold("finish_work_upload")
    let model = try await open(try await mac.signedIn())
    try await add(2, on: model)
    try await until { mac.server.count("finish_work_upload") == 1 }
    // Every page is up, and the server has not said that it has the work.
    #expect(try uploads == names(1...2))
    #expect(waiting == 2)
    let lastPage = try #require(mac.server.requests.lastIndex { $0.name.hasSuffix(".jpg") })
    let finished = try #require(mac.server.requests.firstIndex { $0.name == "finish_work_upload" })
    #expect(lastPage < finished)
    mac.server.letGo("finish_work_upload")
    try await until { waiting == 0 }
    // The edge function that clears old photos is asked here too, not past the stand-in server.
    try await until { mac.server.count("student-submit") > 0 }
    #expect(try uploads == names(1...2))
  }

  @Test("U4: work added with no internet shows at once, and goes from the app opened again, the same picture")
  func workAddedOfflineGoesFromTheAppOpenedAgain() async throws {
    try takes(1)
    let model = try await open(try await mac.signedIn())
    mac.goOffline()
    try await add(1, on: model)
    try await until { own(model)?.alreadyIn.hasPrefix("1 Photo") == true }
    #expect(uploads.isEmpty)
    let page = try #require(try JSONSerialization.jsonObject(with: Data(mac.store.waiting().utf8)) as? [Json]).first
    let id = try #require(page?["id"] as? String)
    let kept = try #require(mac.store.files(of: id))
    let files = try #require(try JSONSerialization.jsonObject(with: Data(kept.utf8)) as? [String: Json])
    let name = try #require(files["photo"]?["file"] as? String)
    let photo = try #require(mac.store.file(name)).data

    mac.goOffline(false)
    let again = try mac.restarted()
    await again.open()
    try await until { waiting == 0 }
    #expect(try uploads == names(1...1))
    #expect(mac.server.requests.first { $0.name.hasSuffix("1.jpg") }?.body == photo)
  }

  @Test("U5: a page that doesn't go up is tried again, and the rest wait for it")
  func aPageThatFailsIsTriedAgain() async throws {
    try takes(1)
    let first = try names(1...1)[0]
    mac.server.refuse(first, 500, #"{"message":"busy"}"#)
    let model = try await open(try await mac.signedIn())
    try await add(1, on: model)
    try await until { mac.server.count(first) >= 2 }
    #expect(waiting == 1 && mac.server.count("finish_work_upload") == 0)
    mac.server.allow(first)
    try await until { waiting == 0 }
    #expect(mac.server.count("finish_work_upload") == 1)
  }

  /// Added with no internet, and the page left. The student has handed in by the time the server hears of it.
  private func refusedOnceLeft() async throws -> Desk {
    try takes(2)
    let desk = try await mac.signedIn()
    let model = try await open(desk)
    mac.goOffline()
    try await add(2, on: model)
    // Until it has closed, a press on Add Work is for the page still open.
    desk.place = .page(.gradebook)
    try await until { desk.place == .page(.gradebook) }
    try studentIsFirst()
    mac.goOffline(false)
    try await until { mac.server.count("start_work_upload") > 0 }
    try await until { try await desk.door.readSaving().words == "Some photos couldn't be sent" }
    #expect(try await desk.door.readSaving().state == .problem)
    return desk
  }

  @Test("U8: pages the student was ahead of stay on this Mac, are on the row next time, and go only when taken off")
  func refusedPagesStayUntilTheyAreTakenOff() async throws {
    _ = try await refusedOnceLeft()
    #expect(waiting == 2)
    let desk = try mac.restarted()
    await desk.open()
    var model = try await open(desk)
    try await until { own(model)?.files.count == 1 }
    let file = try #require(own(model)?.files.first)
    #expect(own(model)?.said.isEmpty == false)
    try await until { model.looks(of: file.id).count == 2 }
    for look in model.looks(of: file.id) { #expect(await model.picture(look.photo) != nil) }
    // Nothing is lost by going, so nothing asks. It is here again after.
    desk.place = .page(.gradebook)
    try await until { desk.place == .page(.gradebook) }
    #expect(waiting == 2 && uploads.isEmpty)
    model = try await open(desk)
    try await until { own(model)?.files.count == 1 }
    let id = try #require(own(model)?.files.first?.id)
    model.act { try await $0.fileDid(.takeOff, fileId: id, to: "") }
    try await until { waiting == 0 && own(model)?.files.isEmpty == true }
    #expect(uploads.isEmpty)
  }

  @Test("U8: added again to what the student sent, they go up once and leave this Mac")
  func refusedPagesAddedAgainGoUp() async throws {
    let desk = try await refusedOnceLeft()
    let model = try await open(desk)
    try await until { own(model)?.files.count == 1 }
    try takes(2, how: "add")
    model.act { try await $0.workChosen(student, forId: nil, choice: .add) }
    try await until { own(model)?.chosen == .add }
    model.add()
    try await until { waiting == 0 }
    #expect(try uploads == names(1...2))
    let started = try #require(mac.server.requests.last { $0.name == "start_work_upload" }).body
    #expect((try JSONSerialization.jsonObject(with: started) as? Json)?["p_mode"] as? String == "add")
  }
}
