/// What a loading screen says under the logo, a new one every couple of seconds. The web pages have the same ones
/// (`shared/loading-screen.ts`), but for `noClasses`: the teachers' app says those while there is no class to open.
public enum LoadingLines: Sendable {
  case teacher, student, noClasses

  var all: [String] {
    switch self {
    case .teacher: Self.teachers
    case .student: Self.students
    case .noClasses: Self.emptyRoom
    }
  }

  private static let teachers = [
    "Sharpening the pencils…",
    "Taking attendance…",
    "Counting heads twice…",
    "Finding the missing permission slips…",
    "Hunting for a whiteboard marker that works…",
    "Unjamming the photocopier…",
    "Collecting the late work…",
    "Putting the date on the board…",
    "Rounding up the stragglers from recess…",
    "Topping up the coffee…",
    "Untangling the projector cable…",
    "Waiting for the bell…",
    "Shushing the back row…",
    "Handing out the name tags…",
    "Checking under the desks for gum…",
    "Stacking the chairs…",
  ]

  /// Kind, short, and never about marks.
  private static let students = [
    "Finding your teacher’s questions…",
    "Saving you a seat…",
    "Untangling your earbuds…",
    "Turning to the right page…",
    "Opening your locker on the first try…",
    "Warming up the feedback…",
    "Making room for your ideas…",
    "Reading your teacher’s handwriting…",
    "Folding your report into a paper airplane…",
    "Finding a quiet spot to think…",
    "Lining up the questions…",
    "Sharpening a pencil for you…",
    "Dusting off your notebook…",
    "Finding the good pen…",
    "Smoothing out the creases…",
    "Taking a deep breath with you…",
  ]
  private static let emptyRoom = [
    "Taking attendance… nobody yet.",
    "Counting heads… still zero.",
    "Enjoying the quiet while it lasts…",
    "The pencils have never been sharper…",
    "All the whiteboard markers still work…",
    "Even the back row is quiet…",
    "No late work so far…",
    "Nobody has asked what time lunch is…",
    "The photocopier works. Quick, make a class…",
    "The chairs are still up on the desks…",
    "Nobody has lost a permission slip yet…",
    "The coffee is still hot, somehow…",
  ]
}
