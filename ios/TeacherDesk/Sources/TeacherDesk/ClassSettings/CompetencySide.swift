import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsLabels

/// Beside the list: the curriculum it is linked to, How Folders Count, and the class's courses
/// (features/class-settings/web/CompetencySide.tsx).
struct CompetencySide: View {
  let model: CompetenciesModel
  let now: Rules.MapNow
  let focus: FocusState<CompetenciesModel.Box?>.Binding

  var body: some View {
    VStack(spacing: Look.space4) {
      SettingsCard(title: Labels.curriculumLink) {
        ForEach(now.courses, id: \.key) { Text("\(Text($0.key).bold()) \($0.name)") }
        if now.courses.isEmpty { Hint(Labels.notLinked) }
        Button(now.courses.isEmpty ? Labels.linkFirst : Labels.relink) { model.doing = .relink }
        if !now.courses.isEmpty { Hint(Labels.aboutRelink) }
      }
      if !now.counts.isEmpty { folders }
      SettingsCard(title: Labels.subjects) {
        ForEach(now.map.subjects.filter { !$0.isGone }) { subject in
          HStack(spacing: Look.space2) {
            Circle().fill(Look.colour(subject.colour)).frame(width: 12, height: 12).accessibilityHidden(true)
            SavedField(
              model: model, box: .subject(subject.id), name: Labels.subjectName, saved: subject.name, focus: focus)
            Button("\(Labels.deleteSubject): \(subject.name)", systemImage: "xmark") { model.drop(subject.id) }
              .labelStyle(.iconOnly).buttonStyle(.borderless).help(Labels.deleteSubject)
          }
        }
        Button(Labels.addSubject) { model.addSubject() }.buttonStyle(.link)
      }
    }
  }

  private var folders: some View {
    SettingsCard(title: Labels.howFoldersCount) {
      Hint(Labels.aboutFolders)
      ForEach(now.counts, id: \.folder.id) { count in
        HStack {
          VStack(alignment: .leading, spacing: 1) {
            Text(count.folder.name)
            Hint(count.says)
          }
          Spacer(minLength: 0)
          Picker(
            "\(Labels.howFoldersCount): \(count.folder.name)",
            selection: Binding {
              count.isOne
            } set: {
              guard $0 != count.isOne else { return }
              model.press(CompetenciesModel.act(.folderCounts, folder: count.folder.id, isOne: $0))
            }
          ) {
            Text(Labels.asOne).tag(true)
            Text(Labels.each).tag(false)
          }
          .pickerStyle(.segmented)
          .labelsHidden()
          .fixedSize()
        }
      }
      Hint(now.countsSay)
    }
  }
}

/// The list as tick boxes, to move or remove several at once (features/class-settings/web/SelectCompetencies.tsx).
struct SelectCompetencies: View {
  let model: CompetenciesModel
  let now: Rules.MapNow

  var body: some View {
    let all = now.map.competencies
    let chosen = all.map(\.id).filter(model.ticked.contains)
    VStack(alignment: .leading, spacing: Look.space2) {
      HStack(spacing: Look.space2) {
        Text("\(chosen.count) \(Labels.selected)").bold()
        Button(Labels.selectAll) { model.ticked = Set(all.map(\.id)) }.buttonStyle(.link)
        Spacer(minLength: 0)
        if !now.map.folders.isEmpty {
          Menu(Labels.moveToFolder) {
            ForEach(now.map.folders) { folder in Button(folder.name) { move(chosen, folder.id) } }
            Button(Labels.ungrouped) { move(chosen, nil) }
          }
          .fixedSize()
          .disabled(chosen.isEmpty)
        }
        Button(Labels.removeMany) {
          model.press(CompetenciesModel.act(.remove, chosen)) { model.ticked = [] }
        }
        .disabled(chosen.isEmpty)
        Button(Labels.done) { model.doing = .list }.buttonStyle(.borderedProminent)
      }
      ForEach(all) { competency in
        Toggle(
          isOn: Binding {
            model.ticked.contains(competency.id)
          } set: {
            if $0 { model.ticked.insert(competency.id) } else { model.ticked.remove(competency.id) }
          }
        ) {
          HStack(spacing: Look.space2) {
            Text(competency.code).font(.system(size: Look.textXs, weight: .bold)).frame(width: 60, alignment: .leading)
            Text(competency.name)
          }
          .frame(maxWidth: .infinity, alignment: .leading)
          .contentShape(.rect)
        }
        .toggleStyle(.checkbox)
        .padding(.horizontal, Look.space3)
        .padding(.vertical, Look.space2)
        .background(
          model.ticked.contains(competency.id) ? Look.activeLight : Look.surface, in: .rect(cornerRadius: Look.radiusSm)
        )
        .overlay { RoundedRectangle(cornerRadius: Look.radiusSm).strokeBorder(Look.dividerSubtle) }
      }
    }
  }

  private func move(_ ids: [Door.CompetencyId], _ folder: Door.FolderId?) {
    model.press(CompetenciesModel.act(.place, ids, folder: folder))
  }
}
