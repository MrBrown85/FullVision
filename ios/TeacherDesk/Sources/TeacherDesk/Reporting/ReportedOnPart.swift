import SwiftUI
import TeacherKit

private typealias Labels = Rules.ReportingLabels

/// Letter Grade, IE or goals, and why the choice is there. IE with no day opens its calendar at once, and at a second
/// press (features/reporting/web/BasisBar.tsx).
struct BasisBar: View {
  let basis: Rules.BasisSwitch
  let model: WriteCommentsModel

  var body: some View {
    @Bindable var visit = model.visit
    VStack(alignment: .leading, spacing: Look.space2) {
      ForEach(basis.why, id: \.self) {
        Text($0).font(.system(size: Look.textSm)).fixedSize(horizontal: false, vertical: true)
      }
      HStack(spacing: 2) { ForEach(basis.choices, id: \.id, content: choice) }
        .padding(2)
        .background(Look.segTrack, in: .rect(cornerRadius: 9))
        .accessibilityElement(children: .contain)
        .accessibilityLabel(basis.label)
        .popover(isPresented: $visit.isPickingDay, arrowEdge: .bottom) { DeadlineCalendar(model: model) }
    }
    .padding(.horizontal, Look.space3)
    .padding(.vertical, 10)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(Look.bg, in: .rect(cornerRadius: 10))
  }

  private func choice(_ choice: Rules.BasisChoice) -> some View {
    let isOn = choice.id == basis.chosen
    let isWaiting = choice.id == .ie && basis.isWaiting
    let shape = RoundedRectangle(cornerRadius: 7)
    return Button {
      model.does { [visit = model.visit] rules, place in
        visit.isPickingDay = try await rules.basisChosen(place, basis: choice.id)
      }
    } label: {
      Text(choice.name)
        .font(.system(size: Look.textSm, weight: isOn ? .semibold : .medium))
        .foregroundStyle(isWaiting ? Look.link : Look.text)
        .padding(.horizontal, Look.space3)
        .frame(height: 28)
        .background(isOn ? Look.segThumb : .clear, in: shape)
        .overlay { if isWaiting { shape.strokeBorder(Look.active) } }
        .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .help(choice.tip)
    .accessibilityAddTraits(isOn ? .isSelected : [])
  }
}

/// The days an IE's deadline may be (features/reporting/web/Calendar.tsx).
struct DeadlineCalendar: View {
  let model: WriteCommentsModel
  @State private var month = ""
  @State private var drawn: Rules.DeadlineMonth?
  @Environment(\.dismiss) private var dismiss

  private static let week = ["S", "M", "T", "W", "T", "F", "S"]

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      if let drawn {
        HStack {
          Text(drawn.month.name).bold()
          Spacer()
          turn("chevron.left", Labels.monthBefore, to: drawn.month.before)
          turn("chevron.right", Labels.monthAfter, to: drawn.month.after)
        }
        LazyVGrid(columns: Array(repeating: GridItem(.fixed(32), spacing: 2), count: 7), spacing: 2) {
          ForEach(Self.week.indices, id: \.self) {
            Text(Self.week[$0]).font(.system(size: Look.textXs)).foregroundStyle(Look.text2).accessibilityHidden(true)
          }
          ForEach(0..<Int(drawn.month.blanks), id: \.self) { _ in Color.clear.frame(height: 28) }
          ForEach(drawn.month.days, id: \.day) { day($0, isPicked: $0.day == drawn.picked) }
        }
        Text(drawn.note).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
      }
    }
    .padding(Look.space3)
    .frame(width: 262)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.calendar)
    .task(id: month) {
      guard let place = model.place else { return }
      drawn = (try? await model.rules.readDeadlineMonth(place, month: month)) ?? nil
    }
  }

  private func turn(_ icon: String, _ name: String, to: String) -> some View {
    Button(name, systemImage: icon) { month = to }.labelStyle(.iconOnly).disabled(to.isEmpty).help(name)
  }

  private func day(_ day: Rules.MonthDay, isPicked: Bool) -> some View {
    Button {
      model.does { try await $0.deadlinePicked($1, day: day.day) }
      dismiss()
    } label: {
      Text("\(Int(day.number))")
        .foregroundStyle(isPicked ? Look.onFill : day.isOff ? Look.text3 : Look.text)
        .frame(width: 32, height: 28)
        .background(isPicked ? Look.activeFill : .clear, in: .rect(cornerRadius: 6))
        .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .disabled(day.isOff)
    .accessibilityAddTraits(isPicked ? .isSelected : [])
  }
}

/// A part an IE or goals comment must have, in the box it belongs to (features/reporting/web/RequiredParts.tsx).
struct RequiredPartRow: View {
  let part: Rules.RequiredDrawn
  let box: Rules.BoxKey
  let writing: Rules.WritingShown
  let model: WriteCommentsModel
  @State private var isWriting = false
  @State private var isPicking = false
  @State private var picked = ""
  @FocusState private var isOnDate: Bool

  var body: some View {
    let at = Int(part.at)
    let key = writing.sentences.indices.contains(at) ? writing.sentences[at].key : ""
    VStack(alignment: .leading, spacing: 0) {
      Look.dividerSubtle.frame(height: 1)
      HStack(alignment: .firstTextBaseline, spacing: 10) {
        VStack(alignment: .leading, spacing: 0) {
          Text(part.name).font(.system(size: Look.textSm, weight: .semibold))
          Text(Labels.required).font(.system(size: Look.textXs)).foregroundStyle(Look.text2)
        }
        .frame(width: 92, alignment: .leading)
        VStack(alignment: .leading, spacing: Look.space1) {
          if !part.text.isEmpty { Text(part.text).font(.system(size: Look.textMd)).help(part.source) }
          if !part.asks.isEmpty {
            Text(part.asks).font(.system(size: Look.textSm)).foregroundStyle(Look.noticeText)
          }
          if part.canWrite { writeIt }
        }
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
        if part.isDeadline { pickDay }
      }
      .padding(.vertical, Look.space2)
    }
    .background(part.asks.isEmpty ? .clear : Look.noticeBg)
    .overlay {
      if !key.isEmpty, model.visit.lit == key {
        RoundedRectangle(cornerRadius: 9).stroke(Look.activeFill.opacity(0.45), lineWidth: 2)
      }
    }
    .onHover { isOver in if !key.isEmpty { model.visit.lit = isOver ? key : "" } }
  }

  @ViewBuilder private var writeIt: some View {
    if isWriting {
      WriteBox(addName: Labels.addHere) {
        Button(Labels.browse) { model.openBank(on: part.bankPart, for: part.step) }
      } add: { text in
        model.press { try await $0.sentenceWritten($1, box: box, typed: text, step: part.step) }
      } close: {
        isWriting = false
      }
    } else {
      GoButton(part.writeName) { isWriting = true }.help(part.source)
    }
  }

  private var pickDay: some View {
    Button(picked.isEmpty ? Labels.pickDate : picked) { isPicking = true }
      .help(Labels.pickDateTip)
      .focused($isOnDate)
      .onChange(of: model.visit.settling) { _, now in if now == "deadline" { isOnDate = true } }
      .overlay {
        if model.visit.settling == "deadline" { RoundedRectangle(cornerRadius: 8).stroke(Look.active, lineWidth: 2) }
      }
      .id("settle")
      .popover(isPresented: $isPicking, arrowEdge: .bottom) { DeadlineCalendar(model: model) }
      .task(id: writing) {
        guard let place = model.place else { return }
        picked = (try? await model.rules.readDeadline(place)) ?? ""
      }
  }
}
