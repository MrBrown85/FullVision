import Foundation
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Class Settings' Competencies on the Mac: what asks before it is saved, and what a box saves as it is left
/// (docs/plans/class-settings-parity.md, Competencies).
@MainActor
struct ClassCompetenciesTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  private func opened() async throws -> CompetenciesModel {
    let desk = try await PageInWindow.demoDesk(mac)
    let model = CompetenciesModel(desk, try #require(desk.classId), SettingsTalk())
    try await model.read()
    return model
  }

  @Test("Remove always asks, and the class keeps it until yes")
  func removeAsks() async throws {
    let model = try await opened()
    let all = try #require(model.now?.map.competencies)
    let going = try #require(all.first)
    await model.does(CompetenciesModel.act(.remove, [going.id]))
    let asked = try #require(model.talk.asked)
    #expect(asked.asks.words.first?.contains(going.name) == true)
    try await model.read()
    #expect(model.now?.map.competencies == all)
    await asked.yes()
    #expect(model.now?.map.competencies.map(\.id) == Array(all.dropFirst()).map(\.id))
  }

  @Test("A name, a folder and I Can statements save as they are left")
  func boxesSave() async throws {
    let model = try await opened()
    let one = try #require(model.now?.map.competencies.first)
    model.boxes.binding(to: .name(one.id), saved: one.name).wrappedValue = "Asking"
    model.boxes.binding(to: .newICan(one.id), saved: "").wrappedValue = "I can ask"
    await model.boxes.finish()
    #expect(model.competency(one.id)?.name == "Asking")
    #expect(model.competency(one.id)?.iCan == one.iCan + ["I can ask"])
    let folders = try #require(model.now?.map.folders.count)
    model.addFolder()
    try await until { model.now?.map.folders.count == folders + 1 }
    #expect(model.fresh == model.now?.map.folders.last.map { .folder($0.id) })
  }

  @Test("A file of competencies is reviewed, and only what is ticked is added")
  func reviewsAFile() async throws {
    let model = try await opened()
    let all = try #require(model.now?.map.competencies)
    let file = URL.temporaryDirectory.appending(path: "\(UUID().uuidString).csv")
    try Data("Code,Title,Curricular Competency\nZQ1,Zephyr,Reads the wind\nZQ2,Quill,Cuts a pen\n".utf8).write(to: file)
    await model.take(file)
    var asked = try #require(model.review)
    let review = try #require(try await model.rules.readReview(asked))
    let adds = try #require(review.groups.first { $0.kind == .tick }?.lines)
    #expect(adds.map(\.name) == ["Zephyr", "Quill"] && model.doing == .review)
    asked.picks = [
      Rules.ReviewPick(key: adds[0].key, isOn: true), Rules.ReviewPick(key: adds[1].key, isOn: false),
    ]
    await model.apply(asked)
    await model.talk.asked?.yes()
    try await model.read()
    #expect(model.now?.map.competencies.count == all.count + 1 && model.doing == .list)
    #expect(model.now?.map.competencies.contains { $0.name == "Zephyr" } == true)
  }

  @Test("Re-link has the BC courses, and what an older class's competencies became")
  func hasTheCurriculum() async throws {
    let model = try await opened()
    await model.load()
    let courses = try await model.rules.readCoursesNow("8", find: "", picked: [])
    #expect(courses.state == .here && !courses.groups.isEmpty)
    let crosswalk = try #require(model.desk.resources.url(forResource: "curriculum_crosswalk", withExtension: "json"))
    #expect(try Data(contentsOf: crosswalk).isEmpty == false)
  }
}
