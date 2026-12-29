import CoreImage.CIFilterBuiltins
import Foundation
import FullVisionKit
import SQLite3
import Testing
import UIKit

@testable import TeacherApp
@testable import TeacherKit

/// A scanned stack of Demo Mode's papers (assets/sample-work, made into one PDF here) becomes each student's own pages,
/// kept through a restart; and Replace Them and Add as More Pages touch only the student they are for.
@MainActor
@Suite(.noInternet)
struct AddWorkTests {
  static let lab = "sci8a4"  // KMT & States of Matter Lab: four students in, the rest not
  static let light = "sci8a21"  // Light Refraction Lab: four in on their own, 12 in groups
  let store = Store(url: FileManager.default.temporaryDirectory.appending(path: "\(UUID().uuidString)/store.sqlite"))!

  func demo() async throws -> Teacher {
    let teacher = Teacher(account: .nobody(), store: store)
    await teacher.startDemo()
    #expect(teacher.classID == "sci8")
    return teacher
  }

  func sample(_ name: String, _ teacher: Teacher) throws -> Data {
    try #require(teacher.engine.picture("/assets/sample-work/\(name).jpg"))
  }

  /// What this student's sticker says.
  func sticker(of student: Door.StudentId, _ teacher: Teacher) async throws -> String {
    let sheet = try await teacher.door.rules.askForStickerPages(.init(rawValue: "sci8"))
    return try #require(sheet.pages.first { $0.studentId == student }).text
  }

  /// A page with that sticker on it.
  func stuck(_ code: String, on page: Data) throws -> Data {
    let qr = CIFilter.qrCodeGenerator()
    (qr.message, qr.correctionLevel) = (Data(code.utf8), "Q")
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

  func cell(_ student: String, _ piece: String = lab) -> Door.Cell {
    Door.Cell(
      classId: .init(rawValue: "sci8"), studentId: .init(rawValue: student), assessmentId: .init(rawValue: piece))
  }

  func pagesIn(_ engine: Engine, _ cell: Door.Cell, _ size: Door.PictureSize = .page) async throws -> [Data] {
    let door = Door(engine)
    var pages: [Data] = []
    for page in try await door.rules.readPhoneWork(cell)?.pages ?? [] {
      let address = try #require(try await door.openPicture(cell, pageId: page.id, size: size))
      pages.append(try #require(door.picture(address)))
    }
    return pages
  }

  /// Demo Mode's pretend server keeps every file, one taken away too, until the visitor leaves. Then none is on the phone.
  func leavingTakesEveryFile(_ engine: Engine) async throws {
    func kept() -> Int {
      store.lock.withLock {
        var count = -1
        store.query("SELECT COUNT(*) FROM files") { count = Int(sqlite3_column_int64($0, 0)) }
        return count
      }
    }
    #expect(kept() > 0)
    #expect(try await Door(engine).signOut(true) == nil)
    #expect(kept() == 0 && store.waiting() == "[]")
  }

  func id(_ name: String, _ sheet: Rules.PhoneAddWork) throws -> Door.StudentId {
    try #require(sheet.shown.page.rows.first { $0.name == name }).studentId
  }

  /// The scan's stickers are read after its pages, one page at a time. It waits for the thing itself, however slow the
  /// Mac: ten seconds were too few on GitHub's (Dec 29 2026). What never comes is stopped by the test's time limit.
  func until(_ isSo: () -> Bool) async {
    while !isSo(), !Task.isCancelled { try? await Task.sleep(for: .milliseconds(50)) }
  }

  @Test(.timeLimit(.minutes(5))) func aScannedStackBecomesEachStudentsPages() async throws {
    let teacher = try await demo()
    let work = AddWork(teacher: teacher, assessment: Self.lab)
    await work.open()
    let mateo = try id("Mateo Cruz", try #require(work.sheet))
    let code = try await sticker(of: mateo, teacher)

    // Cece, a blank back, Noor's two pages, Sam, Liam, and Mateo's with his sticker on it.
    let blank = UIGraphicsImageRenderer(size: CGSize(width: 900, height: 1200)).jpegData(withCompressionQuality: 0.9) {
      UIColor.white.setFill()
      $0.fill(CGRect(x: 0, y: 0, width: 900, height: 1200))
    }
    var stack = [try sample("cell-lab-cece-1", teacher), blank]
    stack += try ["noor-1", "noor-2", "sam-1", "liam-1"].map { try sample("cell-lab-\($0)", teacher) }
    stack.append(try stuck(code, on: sample("cell-lab-mateo-1", teacher)))
    let pdf = try #require(HandoutFile.pdf(of: stack))
    let read = await PageReading.read([pdf], scan: true, straightening: true) { _, _ in }.pages.map(\.page)
    #expect(read.count == 7)

    await work.split([pdf], straightening: true)
    func offers() throws -> [String] { try #require(work.sheet).names.map(\.name) }
    #expect(work.pieces.map(\.pages.count) == [1, 1, 1, 1, 1, 1])
    await until { work.pieces.last?.isBySticker == true }
    #expect(work.pieces.last?.name == "Mateo Cruz")
    #expect(work.pieces.last?.isBySticker == true)

    // Noor's second page onto her first piece; then the name read on each page is offered, and put on only by a tap.
    await work.cut(.more, 1)
    await work.readNames()
    #expect(work.pieces.map(\.pages.count) == [1, 2, 1, 1, 1])
    #expect(work.pieces.dropLast().allSatisfy { $0.studentId == nil })
    #expect(try offers() == ["Cece Adeyemi", "Noor Al-Rashid", "Sam Blackwood", "Liam Chen", ""])
    for (piece, name) in zip(work.pieces, try #require(work.sheet).names) {
      if let student = name.studentId { await work.name(piece, student) }
    }

    #expect(work.sheet?.check?.button.words == "Add Work for 5 Students")
    await work.add(checked: true)
    let sheet = try #require(work.sheet)
    #expect(sheet.shown.page.done?.title == "Added Work for 5 Students" && !work.hasScan)

    let again = Engine(store: store, host: nil)
    try await again.openAgain()
    let theirs = [
      "Cece Adeyemi": [0], "Noor Al-Rashid": [2, 3], "Sam Blackwood": [4], "Liam Chen": [5], "Mateo Cruz": [6],
    ]
    for (name, at) in theirs {
      let student = cell(try id(name, sheet).rawValue)
      #expect(try await pagesIn(again, student) == at.map { read[$0].jpeg }, "\(name)")
      #expect(try await pagesIn(again, student, .thumb) == at.map { read[$0].thumb }, "\(name)")
    }
    #expect(sheet.shown.page.rows.filter { $0.paper != nil }.count == 18)

    // Taken away again, one student's go and no one else's.
    try await Door(again).unsubmit(cell(mateo.rawValue))
    let last = Engine(store: store, host: nil)
    try await last.openAgain()
    #expect(try await pagesIn(last, cell(mateo.rawValue)).isEmpty)
    #expect(try await pagesIn(last, cell(id("Liam Chen", sheet).rawValue)) == [read[5].jpeg])
    try await leavingTakesEveryFile(last)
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
    #expect(work.sheet?.names.map(\.toRead.isEmpty) == [true, false])
    #expect(reads == 4)

    // Then it reads empty once, then fails once, then reads.
    reads = 0
    await work.readNames { page, names in
      reads += 1
      return reads == 1 ? [] : reads == 2 ? nil : await PageReading.topLines(page, names: names)
    }
    #expect(work.sheet?.names.map(\.name) == ["Cece Adeyemi", "Sam Blackwood"])
    #expect(reads == 3)

    // An answer from before Cece was named arrives late: her name stays, and Sam's is still offered.
    let before = try #require(work.sheet)
    await work.name(work.pieces[0], try id("Cece Adeyemi", before))
    work.show(before, asked: 1)
    #expect(work.pieces.map(\.name) == ["Cece Adeyemi", ""])
    #expect(work.sheet?.names[1].name == "Sam Blackwood")
  }

  @Test(.timeLimit(.minutes(5))) func replaceAndAddTouchOnlyThatStudent() async throws {
    let teacher = try await demo()
    let work = AddWork(teacher: teacher, assessment: Self.light)
    await work.open()
    let sheet = try #require(work.sheet)
    let (ines, sofia, maya) = (
      try id("Ines Larsen", sheet), try id("Sofia Petrov", sheet), try id("Maya Wilson", sheet)
    )
    func pages(_ student: Door.StudentId) async throws -> [Data] {
      try await pagesIn(teacher.engine, cell(student.rawValue, Self.light))
    }
    let before = (ines: try await pages(ines), sofia: try await pages(sofia), maya: try await pages(maya))
    for student in [ines, sofia] {
      await work.add([try sample("cell-lab-jas-1", teacher)], to: student, straightening: false)
    }
    #expect(work.sheet?.shown.page.rows.first { $0.studentId == ines }?.own.chosen == .add)
    await work.choose(ines, .replace)
    // Ines handed her photo in herself, so it asks before that one goes.
    let adding = Task { await work.add(checked: false) }
    await until { work.talking.asked != nil }
    let asked = try #require(work.talking.asked)
    #expect(asked.ask.title == "Replace Ines’s Photos?")
    #expect(try await pages(ines) == before.ines)
    #expect(try await pages(sofia) == before.sofia)
    work.talking.answer(asked, Door.TalkAnswer(button: "yes", on: [], picked: [:]))
    await adding.value
    let sofiaNow = try await pages(sofia)
    #expect(!before.sofia.isEmpty && sofiaNow.dropLast() == before.sofia[...])
    // The same photo was given to both: in place of Ines's, and after Sofia's.
    #expect(try await pages(ines) == sofiaNow.suffix(1))
    #expect(try await pages(maya) == before.maya && !before.maya.isEmpty)
  }
}
