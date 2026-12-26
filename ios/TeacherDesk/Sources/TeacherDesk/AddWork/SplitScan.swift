import SwiftUI
import TeacherKit

private typealias Labels = Rules.AddWorkLabels

/// Split the Scan: one PDF of the whole pile, cut into a piece for each student, over Add Work
/// (features/add-work/web/SplitScan.tsx).
struct SplitScan: View {
  let scan: Rules.ScanShown
  let model: AddWorkModel

  static let mostEach = 30

  var body: some View {
    VStack(spacing: 0) {
      bar
      Look.dividerHeavy.frame(height: 0.5)
      if let split = scan.split {
        HStack(spacing: 0) {
          GeometryReader { room in
            ScrollView { SplitSide(split: split, model: model).frame(minHeight: room.size.height, alignment: .top) }
          }
          .frame(width: 320).background(Look.surface)
          Look.dividerHeavy.frame(width: 0.5)
          Pieces(split: split, model: model)
        }
        Look.dividerHeavy.frame(height: 0.5)
        keys
      } else {
        reading.frame(maxWidth: .infinity, maxHeight: .infinity)
      }
    }
    .background(Look.bg)
  }

  private var bar: some View {
    HStack(spacing: Look.space3) {
      WorkBack { Task { _ = await model.leaveScan() } }
      WorkTitles(title: Labels.split, about: scan.about)
      Text(scan.split?.said ?? "").font(.system(size: Look.textSm)).foregroundStyle(Look.text2).lineLimit(2)
        .frame(maxWidth: .infinity, alignment: .leading)
        .spoken(scan.split?.said)
      Button(Labels.cancel) { Task { _ = await model.leaveScan() } }
      if let split = scan.split {
        Button(Labels.match) { model.act { _ = try await $0.piecesMatched() } }
          .buttonStyle(.main)
          .disabled(!split.page.mayMatch || split.isTurning)
      }
    }
    .padding(.horizontal, Look.space4)
    .padding(.vertical, Look.space3)
    .frame(minHeight: 68)
    .background(Look.surface)
  }

  @ViewBuilder private var reading: some View {
    if !scan.refusal.isEmpty {
      VStack(spacing: Look.space4) {
        Text(scan.refusal).font(.system(size: Look.textMd)).multilineTextAlignment(.center).frame(maxWidth: 460).spoken(
          scan.refusal)
        Button(Labels.back) { Task { _ = await model.leaveScan() } }
          .buttonStyle(.main).keyboardShortcut(.defaultAction)
      }
    } else {
      VStack(spacing: Look.space4) {
        Text(scan.step).font(.system(size: Look.textLg, weight: .semibold)).monospacedDigit()
        ProgressView(value: scan.far).frame(width: 360).accessibilityLabel(Labels.split)
        Text(Labels.readHere).font(.system(size: Look.textSm)).foregroundStyle(Look.text3)
      }
    }
  }

  private static let keys = [
    ("Tab", "Next piece"), ("A–Z", "Type a few letters"), ("Return", "Name it, go to the next"),
    ("[ ]", "One page fewer or more"), ("Space", "See the page full size"), ("↓", "This piece’s pages"),
  ]

  private var keys: some View {
    Wrapping(across: Look.space4, down: Look.space1) {
      Text(Labels.noMouse).bold()
      ForEach(Self.keys, id: \.0) { key, does in
        HStack(spacing: Look.space1) {
          Text(key).font(.system(size: Look.textXs, design: .monospaced)).padding(.horizontal, 6).padding(.vertical, 1)
            .background { RoundedRectangle(cornerRadius: Look.radiusXs).fill(Look.bg).strokeBorder(Look.border) }
          Text(does)
        }
      }
    }
    .font(.system(size: Look.textXs))
    .foregroundStyle(Look.text2)
    .padding(.horizontal, Look.space4)
    .padding(.vertical, Look.space2)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(Look.surface)
  }
}

extension AddWorkModel {
  func split(_ does: Rules.SplitDoes, _ at: Double = 0, to: Double = 0) {
    act { try await $0.splitDid(does, at: at, to: to) }
  }
}

/// How the pile is cut and named (features/add-work/web/SplitSide.tsx).
private struct SplitSide: View {
  let split: Rules.SplitShown
  let model: AddWorkModel

  var body: some View {
    let page = split.page
    VStack(alignment: .leading, spacing: Look.space5) {
      if !split.setup.isEmpty {
        part(Labels.lastTime) {
          hint(split.setup)
          Button(Labels.startFresh) { model.split(.fresh) }
        }
      }
      part(Labels.perStudent) {
        let each = Int(split.perStudent)
        HStack(spacing: Look.space1) {
          step("−", Labels.onePageFewerEach, each - 1).disabled(each <= 1)
          Text("\(each)").font(.system(size: Look.textMd, weight: .bold)).monospacedDigit().frame(minWidth: 28)
          step("+", Labels.onePageMoreEach, each + 1).disabled(each >= SplitScan.mostEach)
        }
        .background(Look.segTrack, in: .rect(cornerRadius: Look.radiusSm))
        Text(page.line).fontWeight(.semibold).spoken(page.line)
        hint(Labels.perHint)
      }
      part(nil) {
        Toggle(
          Labels.leaveBlanksOut,
          isOn: Binding {
            split.leavesBlanksOut
          } set: {
            model.split(.blanks, $0 ? 1 : 0)
          }
        )
        .toggleStyle(.houseSwitch).fontWeight(.semibold)
        hint(page.blanks)
      }
      part(nil) {
        Toggle(
          Labels.turnEvery,
          isOn: Binding {
            split.isAllTurned
          } set: { _ in
            model.split(.turnEvery)
          }
        )
        .toggleStyle(PressedToggle())
        .disabled(split.isTurning)
        hint(split.turnWords)
      }
      order
      tally
      Spacer(minLength: 0)
      Text(Labels.noReading).font(.system(size: Look.textXs)).foregroundStyle(Look.text2)
    }
    .font(.system(size: Look.textSm))
    .fixedSize(horizontal: false, vertical: true)
    .padding(Look.space4)
    .frame(maxWidth: .infinity, alignment: .leading)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.howToSplit)
  }

  private var order: some View {
    part(Labels.pileIsIn) {
      Wrapping(across: Look.space2, down: Look.space2) {
        if split.mayBeInOrder { order(Labels.listOrder, true) }
        order(Labels.noOrder, false)
      }
      .accessibilityElement(children: .contain)
      .accessibilityLabel(Labels.pileIsIn)
      if !split.mayBeInOrder { hint(Labels.twoClassesTyped) }
      Text(split.page.order).font(.system(size: Look.textXs, weight: split.page.isOrderWrong ? .semibold : .regular))
        .foregroundStyle(split.page.isOrderWrong ? Look.danger : Look.text2)
      if split.page.checkEnds { hint(Labels.checkEnds) }
    }
  }

  private func order(_ words: String, _ isInListOrder: Bool) -> some View {
    Toggle(
      words,
      isOn: Binding {
        split.isInListOrder == isInListOrder
      } set: { _ in
        model.split(.listOrder, isInListOrder ? 1 : 0)
      }
    )
    .toggleStyle(PressedToggle())
  }

  private var tally: some View {
    let page = split.page
    return VStack(alignment: .leading, spacing: Look.space1) {
      Wrapping(across: Look.space3, down: Look.space1) {
        count(page.named, "named")
        count(page.toName, "to name")
        if page.onTwo > 0 {
          count(page.onTwo, page.onTwo == 1 ? "student twice" : "students twice").foregroundStyle(Look.danger)
        }
        if page.leftOut > 0 { count(page.leftOut, "blank, left out") }
      }
      hint(page.onTwo > 0 ? Labels.changeTwice : Labels.piecesGo)
      if !page.stickers.isEmpty { hint(page.stickers).spoken(page.stickers) }
    }
    .padding(Look.space3)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(Look.bg, in: .rect(cornerRadius: 10))
  }

  private func count(_ number: Double, _ words: String) -> some View {
    Text("\(Text("\(Int(number))").bold()) \(words)").monospacedDigit()
  }

  private func hint(_ words: String) -> some View {
    Text(words).font(.system(size: Look.textXs)).foregroundStyle(Look.text2)
  }

  private func part(_ title: String?, @ViewBuilder _ inside: () -> some View) -> some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      if let title { Text(title).font(.system(size: Look.textMd, weight: .bold)).accessibilityAddTraits(.isHeader) }
      inside()
    }
  }

  private func step(_ symbol: String, _ name: String, _ pages: Int) -> some View {
    Button {
      model.split(.per, Double(pages))
    } label: {
      Text(verbatim: symbol).font(.system(size: Look.textLg)).frame(width: 36, height: 32)
    }
    .buttonStyle(.bare).help(name).accessibilityLabel(name)
  }
}
