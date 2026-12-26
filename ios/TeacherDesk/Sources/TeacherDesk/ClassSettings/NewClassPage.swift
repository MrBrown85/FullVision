import Observation
import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsLabels

/// New Class: Choose Courses, then Name Your Class, with the class as it is made beside both. What is chosen is kept on
/// this Mac until the class is made or Cancel is answered (features/class-settings/web/NewClass.tsx).
@MainActor @Observable
final class NewClassModel {
  struct Asked: Equatable {
    let version: Int
    let draft: Rules.NewClassDraft?
  }

  let desk: Desk
  let talk: SettingsTalk
  private(set) var draft: Rules.NewClassDraft?
  private(set) var now: Rules.NewClassNow?
  private(set) var isMaking = false
  @ObservationIgnored private var turn: Task<Void, Never>?

  init(_ desk: Desk, _ talk: SettingsTalk) { (self.desk, self.talk) = (desk, talk) }

  private var rules: Rules { desk.door.rules }
  var asked: Asked { Asked(version: desk.version, draft: draft) }

  func read() async throws {
    if draft == nil {
      let half = try await rules.openNewClass()
      if draft == nil { draft = half }
    }
    guard let draft else { return }
    let now = try await rules.readNewClass(draft)
    if !Task.isCancelled { self.now = now }
  }

  /// One change after another, each to the draft the last one left.
  func change(_ make: @escaping @MainActor (Rules, Rules.NewClassDraft) async throws -> Rules.NewClassDraft) {
    let last = turn
    turn = Task {
      await last?.value
      // Something else changed while this was worked out: it is done again, on what is there now, and neither is lost.
      while let from = draft {
        guard let next = try? await make(rules, from) else { return }
        if draft == from { return set(next) }
      }
    }
  }
  func set(_ next: Rules.NewClassDraft) {
    draft = next
    Task { try? await rules.keepNewClass(next) }
  }
  func settled() async { await turn?.value }

  /// Reporting Terms' own changes, in this draft.
  func changeTerms(_ make: @escaping @MainActor (Rules, Rules.TermsDraft) async throws -> Rules.TermsDraft) {
    change { rules, draft in try await rules.setNewTerms(draft, to: make(rules, draft.terms)) }
  }

  func cancel() async {
    guard now?.isBegun == true, let asks = try? await rules.askDiscardClass() else { return await leave() }
    talk.asked = SettingsTalk.Question(asks: asks, no: Labels.keepEditing, isDanger: true) { [weak self] in
      await self?.leave()
    }
  }
  private func leave() async {
    try? await rules.forgetNewClass()
    if let open = desk.classId {
      desk.place = .classSettings(open, tab: "details")
    } else {
      desk.place = .page(.dashboard)
    }
  }

  func create() async {
    await settled()
    guard let draft, !isMaking else { return }
    (isMaking, desk.classSettings.isMaking) = (true, true)
    defer { (isMaking, desk.classSettings.isMaking) = (false, false) }
    guard let made = try? await rules.createNewClass(draft) else { return talk.say(Labels.notMade) }
    let says = (try? await rules.newClassSaid(made)) ?? ""
    guard let id = made.classId else { return talk.say(says) }
    try? await rules.forgetNewClass()
    desk.classSettings.says = says
    // A new class is the open one, and starts where its students are added.
    await desk.openClass(id)
    desk.place = .classSettings(id, tab: "students")
  }
}

struct NewClassPage: View {
  @State private var talk: SettingsTalk
  @State private var model: NewClassModel
  @State private var says = ""

  init(desk: Desk) {
    let talk = SettingsTalk()
    _talk = State(initialValue: talk)
    _model = State(initialValue: NewClassModel(desk, talk))
  }

  /// How tall the open step is.
  @State private var tall: CGFloat = 0
  /// Wide until it is known, as it nearly always is.
  @State private var width = CGFloat.infinity
  /// The class as it is made goes under the step.
  private var isNarrow: Bool { width < 850 }

  var body: some View {
    VStack(spacing: 0) {
      OfflineLine()
      if let draft = model.draft, let now = model.now {
        SettingsPath(here: Labels.classSettings, whose: Labels.newClassName)
        HStack(spacing: Look.space4) {
          step(1, Labels.chooseCourses, draft.step)
          step(2, Labels.nameYourClass, draft.step)
          Spacer(minLength: 0)
        }
        .padding(.horizontal, Look.space8)
        .padding(.top, Look.space6)
        HStack(alignment: .top, spacing: Look.space4) {
          ScrollView {
            VStack(spacing: Look.space4) {
              if draft.step == 1 { courses(draft, now) } else { NameClass(model: model, draft: draft, now: now) }
              if isNarrow { yourClass(draft, now) }
            }
            // Its card's shadow is not cut off.
            .padding(.bottom, 3)
            .onGeometryChange(for: CGFloat.self, of: \.size.height) { tall = $0 }
          }
          .frame(maxHeight: tall)
          // Each step opens at its top.
          .id(draft.step)
          if !isNarrow { yourClass(draft, now).frame(width: 280) }
        }
        .padding(.horizontal, Look.space8)
        .padding(.top, Look.space4)
        // Under what is there, and at the window's foot once that is long.
        foot(draft, now)
        Spacer(minLength: 0)
      } else {
        ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
      }
    }
    .foregroundStyle(Look.text)
    // The room there is, not what is in it.
    .frame(minWidth: 0, maxWidth: .infinity, alignment: .leading)
    .onGeometryChange(for: CGFloat.self, of: \.size.width) { width = $0 }
    .reads(model.asked) { try await model.read() }
    .modifier(SettingsTalks(talk: talk))
  }

  private func step(_ number: Int, _ name: String, _ on: Int) -> some View {
    let isOn = number == on
    return HStack(spacing: Look.space2) {
      Text(number < on ? "✓" : "\(number)")
        .font(.system(size: Look.textXs, weight: .bold))
        .foregroundStyle(isOn ? Look.onFill : Look.text2)
        .frame(width: 22, height: 22)
        .background(isOn ? Look.activeFill : .clear, in: .circle)
        .overlay { Circle().strokeBorder(isOn ? Look.activeFill : Look.text2) }
      Text(name)
        .font(.system(size: Look.textBase, weight: isOn ? .semibold : .medium))
        .foregroundStyle(isOn ? Look.link : Look.text2)
    }
    .accessibilityElement(children: .combine)
    .accessibilityAddTraits(number == on ? .isSelected : [])
  }

  private func courses(_ draft: Rules.NewClassDraft, _ now: Rules.NewClassNow) -> some View {
    let grade = Binding {
      draft.grade
    } set: { grade in
      model.change { try await $0.pickGrade($1, grade: grade) }
    }
    let picked = Binding {
      model.draft?.courses ?? []
    } set: { courses in
      if var next = model.draft {
        next.courses = courses
        model.set(next)
      }
    }
    return SettingsCard(title: Labels.whatDoYouTeach) {
      Hint(draft.grade.isEmpty ? Labels.pickGrade : Labels.tickEvery)
      ForEach(now.pairings, id: \.name) { pairing in
        CourseRow(name: pairing.name, says: pairing.says, isOn: pairing.isOn) {
          model.change { try await $0.pressPairing($1, name: pairing.name) }
        }
      }
      CoursePicker(desk: model.desk, grade: grade, picked: picked, says: $says)
      Button(Labels.makeYourOwn) { model.change { try await $0.makeOwn($1) } }.buttonStyle(.blueWords)
    }
  }

  /// The class as it is made.
  private func yourClass(_ draft: Rules.NewClassDraft, _ now: Rules.NewClassNow) -> some View {
    let name = now.name.trimmingCharacters(in: .whitespaces)
    return SettingsCard(title: Labels.yourClass) {
      VStack(alignment: .leading, spacing: 0) {
        Text(name.isEmpty ? Labels.newClassName : name).font(.system(size: Look.textBase, weight: .bold))
        Hint(now.about)
        ForEach(now.courses, id: \.key) { course in
          HStack(alignment: .firstTextBaseline) {
            VStack(alignment: .leading, spacing: 1) {
              Text(course.name).bold()
              Hint(course.says)
            }
            Spacer(minLength: 0)
            if draft.step == 1 {
              Button("\(Labels.takeOut) \(course.name)", systemImage: "xmark") {
                guard var next = model.draft else { return }
                next.courses.removeAll { $0 == course.key }
                model.set(next)
              }
              .labelStyle(.iconOnly).buttonStyle(.quiet)
            }
          }
          .padding(.vertical, Look.space2)
          .overlay(alignment: .top) { Look.dividerSubtle.frame(height: 1) }
        }
      }
      .frame(maxWidth: .infinity, minHeight: 126, alignment: .topLeading)
      .padding(Look.space3)
      // The thick frame of a small screen.
      .padding(12)
      .overlay { RoundedRectangle(cornerRadius: Look.radiusXl).strokeBorder(Look.bgSecondary, lineWidth: 12) }
      if !now.shares.isEmpty { Hint(now.shares) }
    }
  }

  private func foot(_ draft: Rules.NewClassDraft, _ now: Rules.NewClassNow) -> some View {
    HStack(spacing: Look.space2) {
      Button(Labels.cancel) { Task { await model.cancel() } }
      Spacer(minLength: 0)
      if draft.step == 1 {
        Button(Labels.next) { go(2) }.buttonStyle(.main).disabled(draft.courses.isEmpty)
      } else {
        Button(Labels.back) { go(1) }
        Button(model.isMaking ? Labels.creating : Labels.createClass) { Task { await model.create() } }
          .buttonStyle(.main)
          .disabled(model.isMaking || !now.canCreate)
      }
    }
    .padding(.vertical, Look.space3)
    .padding(.horizontal, Look.space4)
    .background(Look.surface, in: .rect(cornerRadius: Look.radius))
    .shadow(color: .black.opacity(0.08), radius: 6, y: 4)
    .padding(.horizontal, Look.space8)
    .padding(.vertical, Look.space4)
  }

  private func go(_ step: Int) {
    guard var next = model.draft else { return }
    next.step = step
    model.set(next)
  }
}
