import Darwin

/// Says where a run was when a signal stopped it. macOS keeps 25 reports of one program's crashes and then no more, and
/// Swift says only "unexpected signal code 5", which its own fatal errors and the system's JavaScript library both are.
public enum Stops {
  public static let said: Void = {
    for each in [SIGTRAP, SIGSEGV, SIGBUS, SIGABRT, SIGILL] {
      signal(each) { number in
        let words = "The tests were stopped by a signal, here:\n"
        _ = words.withCString { write(STDERR_FILENO, $0, strlen($0)) }
        var frames = [UnsafeMutableRawPointer?](repeating: nil, count: 48)
        backtrace_symbols_fd(&frames, backtrace(&frames, 48), STDERR_FILENO)
        signal(number, SIG_DFL)
        raise(number)
      }
    }
  }()
}
