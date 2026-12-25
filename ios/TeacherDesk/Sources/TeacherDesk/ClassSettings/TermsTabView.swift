import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsLabels

/// Reporting Terms: the class's dates as tiles, or the rows open to change (features/class-settings/web/TermsTab.tsx).
struct TermsTabView: View {
  let model: TermsModel

  var body: some View {
    ScrollView {
      if let tab = model.tab, let draft = model.draft, let from = model.from, !tab.isWaiting {
        let fields = TermsFields(tab: tab, draft: draft, from: from, change: model.change, pick: model.pick)
        SettingsCard(title: tab.isOwn ? Labels.yourOwnDates : Labels.reportingTerms) {
          Group {
            Hint(tab.isOwn ? Labels.aboutOwnDates : tab.tiles.isEmpty ? Labels.aboutTerms : Labels.aboutTiles)
            fields.top
            if tab.tiles.isEmpty {
              fields.rows
              foot(tab, draft)
            } else {
              tiles(tab)
            }
          }
          .disabled(!tab.canChange || model.isSaving)
          if !model.said.isEmpty { Notice { ForEach(model.said, id: \.self) { Text($0) } } }
        }
        .frame(maxWidth: 900)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.bottom, Look.space5)
      } else {
        ProgressView().frame(maxWidth: .infinity).padding(Look.space12)
      }
    }
    .reads(model.asked) { try await model.read() }
    .onDisappear { model.left() }
  }

  @ViewBuilder private func tiles(_ tab: Rules.TermsTab) -> some View {
    LazyVGrid(columns: [GridItem(.adaptive(minimum: 160), spacing: Look.space3)], spacing: Look.space3) {
      ForEach(tab.tiles, id: \.self) { tile in
        VStack(alignment: .leading, spacing: 2) {
          Text(tile.name).font(.system(size: Look.textMd, weight: .semibold))
          Hint(tile.dates)
          if !tile.report.isEmpty { Hint(tile.report) }
        }
        .padding(.horizontal, 14)
        .padding(.vertical, Look.space3)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .overlay { RoundedRectangle(cornerRadius: Look.radiusSm).strokeBorder(Look.dividerSubtle) }
        .accessibilityElement(children: .combine)
      }
    }
    HStack {
      Hint(tab.foot)
      Spacer(minLength: Look.space3)
      Button(Labels.editDates) { model.change { try await $0.editTerms($1) } }.buttonStyle(.tinted)
    }
  }

  private func foot(_ tab: Rules.TermsTab, _ draft: Rules.TermsDraft) -> some View {
    HStack(spacing: Look.space3) {
      AddTerm(tab: tab, change: model.change)
      Hint(tab.foot)
      Spacer(minLength: 0)
      if tab.canCancel { Button(Labels.cancel) { model.cancel() } }
      Button(Labels.saveTerms) {
        // A day still being typed is taken first.
        NSApp.keyWindow?.makeFirstResponder(nil)
        Task {
          try? await Task.sleep(for: .milliseconds(50))
          await model.save()
        }
      }
      .buttonStyle(.main)
      .disabled(!tab.canSave)
    }
  }
}

struct AddTerm: View {
  let tab: Rules.TermsTab
  let change: TermsFields.Change

  var body: some View {
    if tab.canAdd { Button(Labels.addTerm) { change { try await $0.addTerm($1) } }.buttonStyle(.blueWords) }
  }
}

/// What New Class and the tab both have: where the dates come from, and a row for each term.
@MainActor
struct TermsFields {
  typealias Change = (@escaping @MainActor (Rules, Rules.TermsDraft) async throws -> Rules.TermsDraft) -> Void

  let tab: Rules.TermsTab
  let draft: Rules.TermsDraft
  let from: Rules.TermsFrom
  let change: Change
  let pick: (String) -> Void

  @ViewBuilder var top: some View {
    if tab.isOwn { startWith }
    if !tab.parts.isEmpty { yearPart }
    if let dates = tab.from { datesFrom(dates) }
  }

  private var startWith: some View {
    HStack(spacing: Look.space2) {
      Text(Labels.startWith).fontWeight(.semibold)
      ForEach(tab.startWith) { start in
        PressChip(name: start.name, isOn: draft.start == start.id) {
          change { [from] in try await $0.startTermsWith($1, start: start.id, from: from) }
        }
      }
    }
  }

  private var yearPart: some View {
    HStack(spacing: Look.space3) {
      Text(Labels.thisClassRuns).fontWeight(.semibold)
      Segments(
        Labels.thisClassRuns,
        selection: Binding {
          draft.part
        } set: { part in
          change { [from] in try await $0.chooseYearPart($1, part: part, today: from.today) }
        }
      ) { ForEach(tab.parts) { Text($0.name).tag($0.id) } }
      .labelsHidden()
      .fixedSize()
      Hint(tab.partHint)
    }
  }

  private func datesFrom(_ dates: Rules.DatesFrom) -> some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      Wrapping(across: Look.space2, down: Look.space2) {
        Text(Labels.datesFrom).fontWeight(.semibold).frame(height: Look.controlH)
        HousePicker(
          Labels.datesFrom,
          selection: Binding {
            dates.chosen
          } set: {
            pick($0)
          }
        ) {
          if dates.chosen.isEmpty { Text(dates.placeholder).tag("") }
          ForEach(dates.groups, id: \.name) { group in
            Section(group.name) { ForEach(group.choices) { Text($0.name).tag($0.id) } }
          }
        }
        .labelsHidden()
        .frame(maxWidth: 340)
        if !dates.use.isEmpty {
          Button(dates.use) { change { [from] in try await $0.useDates($1, today: from.today) } }
            .buttonStyle(.tinted)
        }
        Button(Labels.createNew) { change { [from] in try await $0.newTerms($1, from: from) } }
      }
      if !dates.preview.isEmpty { Hint(dates.preview) }
      if !dates.hint.isEmpty { Hint(dates.hint) }
    }
  }

  @ViewBuilder var rows: some View {
    VStack(spacing: 2) {
      ForEach(Array(draft.terms.enumerated()), id: \.offset) { at, term in
        TermRow(at: at, term: term, problem: tab.problem.flatMap { Int($0.at) == at ? $0 : nil }, change: change)
      }
    }
    if let strip = tab.strip { TermsStrip(strip: strip) }
    ForEach(tab.kept, id: \.self) { line in Notice { Text(line) } }
    if !tab.also.isEmpty {
      VStack(alignment: .leading, spacing: Look.space2) {
        Divider()
        Wrapping(across: Look.space2, down: Look.space2) {
          Text(Labels.alsoUseIn).fontWeight(.semibold).frame(height: 26)
          ForEach(tab.also, id: \.classId) { also in
            PressChip(name: also.name, isOn: also.isOn) {
              change { try await $0.pressAlso($1, classId: also.classId) }
            }
          }
        }
        if !tab.alsoHint.isEmpty { Hint(tab.alsoHint) }
      }
    }
  }
}

/// A term to type. What is wrong with it is said under it.
private struct TermRow: View {
  let at: Int
  let term: Door.TermDates
  let problem: Rules.TermProblem?
  let change: TermsFields.Change
  /// The name as it is typed, which the draft follows.
  @State private var name: String?
  @FocusState private var isNaming: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      HStack(spacing: Look.space3) {
        TextField(
          Labels.termName,
          text: Binding {
            name ?? term.name
          } set: {
            guard isNaming else { return }
            name = $0
            type(.name, $0)
          }, prompt: Text(Labels.termName)
        )
        .labelsHidden()
        .textFieldStyle(.house)
        .focused($isNaming)
        .onChange(of: isNaming) { _, isIn in if !isIn { name = nil } }
        DayBox(name: Labels.startDate, day: term.starts) { type(.starts, $0) }
        DayBox(name: Labels.endDate, day: term.ends, addsOn: term.starts) { type(.ends, $0) }
        Button(Labels.removeTerm, systemImage: "xmark") {
          let row = Double(at)
          change { try await $0.removeTerm($1, at: row) }
        }
        .labelStyle(.iconOnly)
        .buttonStyle(.quiet)
        .help(Labels.removeTerm)
      }
      if let problem { Text(problem.says).font(.system(size: Look.textSm)).foregroundStyle(Look.score1Text) }
    }
    .padding(.horizontal, Look.space2)
    .padding(.vertical, Look.space1)
    .background(problem == nil ? .clear : Look.priorityLight, in: .rect(cornerRadius: Look.radiusSm))
    .spoken(problem?.says)
  }

  private func type(_ field: Rules.TermField, _ typed: String) {
    let row = Double(at)
    change { try await $0.typeTerm($1, at: row, field: field, typed: typed) }
  }
}

/// The terms across the school year, an overlap in red.
private struct TermsStrip: View {
  let strip: Rules.TermStrip
  @State private var width: CGFloat = 0

  var body: some View {
    ZStack(alignment: .topLeading) {
      RoundedRectangle(cornerRadius: 6).fill(Look.bgSecondary).frame(height: 26)
      ForEach(strip.terms, id: \.self) { term in
        Text(term.name)
          .font(.system(size: Look.textXs, weight: .semibold))
          .lineLimit(1)
          .padding(.horizontal, 6)
          .frame(width: max(0, x(term.width)), height: 20, alignment: .leading)
          .background(Look.activeLight, in: .rect(cornerRadius: 4))
          .overlay { RoundedRectangle(cornerRadius: 4).strokeBorder(Look.active) }
          .help(term.title)
          .offset(x: x(term.left), y: 3)
      }
      ForEach(strip.overlaps, id: \.self) { part in
        Rectangle().fill(Look.danger.opacity(0.5)).frame(width: x(part.width), height: 26).offset(x: x(part.left))
      }
      ForEach(strip.months, id: \.name) { month in
        Text(month.name)
          .font(.system(size: Look.textXs)).foregroundStyle(Look.text2).fixedSize().offset(x: x(month.left), y: 28)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .frame(height: 44, alignment: .top)
    // The room there is, not what is in it.
    .frame(minWidth: 0, maxWidth: .infinity, alignment: .leading)
    .onGeometryChange(for: CGFloat.self, of: \.size.width) { width = $0 }
    .accessibilityHidden(true)
  }

  private func x(_ percent: Double) -> CGFloat { width * percent / 100 }
}
