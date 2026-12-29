import Darwin
import Dispatch
import Testing

/// How long one test may take. Without it, one that waits for an answer that never comes holds the whole run (it did on the
/// second Mac, Dec 24 2026). Swift Testing's own limit names the test and then goes on waiting for it. This one names it,
/// asks it to stop, and ends the run if it doesn't: the check's other runs still go (ios/test-mac.sh).
///
/// The longest any test that passed took that night was 181 seconds on the second Mac, beside three others, and 171 in
/// GitHub's log. Twice that, in whole minutes. One that needs longer by its nature gets a limit of its own.
public struct InTime: SuiteTrait, TestTrait, TestScoping {
  /// A slow Mac has longer (ios/test-mac.sh).
  private static let minutes = getenv("FV_SLOW_MAC") == nil ? 7 : 20
  /// For a test that can stop to do so.
  private static let grace = 30

  public var isRecursive: Bool { true }

  public func provideScope(
    for test: Test, testCase: Test.Case?, performing function: @Sendable () async throws -> Void
  ) async throws {
    let name = test.displayName ?? test.name
    let end = DispatchSource.makeTimerSource(queue: .global())
    end.schedule(deadline: .now() + .seconds(Self.minutes * 60 + Self.grace))
    end.setEventHandler {
      let words = "✘ Test \(name) could not be stopped. The run ends here, with the tests after it not run.\n"
      _ = words.withCString { write(STDERR_FILENO, $0, strlen($0)) }
      fflush(nil)
      _exit(1)
    }
    end.resume()
    defer { end.cancel() }
    try await withoutActuallyEscaping(function) { function in
      try await withThrowingTaskGroup(of: Void.self) { group in
        group.addTask { try await function() }
        group.addTask {
          try await Task.sleep(for: .seconds(Self.minutes * 60))
          Issue.record("It had not finished after \(Self.minutes) minutes.")
        }
        defer { group.cancelAll() }
        try await group.next()
      }
    }
  }
}

extension Trait where Self == InTime {
  /// On every suite of the Mac's tests.
  public static var inTime: Self { Self() }
}
