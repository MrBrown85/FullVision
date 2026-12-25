import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsLabels
private typealias Import = Rules.ClassSettingsImportLabels

/// A class list before it is saved: how it was read, what in it needs a look, and what it will change
/// (features/class-settings/web/ImportReview.tsx).
struct ImportReview: View {
  let model: ImportReviewModel
  let list: ClassListFile
  let done: (Rules.ImportDone) -> Void
  @Environment(Desk.self) private var desk
  @FocusState private var focus: ImportReviewModel.Box?
  @FocusState private var isOnSave: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      if let shown = model.shown {
        ScrollView {
          VStack(alignment: .leading, spacing: Look.space4) {
            top(shown)
            if shown.isChecking { ImportColumns(model: model, shown: shown) }
            ImportWho(model: model, shown: shown)
            ImportTroubles(model: model, shown: shown, focus: $focus) { toButton { isOnSave = true } }
            if !shown.isFirst {
              ImportGroups(model: model, shown: shown)
            } else if !shown.isChecking {
              ImportNewList(model: model, shown: shown)
            }
          }
          .padding(Look.space5)
          .frame(maxWidth: .infinity, alignment: .leading)
        }
        Divider()
        foot(shown.foot).padding(.horizontal, Look.space5).padding(.vertical, Look.space3)
      } else {
        ProgressView().frame(maxWidth: .infinity, minHeight: 160)
      }
    }
    .font(.system(size: Look.textBase))
    .modifier(Paper())
    .disabled(model.isSaving)
    .task(id: desk.version) { await model.read() }
    .onChange(of: focus) { left, _ in
      if let left { model.leave(left, was: typed(left)) }
    }
    .spoken(model.shown?.title)
  }

  private func typed(_ box: ImportReviewModel.Box) -> String {
    model.shown?.troubles.first { $0.line == box.line && $0.fix == box.what }?.typed ?? ""
  }

  private func top(_ shown: Rules.ImportNow) -> some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      HStack {
        Text(shown.title).font(.system(size: Look.textLg, weight: .semibold)).accessibilityAddTraits(.isHeader)
        Spacer(minLength: 0)
        Button(Labels.differentFile) { list.isChoosing = true }.buttonStyle(.link)
      }
      if !shown.lead.isEmpty { Text(shown.lead).bold() }
      Text("\(shown.isFirst && !shown.isChecking ? "From " : "")\(Text(model.fileName).bold())\(shown.aboutFile)")
        .foregroundStyle(Look.text2)
      if !shown.aboutColumns.isEmpty {
        HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
          Text(shown.aboutColumns)
          Button(Import.changeKept) { model.check() }.buttonStyle(.link)
        }
        .padding(.horizontal, Look.space3)
        .padding(.vertical, Look.space2)
        .background(Look.noticeBg, in: .rect(cornerRadius: Look.radiusSm))
      }
    }
    .fixedSize(horizontal: false, vertical: true)
  }

  private func foot(_ foot: Rules.FootSaid) -> some View {
    HStack(spacing: Look.space3) {
      Text("\(Text(foot.main).bold()) \(foot.more)").fixedSize(horizontal: false, vertical: true)
      Spacer(minLength: 0)
      Button(Labels.cancel) { list.cancel() }
      Button(foot.button) { Task { if let saved = await model.save() { done(saved) } } }
        .buttonStyle(.borderedProminent)
        .focused($isOnSave)
        .disabled(!foot.mayGo)
    }
  }
}

/// The file's columns, each with what FullVision takes it for over its first rows (web/ImportColumns.tsx).
private struct ImportColumns: View {
  let model: ImportReviewModel
  let shown: Rules.ImportNow

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      Wrapping(across: Look.space4, down: Look.space1) {
        ForEach(shown.needs, id: \.name) { need in
          Text("\(Text((need.isMet ? "✓ " : "") + need.name).bold()) \(need.says)")
            .foregroundStyle(need.isMet ? Look.text2 : Look.noticeText)
        }
      }
      ScrollView(.horizontal) {
        HStack(alignment: .top, spacing: Look.space2) {
          ForEach(Array(shown.columns.enumerated()), id: \.offset) { at, column in card(column, at) }
        }
        .padding(.bottom, Look.space2)
      }
      if !shown.moreRows.isEmpty { Text(shown.moreRows).foregroundStyle(Look.text2) }
    }
  }

  /// What it can hold, in groups. One another column holds already says so, and the two swap.
  private func choices(_ column: Rules.ImportColumnNow, _ at: Int) -> some View {
    Menu(column.choice) {
      ForEach(column.groups, id: \.name) { group in
        Section(group.name) {
          ForEach(group.fields) { field in
            Button {
              model.read(at, as: field.id)
            } label: {
              Text(field.name)
              Text(field.note)
            }
          }
        }
      }
      Section(Import.leaveOut) {
        Button {
          model.read(at, as: "")
        } label: {
          Text(Import.dontImport)
          Text(Import.aboutLeaveOut)
        }
      }
    }
    .fixedSize()
    .accessibilityLabel("What \(column.heading) holds: \(column.choice)")
  }

  private func card(_ column: Rules.ImportColumnNow, _ at: Int) -> some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      Text(column.heading).bold().lineLimit(1)
      choices(column, at)
      if !column.tag.isEmpty {
        Chip(
          words: column.tag, ink: column.isGuess ? Look.noticeText : Look.text2,
          fill: column.isGuess ? Look.noticeBg : Look.segTrack)
      }
      Group {
        if !column.note.isEmpty { Text(column.note).foregroundStyle(Look.text2) }
        if column.asksOrder {
          Text(Import.whichFirst)
          HStack {
            Button(Import.month) { model.order(at, .month) }
            Button(Import.day) { model.order(at, .day) }
          }
          .controlSize(.small)
        }
        if !column.problem.isEmpty { Text(column.problem).foregroundStyle(Look.danger) }
        if column.mayBeDesignations {
          Button(Import.asDesignations) { model.read(at, as: "designations") }.buttonStyle(.link)
        }
      }
      .font(.system(size: Look.textSm))
      .fixedSize(horizontal: false, vertical: true)
      Divider()
      ForEach(Array(column.cells.enumerated()), id: \.offset) { _, cell in
        Text(cell.isEmpty ? " " : cell).lineLimit(1).font(.system(size: Look.textSm))
      }
    }
    .padding(Look.space3)
    .frame(width: 190, alignment: .topLeading)
    .opacity(column.isOut ? 0.7 : 1)
    .overlay { RoundedRectangle(cornerRadius: Look.radiusSm).strokeBorder(Look.border) }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(column.heading)
  }
}

/// The rows that need a look, each with what will happen and a box to fix it. Nothing here stops the import
/// (web/ImportTroubles.tsx). Return goes to the next box.
private struct ImportTroubles: View {
  let model: ImportReviewModel
  let shown: Rules.ImportNow
  let focus: FocusState<ImportReviewModel.Box?>.Binding
  /// Return in the last box.
  let toSave: () -> Void

  private var boxes: [ImportReviewModel.Box] {
    shown.troubles.compactMap { each in each.fix.map { .init(line: each.line, what: $0) } }
  }

  var body: some View {
    if !shown.look.isEmpty {
      VStack(alignment: .leading, spacing: Look.space2) {
        Text(shown.look).bold().accessibilityAddTraits(.isHeader)
        Text(Import.nothingStops).foregroundStyle(Look.text2)
        ForEach(shown.troubles, id: \.key) { row($0) }
      }
    }
  }

  private func row(_ each: Rules.ImportTrouble) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: Look.space3) {
      Text("Row \(Int(each.line))").foregroundStyle(Look.text2).frame(width: 56, alignment: .leading)
      Text(each.name).bold().frame(width: 150, alignment: .leading)
      Text("\(each.says) \(Text(each.after).foregroundStyle(Look.text2))")
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
      if let what = each.fix {
        let box = ImportReviewModel.Box(line: each.line, what: what)
        TextField(
          label(what),
          text: Binding {
            model.typed[box] ?? each.typed
          } set: {
            model.typed[box] = $0
          }, prompt: Text(like(what))
        )
        .textFieldStyle(.roundedBorder)
        .frame(width: 180)
        .focused(focus, equals: box)
        .onSubmit {
          let next = boxes.firstIndex(of: box).map { $0 + 1 } ?? 0
          focus.wrappedValue = boxes.indices.contains(next) ? boxes[next] : nil
          if !boxes.indices.contains(next) { toSave() }
        }
        .accessibilityLabel("\(label(what)), row \(Int(each.line))")
      }
    }
    .padding(.vertical, Look.space1)
  }

  private func label(_ what: Rules.FixKind) -> String {
    switch what {
    case .name: Import.typeName
    case .born: Import.birthday
    case .number: Import.number
    case .pronouns: Import.pronouns
    }
  }

  private func like(_ what: Rules.FixKind) -> String {
    switch what {
    case .name: Import.likeName
    case .born: Import.likeBirthday
    case .number: Import.theirNumber
    case .pronouns: ""
    }
  }
}
