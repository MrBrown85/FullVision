import CoreImage.CIFilterBuiltins
import Foundation
import FullVisionKit
import Testing
import UIKit

@testable import TeacherApp
@testable import TeacherKit

/// A scanned stack of Demo Mode's papers (assets/sample-work, made into one PDF here) becomes each student's own pages,
/// kept through a restart; and Replace Them and Add as More Pages touch only the student they are for.
@MainActor
struct AddWorkTests {
  static let lab = "sci8a21"  // Light Refraction Lab: six students in, the rest not
  let store = Store(url: FileManager.default.temporaryDirectory.appending(path: "\(UUID().uuidString)/store.sqlite"))!

  func demo() async throws -> Teacher {
    let teacher = Teacher(account: Account(), store: store)
    await teacher.startDemo()
    UserDefaults.standard.removeObject(forKey: "teacher-demo-mode")
    #expect(teacher.classID == "sci8")
    return teacher
  }

  func sample(_ name: String, _ teacher: Teacher) throws -> Data {
    try #require(teacher.engine.picture("/assets/sample-work/\(name).jpg"))
  }

  /// A page with `code` printed on it as the desktop's sticker sheets print it (teacher/scan-labels.ts).
  func stuck(_ code: String, on page: Data) throws -> Data {
    let qr = CIFilter.qrCodeGenerator()
    (qr.message, qr.correctionLevel) = (Data("FVS\(code)".utf8), "Q")
    let picture = try #require(qr.outputImage.flatMap { CIContext().createCGImage($0, from: $0.extent) })
    let image = try #require(UIImage(data: page))
    return UIGraphicsImageRenderer(size: image.size).jpegData(withCompressionQuality: 0.95) { context in
      image.draw(at: .zero)
      context.cgContext.interpolationQuality = .none
      UIColor.white.setFill()
      context.fill(CGRect(x: 690, y: 1020, width: 140, height: 140))
      UIImage(cgImage: picture).draw(in: CGRect(x: 705, y: 1035, width: 110, height: 110))
    }
  }

  func pagesIn(_ engine: Engine, _ student: String) async throws -> [Data] {
    let open = """
      Promise.all((getStudentSubmission('sci8', '\(student)', '\(Self.lab)') || { files: [] }).files
        .map(f => openStudentWorkPage('sci8', f, 'page'))).then(all => all.map(p => p.url))
      """
    return try #require(try await engine.value([String].self, open)).compactMap { engine.picture($0) }
  }

  func id(_ name: String, _ sheet: Waiting) throws -> String {
    try #require(sheet.rows.first { $0.name == name }).id
  }

  @Test func aScannedStackBecomesEachStudentsPages() async throws {
    let teacher = try await demo()
    let codes = try #require(
      try await teacher.engine.value(
        [[String: String]].self,
        "issueScanLabels('sci8').then(r => r.data.labels.map(l => ({ sid: l.enrollment_id, code: l.code })))"))
    let work = AddWork(teacher: teacher, assessment: Self.lab)
    await work.open()
    let mateo = try id("Mateo Cruz", try #require(work.sheet))
    let code = try #require(codes.first { $0["sid"] == mateo }?["code"])

    // Cece, a blank back, Noor's two pages, Sam, Liam, and Mateo's with his sticker on it.
    let blank = UIGraphicsImageRenderer(size: CGSize(width: 900, height: 1200)).jpegData(withCompressionQuality: 0.9) {
      UIColor.white.setFill()
      $0.fill(CGRect(x: 0, y: 0, width: 900, height: 1200))
    }
    var stack = [try sample("cell-lab-cece-1", teacher), blank]
    stack += try ["noor-1", "noor-2", "sam-1", "liam-1"].map { try sample("cell-lab-\($0)", teacher) }
    stack.append(try stuck(code, on: sample("cell-lab-mateo-1", teacher)))
    let pdf = try #require(HandoutFile.pdf(of: stack))
    let read = await PageReading.read([pdf], scan: true, straightening: true) { _, _ in }.pages.map(\.page.jpeg)
    #expect(read.count == 7)

    await work.split([pdf], straightening: true)
    func pieces() throws -> [Waiting.Cut] { try #require(work.sheet?.scan).pieces }
    #expect(try pieces().map(\.size) == [1, 1, 1, 1, 1, 1])
    #expect(try pieces().last?.name == "Mateo Cruz")
    #expect(try pieces().last?.bySticker == true)

    // Noor's second page onto her first piece; then the name read on each page is offered, and put on only by a tap.
    await work.cut("more", "1")
    await work.readNames()
    #expect(try pieces().map(\.size) == [1, 2, 1, 1, 1])
    #expect(try pieces().dropLast().allSatisfy { $0.sid.isEmpty })
    let offered = try pieces().map { $0.offered?.name ?? "" }
    #expect(offered == ["Cece Adeyemi", "Noor Al-Rashid", "Sam Blackwood", "Liam Chen", ""])
    for piece in try pieces() { if let student = piece.offered { await work.name(piece, student.id) } }

    await work.check()
    #expect(work.sheet?.label == "Add Work for 5 Students")
    await work.add()
    let sheet = try #require(work.sheet)
    #expect(sheet.done && sheet.doneTitle == "Added Work for 5 Students" && !work.hasScan)

    let again = Engine(store: store, host: nil)
    try await again.start()
    _ = try await again.call("FullVisionTeacher.open()")
    let theirs = [
      "Cece Adeyemi": [0], "Noor Al-Rashid": [2, 3], "Sam Blackwood": [4], "Liam Chen": [5], "Mateo Cruz": [6],
    ]
    for (name, at) in theirs {
      #expect(try await pagesIn(again, id(name, sheet)) == at.map { read[$0] }, "\(name)")
    }
    #expect(sheet.rows.filter { $0.had == "none" }.count == 15)
  }

  /// Vision fails on Sam's page, or gives nothing: it is read again, and the name offered.
  @Test func aPageThatReadsEmptyIsReadAgain() async throws {
    let teacher = try await demo()
    let work = AddWork(teacher: teacher, assessment: Self.lab)
    await work.open()
    let pages = try ["cell-lab-cece-1", "cell-lab-sam-1"].map { try sample($0, teacher) }
    await work.split([try #require(HandoutFile.pdf(of: pages))], straightening: true)
    // Vision fails on Sam's page three times: it is left unread, to be tried at the next reading.
    var reads = 0
    await work.readNames { page, names in
      reads += 1
      return reads == 1 ? await PageReading.topLines(page, names: names) : nil
    }
    #expect(work.sheet?.scan?.pieces.map(\.read) == [true, false])
    #expect(reads == 4)

    // Then it reads empty once, then fails once, then reads.
    reads = 0
    await work.readNames { page, names in
      reads += 1
      return reads == 1 ? [] : reads == 2 ? nil : await PageReading.topLines(page, names: names)
    }
    #expect(work.sheet?.scan?.pieces.map { $0.offered?.name } == ["Cece Adeyemi", "Sam Blackwood"])
    #expect(reads == 3)

    // An answer from before Cece was named arrives late: her name stays, and Sam's is still offered.
    let before = try #require(work.sheet)
    await work.name(try #require(before.scan).pieces[0], try id("Cece Adeyemi", before))
    work.show(before)
    #expect(work.sheet?.scan?.pieces.map(\.name) == ["Cece Adeyemi", ""])
    #expect(work.sheet?.scan?.pieces[1].offered?.name == "Sam Blackwood")
  }

  @Test func replaceAndAddTouchOnlyThatStudent() async throws {
    let teacher = try await demo()
    let work = AddWork(teacher: teacher, assessment: Self.lab)
    await work.open()
    let sheet = try #require(work.sheet)
    let (ines, marcus, maya) = (
      try id("Ines Larsen", sheet), try id("Marcus Lee", sheet), try id("Maya Wilson", sheet)
    )
    let before = (marcus: try await pagesIn(teacher.engine, marcus), maya: try await pagesIn(teacher.engine, maya))
    for student in [ines, marcus] {
      await work.add([try sample("cell-lab-jas-1", teacher)], to: student, straightening: false)
    }
    #expect(work.sheet?.rows.first { $0.id == ines }?.choice == "add")
    await work.choose(ines, "replace")
    await work.add()
    #expect(try await pagesIn(teacher.engine, ines).count == 1)
    let marcusNow = try await pagesIn(teacher.engine, marcus)
    #expect(marcusNow.count == 2 && marcusNow.first == before.marcus.first)
    #expect(try await pagesIn(teacher.engine, maya) == before.maya)
  }
}
