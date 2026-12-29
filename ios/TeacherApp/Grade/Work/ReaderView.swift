import FullVisionKit
import SwiftUI
import TeacherKit

/// What opens full screen: the pages at one of them, or the writing.
enum Reading: Identifiable {
  case page(Int)
  case writing(Door.HandInId)
  var id: String {
    switch self {
    case .page(let at): "page \(at)"
    case .writing(let id): "writing " + id.rawValue
    }
  }
}

/// The work full screen, with the marks under it one row at a time (teacher-mobile/grade-reader.ts).
struct ReaderView: View {
  let page: GradePage
  let start: Reading
  @Environment(Grading.self) private var grading
  @Environment(\.dismiss) private var dismiss
  @State private var at = 0
  @State private var marking: MarkUp?

  private var card: Rules.PhoneGradeCard? { grading.cards[page.id] }
  private var work: Rules.PhoneCardWork? { grading.works[page.id] }
  private var files: [Rules.PhoneWorkPage] { work?.pages ?? [] }

  var body: some View {
    NavigationStack {
      Group {
        if case .writing(let id) = start { WritingView(page: page, id: id) } else { pages }
      }
      .background(Color.page)
      .navigationTitle(page.name)
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) { Button("Close", systemImage: "xmark") { dismiss() } }
        if files.indices.contains(at), work?.takesMarks == true, case .page = start {
          ToolbarItem(placement: .primaryAction) {
            Button("Mark Up", systemImage: "pencil.tip.crop.circle") {
              marking = MarkUp(page: page, files: files, at: at)
            }
          }
        }
      }
      .safeAreaInset(edge: .bottom, spacing: 0) { if let card { ScoreBar(page: page, card: card) } }
    }
    .onAppear { if case .page(let first) = start { at = first } }
    .fullScreenCover(item: $marking) { MarkUpView(work: $0) { at = $0 } }
  }

  private var pages: some View {
    TabView(selection: $at) {
      ForEach(Array(files.enumerated()), id: \.element.id) { at, file in
        ReadPage(page: page, file: file).tag(at)
      }
    }
    .tabViewStyle(.page(indexDisplayMode: files.count > 1 ? .always : .never))
    .indexViewStyle(.page(backgroundDisplayMode: .always))
  }
}

/// One page, zoomed with two fingers, its notes under it.
private struct ReadPage: View {
  let page: GradePage
  let file: Rules.PhoneWorkPage
  @Environment(Teacher.self) private var teacher
  @State private var image: UIImage?
  @State private var zoom = 1.0
  @GestureState private var pinch = 1.0

  var body: some View {
    GeometryReader { box in
      ScrollView(zoom > 1 ? [.horizontal, .vertical] : .vertical) {
        if let image {
          MarkedPage(image: image, marking: Marking(file.marks.map(\.kit)), label: file.name)
            .padding(12)
            .frame(width: box.size.width * min(5, max(1, zoom * pinch)))
            .padding(.bottom, 32)
        } else {
          ProgressView().frame(width: box.size.width, height: 300)
        }
      }
      .simultaneousGesture(
        MagnifyGesture().updating($pinch) { now, pinch, _ in pinch = now.magnification }
          .onEnded { zoom = min(5, max(1, zoom * $0.magnification)) }
      )
      .onTapGesture(count: 2) { zoom = zoom > 1 ? 1 : 2.5 }
    }
    .task { image = await teacher.picture(page, file.id, .page) }
  }
}

/// The card's marks under the work: one row at a time. It stays on a row once a level is picked, so − and + can follow
/// (Colin, Dec 19: it moved on before he could tap them); ‹ and › before the name, a sideways swipe or the name's menu moves.
private struct ScoreBar: View {
  let page: GradePage
  let card: Rules.PhoneGradeCard
  @Environment(Grading.self) private var grading
  @Environment(\.accessibilityReduceMotion) private var still
  @State private var on: String?
  /// The side the next row comes in from: 1 from the right, -1 from the left.
  @State private var from = 1

  private struct Place: Identifiable {
    let part: Rules.PhonePart
    let row: Rules.PhoneRow
    var id: String { row.studentId.rawValue + " " + row.rowId.rawValue }
  }
  private var places: [Place] { card.parts.flatMap { part in part.rows.map { Place(part: part, row: $0) } } }

  var body: some View {
    VStack(spacing: 10) {
      if let points = card.points {
        PointsView(page: page, points: points, called: card.called, locked: card.isLocked)
      } else if let mark = card.complete {
        CompletionView(page: page, mark: mark, locked: card.isLocked)
      } else if let place = places.first(where: { $0.id == on }) ?? places.first {
        row(place)
      }
    }
    .padding(.horizontal, 16)
    .padding(.vertical, 12)
    .background(.bar)
    .overlay(alignment: .top) { Color.hairline.frame(height: 0.5) }
  }

  /// ‹ › and the name on the left, − and + on the right: the arrows go with the criterion they change, not with the
  /// marks (Colin, Dec 19). Both sit before the name, as Safari's do, so they stay in one place whatever its length.
  private func row(_ place: Place) -> some View {
    let push: AnyTransition = still ? .identity : .push(from: from > 0 ? .trailing : .leading)
    return VStack(alignment: .leading, spacing: 8) {
      HStack(spacing: 0) {
        if places.count > 1 {
          arrow("chevron.left", "Previous Row", -1, place)
          arrow("chevron.right", "Next Row", 1, place).padding(.trailing, 6)
        }
        name(place).id(place.id).transition(push)
        Spacer(minLength: 8)
        HStack(spacing: 8) {
          FineTune(page: page, row: place.row).disabled(place.row.isLocked)
        }
      }
      LevelButtons(page: page, row: place.row)
        .disabled(place.row.isLocked)
        .id(place.id)
        .transition(push)
    }
    .clipped()
    .contentShape(.rect)
    .gesture(
      DragGesture(minimumDistance: 30).onEnded { drag in
        let (x, y) = (drag.translation.width, drag.translation.height)
        guard abs(x) > 40, abs(x) > abs(y) * 1.5 else { return }
        step(x < 0 ? 1 : -1, from: place)
      }
    )
  }

  private func name(_ place: Place) -> some View {
    Menu {
      ForEach(places) { other in
        Button {
          on = other.id
        } label: {
          Text([other.part.name, other.row.name].filter { !$0.isEmpty }.joined(separator: " · "))
          Text(other.row.level?.spoken ?? "Not scored")
        }
      }
    } label: {
      HStack(spacing: 6) {
        Text(place.row.name).font(.headline).lineLimit(2).multilineTextAlignment(.leading)
        Image(systemName: "chevron.up.chevron.down").font(.footnote.weight(.semibold))
      }
      .foregroundStyle(Color.ink)
      .frame(minHeight: 44)
    }
    .accessibilityLabel("\(place.row.name), \(place.row.level?.spoken ?? "Not scored")")
    .accessibilityHint("Chooses another row")
  }

  /// A plain arrow, not a grey square like − and +, so the two pairs don't read as one set.
  private func arrow(_ icon: String, _ said: String, _ by: Int, _ place: Place) -> some View {
    Button {
      step(by, from: place)
    } label: {
      Image(systemName: icon).font(.body.weight(.semibold)).foregroundStyle(Color.action)
        .frame(width: 36, height: 44).contentShape(.rect)
    }
    .buttonStyle(.plain)
    .accessibilityLabel(said)
  }

  /// The next row (1) or the one before (-1), round to the start: what the web page's swipe does.
  private func step(_ by: Int, from place: Place) {
    let all = places
    guard all.count > 1, let at = all.firstIndex(where: { $0.id == place.id }) else { return }
    from = by
    withAnimation(still ? nil : .snappy(duration: 0.25)) { on = all[(at + by + all.count) % all.count].id }
  }
}
