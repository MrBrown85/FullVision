import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsLabels

/// Where a competency's words go: for each, a drawn page with the place marked
/// (features/class-settings/web/WhereAppear.tsx).
struct WhereAppear: View {
  let model: CompetenciesModel
  let competency: Door.ClassCompetency
  @State private var now: Rules.WhereNow?
  @State private var place = Rules.WordsPlace.title
  @FocusState private var isOnPlaces: Bool
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space4) {
      Text(Labels.whereAppear).font(.system(size: Look.textXl, weight: .bold)).accessibilityAddTraits(.isHeader)
      if let now {
        HStack(alignment: .top, spacing: Look.space5) {
          VStack(spacing: Look.space1) { ForEach(now.places) { tab($0) } }
            .frame(width: 200)
            .focusable()
            .focusEffectDisabled()
            .focused($isOnPlaces)
            .onKeyPress(.upArrow) { step(-1, now) }
            .onKeyPress(.downArrow) { step(1, now) }
            .onAppear { isOnPlaces = true }
          VStack(alignment: .leading, spacing: Look.space3) {
            picture(now)
              .padding(Look.space4)
              .frame(maxWidth: .infinity, alignment: .leading)
              .background(Look.bg, in: .rect(cornerRadius: Look.radius))
              .accessibilityHidden(true)
            if let chosen = now.places.first(where: { $0.id == place }) {
              Text(chosen.name).bold()
              Hint(chosen.about)
            }
          }
        }
      }
      Spacer(minLength: 0)
      HStack {
        Spacer()
        Button(Rules.ClassSettingsPageLabels.close) { dismiss() }.keyboardShortcut(.cancelAction)
      }
    }
    .font(.system(size: Look.textBase))
    .padding(Look.space5)
    .frame(width: 720, height: 440)
    .task { now = try? await model.rules.readWhereNow(model.classId, competency: competency) }
  }

  private func step(_ by: Int, _ now: Rules.WhereNow) -> KeyPress.Result {
    let (all, at) = (now.places.map(\.id), now.places.firstIndex { $0.id == place } ?? 0)
    place = all[(at + by + all.count) % all.count]
    return .handled
  }

  private func tab(_ each: Rules.WherePlace) -> some View {
    let isOn = each.id == place
    return Button {
      place = each.id
    } label: {
      VStack(alignment: .leading, spacing: 0) {
        Text(each.name).fontWeight(.semibold)
        Hint(each.at)
      }
      .padding(.horizontal, Look.space3)
      .padding(.vertical, Look.space2)
      .frame(maxWidth: .infinity, alignment: .leading)
      .background(isOn ? Look.activeLight : .clear, in: .rect(cornerRadius: Look.radiusSm))
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .accessibilityAddTraits(isOn ? .isSelected : [])
  }

  @ViewBuilder private func picture(_ now: Rules.WhereNow) -> some View {
    switch place {
    case .title:
      sheet {
        ForEach(Array(now.drawn.prefix(3).enumerated()), id: \.offset) { at, each in
          GridRow {
            Text(each.name).modifier(Here(isOn: at == 0)).frame(maxWidth: .infinity, alignment: .leading)
            Text(each.levelName)
          }
        }
      }
    case .iCan:
      VStack(alignment: .leading, spacing: Look.space2) {
        Text("\(Text(competency.name).bold()) \(now.drawn.count > 1 ? now.drawn[1].levelName : "")")
        Text(competency.iCan.first ?? Labels.noICan).modifier(Here(isOn: true))
      }
    case .code, .words:
      VStack(alignment: .leading, spacing: Look.space3) {
        sheet {
          GridRow {
            Text("Student").bold()
            ForEach(Array(now.drawn.enumerated()), id: \.offset) { at, each in
              Text(each.code).bold().modifier(Here(isOn: place == .code && at == 0))
            }
          }
          GridRow {
            Text("Student 1").bold()
            ForEach(Array(now.drawn.enumerated()), id: \.offset) { Text(Int($1.level).formatted()) }
          }
        }
        if place == .words { Text(competency.words).modifier(Here(isOn: true)) }
      }
    }
  }

  private func sheet(@ViewBuilder _ rows: () -> some View) -> some View {
    Grid(alignment: .leading, horizontalSpacing: Look.space5, verticalSpacing: Look.space3, content: rows)
      .font(.system(size: Look.textSm))
      .padding(Look.space3)
      .frame(maxWidth: .infinity, alignment: .leading)
      .background(Look.surface, in: .rect(cornerRadius: Look.radiusSm))
  }
}

/// The place marked.
private struct Here: ViewModifier {
  let isOn: Bool

  func body(content: Content) -> some View {
    content.padding(2).overlay { Rectangle().strokeBorder(isOn ? Look.active : .clear, lineWidth: 2) }
  }
}
