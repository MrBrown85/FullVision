import SwiftUI
import TeacherKit

/// What the box with the keyboard is offered, in an open card.
@MainActor @Observable
final class CardOffers {
  fileprivate(set) var words = ""
  @ObservationIgnored fileprivate var box: CardBox?
  @ObservationIgnored fileprivate var texts: [String] = []

  /// The offer pointed at, or reached with ↓. Nil for none.
  func grey(in box: CardBox) -> String? { words.isEmpty || self.box != box ? nil : words }

  fileprivate func point(at words: String, in box: CardBox) {
    self.box = box
    if self.words != words { self.words = words }
  }
}

/// Last Time, Same As and the Comment Bank by a comment's box, as the Grader has them (app/OfferedComment.tsx).
extension AssignmentsModel {
  func offered(
    for box: CardBox, on row: Door.RowId?, saved: String, _ at: FocusState<CardFocus?>.Binding
  ) -> OfferedBox {
    OfferedBox(
      desk: desk, cell: box.cell, rowId: row, shown: { [weak self] in self?.grading[box.cell.assessmentId] },
      text: { [boxes] in boxes.text(in: box, saved: saved) },
      hasKeyboard: { at.wrappedValue == .box(box) },
      grey: Binding { [offers] in
        offers.grey(in: box) ?? ""
      } set: { [offers] in
        offers.point(at: $0, in: box)
      }, offer: { [offers] in (offers.box, offers.texts) = (box, $0) },
      take: { [weak self] in self?.take($0, in: box, saved: saved) },
      tell: { [weak self] said in
        guard let said else { return }
        self?.tell(Rules.WorkTold.of(words: said.words, lasts: said.lasts, change: said.change, isReturn: false))
      }, editRubric: { [weak self] in self?.editRubric(of: box.cell) })
  }

  /// Puts words offered for a box in it, and saves them at once. The keyboard stays there.
  private func take(_ words: String, in box: CardBox, saved: String) {
    offers.point(at: "", in: box)
    inTurn { [self] in
      if let long = (try? await rules.tooLong(words)) ?? nil {
        return tell(Rules.WorkTold.of(words: long.words, lasts: long.lasts, change: nil, isReturn: false))
      }
      boxes.type(words, in: box, saved: saved, rests: .zero)
    }
  }

  /// Return takes the offer that shows in grey.
  func takeGrey(_ offered: OfferedBox?) -> Bool {
    guard let offered, offered.text().isEmpty, !offered.grey.wrappedValue.isEmpty else { return false }
    offered.take(offered.grey.wrappedValue)
    return true
  }

  /// Opens the rubric's editor, to change its kept comments, once what is typed is saved.
  private func editRubric(of cell: Door.Cell) {
    inTurn { [self] in
      await boxes.finish()
      guard let id = try? await desk.door.readRubricId(cell.classId, assessmentId: cell.assessmentId),
        (try? await rules.rubricWindowOpened(cell.classId, id: id)) != nil
      else { return }
      let talking = Talking(desk)
      talking.tell = { [weak self] in self?.tell($0) }
      over = .editRubric(talking)
    }
  }
}

/// ↓ and ↑ in an empty comment go through what it is offered, each whole in grey.
struct TakesOffers: ViewModifier {
  let box: CardBox
  /// Nil for a box that is offered nothing.
  let offered: OfferedBox?
  let model: AssignmentsModel

  func body(content: Content) -> some View {
    content
      .onKeyPress(.downArrow) { step("ArrowDown") }
      .onKeyPress(.upArrow) { step("ArrowUp") }
      .onChange(of: offered?.text() ?? "") { model.offers.point(at: "", in: box) }
      .onChange(of: offered?.hasKeyboard() ?? false) { _, isIn in if !isIn { left() } }
  }

  private func left() { if model.offers.grey(in: box) != nil { model.offers.point(at: "", in: box) } }

  private func step(_ key: String) -> KeyPress.Result {
    let offers = model.offers
    guard let offered, offered.text().isEmpty, offers.box == box, !offers.texts.isEmpty else { return .ignored }
    let (grey, texts) = (offers.grey(in: box) ?? "", offers.texts)
    if key == "ArrowUp", grey.isEmpty { return .ignored }
    Task {
      guard let next = (try? await model.rules.greyAfter(key, grey: grey, texts: texts)) ?? nil else { return }
      if offered.text().isEmpty { offers.point(at: next, in: box) }
    }
    return .handled
  }
}
