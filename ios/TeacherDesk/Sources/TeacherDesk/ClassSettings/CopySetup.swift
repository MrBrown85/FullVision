import Observation
import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsLabels

/// Where Copy Grading Setup opens. `only`: with one part switched on.
struct CopyStart: Identifiable {
  enum Way: Hashable { case to, from }
  let id = UUID()
  let way: Way
  let only: Door.SetupPart?
  let classes: [Door.ClassToCopy]
}

/// Which classes and what, then every change it would make, before any is made
/// (features/class-settings/web/CopySetup.tsx).
@MainActor @Observable
final class CopySetupModel {
  let desk: Desk
  let classId: Door.ClassId
  let start: CopyStart
  let talk: SettingsTalk
  var way: CopyStart.Way
  var into: Set<Door.ClassId> = []
  var source: Door.ClassId
  var chosen: Set<Door.SetupPart> = []
  private(set) var name = ""
  private(set) var parts: [Rules.PartLine] = []
  /// Each class's markers, for its picture.
  private(set) var rulers: [Door.ClassId: Rules.RulerNow] = [:]
  private(set) var plans: [Rules.CopyPlan]?
  private(set) var fromName = ""
  private(set) var says: [Door.ClassId: [String]] = [:]
  private(set) var scales: [Door.ClassId: (now: Rules.RulerNow, after: Rules.RulerNow)] = [:]
  private(set) var isAnswered = false
  private(set) var isBusy = false

  init(_ desk: Desk, _ classId: Door.ClassId, _ start: CopyStart, _ talk: SettingsTalk) {
    (self.desk, self.classId, self.start, self.talk) = (desk, classId, start, talk)
    (way, source) = (start.way, start.classes.first?.id ?? classId)
  }

  private var rules: Rules { desk.door.rules }
  var from: Door.ClassId { way == .to ? classId : source }
  private var to: [Door.ClassId] { way == .to ? start.classes.map(\.id).filter(into.contains) : [classId] }
  var canReview: Bool { !isBusy && !to.isEmpty && !chosen.isEmpty }
  var changing: [Rules.CopyPlan] { (plans ?? []).filter { !$0.changes.isEmpty } }

  func open() async {
    if chosen.isEmpty {
      if let only = start.only { chosen = [only] } else { chosen = Set((try? await rules.partsAtFirst()) ?? []) }
    }
    name = (try? await desk.door.readClassDetails(classId))??.name ?? ""
    await draw(classId)
    for each in start.classes {
      _ = try? await desk.door.readForCopy(each.id)
      await draw(each.id)
    }
    await readParts()
  }

  func readParts() async {
    let from = from
    if let lines = try? await rules.partLines(from), from == self.from { parts = lines }
  }

  private func draw(_ id: Door.ClassId) async {
    guard let scale = try? await desk.door.readSetupToCopy(id).scale else { return }
    rulers[id] = try? await rules.readRuler(scale, saved: scale)
  }

  /// Every class is read before its changes are worked out. True when there is nothing to look at: the box closes.
  func review() async -> Bool {
    isBusy = true
    defer { isBusy = false }
    for id in [from] + to where id != classId {
      guard (try? await desk.door.readForCopy(id)) == true else {
        talk.say(Labels.notReadToCopy)
        return false
      }
    }
    var planned: [Rules.CopyPlan] = []
    let picked = parts.filter { chosen.contains($0.id) }.map(\.id)
    for id in to {
      guard let plan = try? await rules.planCopy(from, toId: id, parts: picked) else { return false }
      planned.append(plan)
    }
    guard planned.contains(where: { !$0.changes.isEmpty }) else {
      let note = planned.first?.note ?? ""
      let already = try? await rules.alreadySaid(planned)
      talk.say(note.isEmpty ? already ?? "" : note)
      return true
    }
    fromName = way == .to ? name : start.classes.first { $0.id == source }?.name ?? ""
    await show(planned)
    return false
  }

  private func show(_ planned: [Rules.CopyPlan]) async {
    for plan in planned where !plan.changes.isEmpty {
      says[plan.classId] = (try? await rules.copySays(plan)) ?? []
      if let both = plan.scales, let now = try? await rules.readRuler(both.now, saved: both.now),
        let after = try? await rules.readRuler(both.after, saved: both.after)
      {
        scales[plan.classId] = (now, after)
      }
    }
    isAnswered = (try? await rules.isAnswered(planned)) ?? false
    plans = planned
  }

  /// Where the work of a category that goes, or work in none, will be.
  func choose(_ plan: Rules.CopyPlan, _ work: Rules.WorkToMove, _ to: String) {
    Task {
      guard var plans, let at = plans.firstIndex(where: { $0.classId == plan.classId }),
        let next = try? await rules.chooseMove(plans[at], from: work.from, to: to)
      else { return }
      plans[at] = next
      await show(plans)
    }
  }

  func copy() async {
    let copying = changing
    for plan in copying {
      if let copy = try? await rules.copyOf(plan) { _ = try? await desk.door.copySetup(copy) }
    }
    talk.say((try? await rules.copiedSaid(copying)) ?? "")
  }
}

struct CopySetupSheet: View {
  @State var model: CopySetupModel
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space4) {
      let title = model.start.only == .categories ? Labels.copyCategoriesTitle : Labels.copySetupTitle
      Text(model.plans == nil ? title : Labels.checkCopy)
        .font(.system(size: Look.textXl, weight: .bold))
        .accessibilityAddTraits(.isHeader)
      ScrollView {
        if let plans = model.plans { CopyReview(model: model, plans: plans) } else { CopyChoices(model: model) }
      }
      foot
    }
    .font(.system(size: Look.textBase))
    .padding(Look.space5)
    .frame(width: 720, height: 620)
    .task { await model.open() }
  }

  private var foot: some View {
    HStack {
      Spacer()
      let isReviewed = model.plans != nil
      Button(isReviewed ? Labels.dontCopy : Labels.cancel, role: .cancel) { dismiss() }
        .keyboardShortcut(.cancelAction)
      if isReviewed {
        let count = model.changing.count
        Button(count == 1 ? Labels.copyOne : "Copy to \(count) Classes") {
          dismiss()
          Task { await model.copy() }
        }
        .keyboardShortcut(.defaultAction)
        .disabled(!model.isAnswered)
      } else {
        Button(Labels.reviewChanges) { Task { if await model.review() { dismiss() } } }
          .keyboardShortcut(.defaultAction)
          .disabled(!model.canReview)
      }
    }
  }
}

/// Which classes, and what of the setup.
private struct CopyChoices: View {
  @Bindable var model: CopySetupModel

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      Picker(Labels.direction, selection: $model.way) {
        Text(Labels.copyToOthers).tag(CopyStart.Way.to)
        Text(Labels.importFrom).tag(CopyStart.Way.from)
      }
      .pickerStyle(.segmented)
      .labelsHidden()
      .fixedSize()
      Text(model.way == .to ? "Copy \(model.name)’s Setup Into" : "Import Into \(model.name) From").fontWeight(.medium)
      if model.way == .to {
        ForEach(model.start.classes) { each in
          line(each.name, ruler: model.rulers[each.id]) { Toggle(each.name, isOn: has(\.into, each.id)) }
        }
      } else {
        Picker(Labels.importFrom, selection: $model.source) {
          ForEach(model.start.classes) { each in
            HStack {
              Text(each.name)
              if let ruler = model.rulers[each.id] { ScalePicture(ruler: ruler) }
            }
            .tag(each.id)
          }
        }
        .pickerStyle(.radioGroup)
        .labelsHidden()
      }
      Text(Labels.whatToCopy).fontWeight(.medium)
      ForEach(model.parts) { part in
        line(part.name, value: part.value, ruler: part.id == .gradingScale ? model.rulers[model.from] : nil) {
          Toggle(part.name, isOn: part.isOff ? .constant(false) : has(\.chosen, part.id)).disabled(part.isOff)
        }
      }
    }
    .toggleStyle(.switch)
    .frame(maxWidth: .infinity, alignment: .leading)
    .onChange(of: model.from) { Task { await model.readParts() } }
  }

  private func has<T: Hashable>(_ all: ReferenceWritableKeyPath<CopySetupModel, Set<T>>, _ one: T) -> Binding<Bool> {
    Binding {
      model[keyPath: all].contains(one)
    } set: {
      if $0 { model[keyPath: all].insert(one) } else { model[keyPath: all].remove(one) }
    }
  }

  private func line(_ name: String, value: String = "", ruler: Rules.RulerNow?, @ViewBuilder _ control: () -> some View)
    -> some View
  {
    HStack(spacing: Look.space3) {
      VStack(alignment: .leading, spacing: 1) {
        Text(name).bold()
        if !value.isEmpty { Hint(value) }
      }
      Spacer(minLength: 0)
      if let ruler { ScalePicture(ruler: ruler) }
      control().labelsHidden()
    }
    .padding(.horizontal, Look.space3)
    .padding(.vertical, Look.space2)
    .overlay { RoundedRectangle(cornerRadius: Look.radiusSm).strokeBorder(Look.dividerSubtle) }
  }
}

/// Every change the copy would make to each class. Work with no category waits for an answer
/// (features/class-settings/web/CopyReview.tsx).
private struct CopyReview: View {
  let model: CopySetupModel
  let plans: [Rules.CopyPlan]

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space4) {
      Hint("From \(model.fromName). \(Labels.followSetup)")
      ForEach(plans, id: \.classId) { plan($0) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private func plan(_ plan: Rules.CopyPlan) -> some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      HStack {
        Text(plan.name).bold()
        Spacer(minLength: 0)
        if let scales = model.scales[plan.classId] {
          ScalePicture(ruler: scales.now)
          Text("→").accessibilityHidden(true)
          ScalePicture(ruler: scales.after)
        }
      }
      if plan.changes.isEmpty { Hint(Labels.alreadySame) }
      ForEach(plan.changes, id: \.part) { change in
        Text(change.name).fontWeight(.medium)
        ForEach(change.lines, id: \.self) { Text("• \($0)") }
      }
      ForEach(plan.work, id: \.self) { work in whereTo(plan, work) }
      if let says = model.says[plan.classId], !says.isEmpty { Notice { ForEach(says, id: \.self) { Text($0) } } }
      if !plan.changes.isEmpty, !plan.same.isEmpty { Hint(plan.same) }
      if !plan.note.isEmpty { Hint(plan.note) }
    }
    .padding(Look.space3)
    .frame(maxWidth: .infinity, alignment: .leading)
    .overlay { RoundedRectangle(cornerRadius: Look.radiusSm).strokeBorder(Look.dividerMedium) }
  }

  private func whereTo(_ plan: Rules.CopyPlan, _ work: Rules.WorkToMove) -> some View {
    Picker(
      work.says,
      selection: Binding {
        work.to
      } set: {
        model.choose(plan, work, $0)
      }
    ) {
      if work.to.isEmpty { Text(Labels.chooseCategory).tag("") }
      ForEach(plan.categories) { Text($0.name).tag($0.id.rawValue) }
      if work.from == nil { Text(Labels.leaveUncategorized).tag("none") }
    }
    .fixedSize()
  }
}

/// A class's markers at a glance. The class's name is beside it.
private struct ScalePicture: View {
  let ruler: Rules.RulerNow

  var body: some View {
    Canvas { context, size in
      for band in ruler.bands {
        let across = CGRect(
          x: size.width * band.from / 100, y: 0, width: size.width * (band.to - band.from) / 100, height: size.height)
        context.fill(Path(across), with: .color(ScaleLook.fill(band.level)))
      }
      for grip in ruler.grips where !grip.isStart {
        context.fill(
          Path(CGRect(x: size.width * grip.percent / 100 - 0.5, y: 0, width: 1, height: size.height)),
          with: .color(Look.text2))
      }
    }
    .frame(width: 140, height: 14)
    .clipShape(.rect(cornerRadius: 3))
    .accessibilityHidden(true)
  }
}
