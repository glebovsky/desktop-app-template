use serde::Deserialize;
use std::sync::{Mutex, PoisonError};
use std::time::Instant;

/// Log target of every entry forwarded from the webview.
pub const WEBVIEW_LOG_TARGET: &str = "webview";

/// Longest message written to the log, in bytes, including the truncation marker.
pub const MAX_LOG_MESSAGE_BYTES: usize = 8 * 1024;

const TRUNCATION_MARKER: &str = "... [truncated]";

/// `debug`, `info`, and `warn` entries the webview may write in one burst
/// before the rate limit applies.
pub const LOG_BURST_CAPACITY: u32 = 50;

/// `debug`, `info`, and `warn` entries per second once the burst is spent.
pub const LOG_REFILL_PER_SECOND: u32 = 10;

/// `error` entries the webview may write in one burst. Errors have their own
/// allowance so lower levels can never use it up.
pub const LOG_ERROR_BURST_CAPACITY: u32 = 20;

/// `error` entries per second once the error burst is spent.
pub const LOG_ERROR_REFILL_PER_SECOND: u32 = 5;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DesktopLogLevel {
    Debug,
    Info,
    Warn,
    Error,
}

impl From<DesktopLogLevel> for log::Level {
    fn from(level: DesktopLogLevel) -> Self {
        match level {
            DesktopLogLevel::Debug => log::Level::Debug,
            DesktopLogLevel::Info => log::Level::Info,
            DesktopLogLevel::Warn => log::Level::Warn,
            DesktopLogLevel::Error => log::Level::Error,
        }
    }
}

/// Makes a webview message safe to write as one log line.
///
/// The message is cut to at most [`MAX_LOG_MESSAGE_BYTES`] bytes on a character
/// boundary (a cut message ends with a truncation marker). Line breaks and tabs
/// become a single space so one entry cannot forge further log lines. Every
/// other control character is removed, and so are the bidirectional formatting
/// characters, which can reorder a line in a log viewer to imitate another entry.
pub fn sanitize_log_message(message: &str) -> String {
    let truncated = message.len() > MAX_LOG_MESSAGE_BYTES;
    let mut end = if truncated {
        MAX_LOG_MESSAGE_BYTES - TRUNCATION_MARKER.len()
    } else {
        message.len()
    };
    while !message.is_char_boundary(end) {
        end -= 1;
    }

    let mut sanitized = String::with_capacity(end + TRUNCATION_MARKER.len());
    for character in message[..end].chars() {
        match character {
            '\n' | '\r' | '\t' | '\u{2028}' | '\u{2029}' => {
                if !sanitized.ends_with(' ') {
                    sanitized.push(' ');
                }
            }
            character if character.is_control() || is_bidi_control(character) => {}
            character => sanitized.push(character),
        }
    }

    if truncated {
        sanitized.push_str(TRUNCATION_MARKER);
    }

    sanitized
}

/// Unicode bidirectional formatting characters (general category `Cf`, so
/// `char::is_control` does not cover them).
fn is_bidi_control(character: char) -> bool {
    matches!(
        character,
        '\u{061c}' | '\u{200e}' | '\u{200f}' | '\u{202a}'..='\u{202e}' | '\u{2066}'..='\u{2069}'
    )
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum LogAdmission {
    /// Write the entry. `dropped` counts the entries refused since the last write.
    Write {
        dropped: u64,
    },
    Drop,
}

/// Token bucket that bounds how fast the webview can write log entries.
#[derive(Debug)]
struct LogRateLimiter {
    capacity: f64,
    refill_per_second: f64,
    tokens: f64,
    last_refill: Option<Instant>,
}

impl LogRateLimiter {
    fn new(capacity: u32, refill_per_second: u32) -> Self {
        Self {
            capacity: f64::from(capacity),
            refill_per_second: f64::from(refill_per_second),
            tokens: f64::from(capacity),
            last_refill: None,
        }
    }

    fn try_take(&mut self, now: Instant) -> bool {
        if let Some(last_refill) = self.last_refill {
            let elapsed = now.saturating_duration_since(last_refill).as_secs_f64();
            self.tokens = (self.tokens + elapsed * self.refill_per_second).min(self.capacity);
        }
        self.last_refill = Some(now);

        if self.tokens < 1.0 {
            return false;
        }

        self.tokens -= 1.0;
        true
    }
}

/// One bucket for `error` entries and one for every other level, with a
/// shared count of the entries refused since the last write.
#[derive(Debug)]
struct LogLimits {
    errors: LogRateLimiter,
    others: LogRateLimiter,
    dropped: u64,
}

impl Default for LogLimits {
    fn default() -> Self {
        Self {
            errors: LogRateLimiter::new(LOG_ERROR_BURST_CAPACITY, LOG_ERROR_REFILL_PER_SECOND),
            others: LogRateLimiter::new(LOG_BURST_CAPACITY, LOG_REFILL_PER_SECOND),
            dropped: 0,
        }
    }
}

impl LogLimits {
    fn admit(&mut self, level: DesktopLogLevel, now: Instant) -> LogAdmission {
        let limiter = if level == DesktopLogLevel::Error {
            &mut self.errors
        } else {
            &mut self.others
        };

        if !limiter.try_take(now) {
            self.dropped += 1;
            return LogAdmission::Drop;
        }

        LogAdmission::Write {
            dropped: std::mem::take(&mut self.dropped),
        }
    }
}

/// Rate-limit state of the `desktop_log` command.
#[derive(Debug, Default)]
pub struct DesktopLogState {
    limits: Mutex<LogLimits>,
}

impl DesktopLogState {
    fn limits(&self) -> std::sync::MutexGuard<'_, LogLimits> {
        self.limits.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Writes the pending "entries dropped" line, if there is one. Call it when
    /// the app exits, so drops after the last written entry still leave a trace.
    pub fn flush_dropped(&self) {
        let dropped = std::mem::take(&mut self.limits().dropped);
        write_dropped_notice(dropped);
    }
}

fn write_dropped_notice(dropped: u64) {
    if dropped > 0 {
        log::warn!(
            target: WEBVIEW_LOG_TARGET,
            "{dropped} webview log entries dropped by the rate limit"
        );
    }
}

fn write_webview_log(state: &DesktopLogState, now: Instant, level: DesktopLogLevel, message: &str) {
    // An entry the log backend would discard (`debug` in a release build) must
    // not cost a token, or it could crowd out entries that are written.
    if !log::log_enabled!(target: WEBVIEW_LOG_TARGET, level.into()) {
        return;
    }

    let LogAdmission::Write { dropped } = state.limits().admit(level, now) else {
        return;
    };

    write_dropped_notice(dropped);
    log::log!(
        target: WEBVIEW_LOG_TARGET,
        level.into(),
        "{}",
        sanitize_log_message(message)
    );
}

/// Writes one webview log entry to the `tauri-plugin-log` outputs.
///
/// Entries beyond [`LOG_BURST_CAPACITY`] in a burst, refilled at
/// [`LOG_REFILL_PER_SECOND`], are dropped. `error` entries are counted
/// separately, against [`LOG_ERROR_BURST_CAPACITY`] and
/// [`LOG_ERROR_REFILL_PER_SECOND`]. The next entry that gets through is
/// preceded by one line with the number dropped.
#[tauri::command]
pub(crate) fn desktop_log(
    state: tauri::State<'_, DesktopLogState>,
    level: DesktopLogLevel,
    message: String,
) {
    write_webview_log(&state, Instant::now(), level, &message);
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;

    #[test]
    fn keeps_plain_messages_unchanged() {
        assert_eq!(
            sanitize_log_message("Render failed: кнопка 🚀"),
            "Render failed: кнопка 🚀"
        );
        assert_eq!(sanitize_log_message(""), "");
    }

    #[test]
    fn replaces_line_breaks_and_tabs_with_one_space() {
        assert_eq!(
            sanitize_log_message("first\r\nsecond\n\n\tthird\u{2028}fourth\u{2029}fifth"),
            "first second third fourth fifth"
        );
    }

    #[test]
    fn removes_other_control_characters() {
        assert_eq!(
            sanitize_log_message("a\u{0}b\u{1b}[31mc\u{7f}d\u{85}e\u{9b}f"),
            "ab[31mcdef"
        );
    }

    #[test]
    fn removes_bidirectional_formatting_characters() {
        let bidi_controls = [
            '\u{061c}', '\u{200e}', '\u{200f}', '\u{202a}', '\u{202b}', '\u{202c}', '\u{202d}',
            '\u{202e}', '\u{2066}', '\u{2067}', '\u{2068}', '\u{2069}',
        ];

        for control in bidi_controls {
            assert_eq!(
                sanitize_log_message(&format!("a{control}b")),
                "ab",
                "U+{:04X} should be removed",
                control as u32
            );
        }
    }

    #[test]
    fn cannot_reorder_text_into_a_forged_entry() {
        assert_eq!(
            sanitize_log_message("boom \u{202e}]RORRE[]weivbew[\u{202c} tail"),
            "boom ]RORRE[]weivbew[ tail"
        );
    }

    #[test]
    fn keeps_right_to_left_text_and_joined_emoji() {
        // Only the formatting controls go. Hebrew and Arabic letters and the
        // zero-width joiner inside an emoji sequence are ordinary content.
        let message = "שלום مرحبا 👩\u{200d}💻";

        assert_eq!(sanitize_log_message(message), message);
    }

    #[test]
    fn cannot_forge_a_second_log_line() {
        let sanitized = sanitize_log_message("boom\n[2026-01-01][ERROR][app] forged entry");

        assert!(!sanitized.contains('\n'));
        assert_eq!(sanitized, "boom [2026-01-01][ERROR][app] forged entry");
    }

    #[test]
    fn keeps_a_message_of_exactly_the_limit() {
        let message = "x".repeat(MAX_LOG_MESSAGE_BYTES);

        assert_eq!(sanitize_log_message(&message), message);
    }

    #[test]
    fn truncates_long_messages_to_the_byte_limit() {
        let sanitized = sanitize_log_message(&"x".repeat(MAX_LOG_MESSAGE_BYTES + 1));

        assert_eq!(sanitized.len(), MAX_LOG_MESSAGE_BYTES);
        assert!(sanitized.ends_with(TRUNCATION_MARKER));
        assert!(sanitized.starts_with("xxxx"));
    }

    #[test]
    fn truncates_on_a_character_boundary() {
        // Each "é" is two bytes, so an odd byte budget lands inside a character.
        let sanitized = sanitize_log_message(&"é".repeat(MAX_LOG_MESSAGE_BYTES));

        assert!(sanitized.len() <= MAX_LOG_MESSAGE_BYTES);
        assert!(sanitized.len() >= MAX_LOG_MESSAGE_BYTES - 1);
        assert!(sanitized.ends_with(TRUNCATION_MARKER));
        assert!(sanitized
            .trim_end_matches(TRUNCATION_MARKER)
            .chars()
            .all(|character| character == 'é'));
    }

    #[test]
    fn truncates_before_stripping_so_huge_input_stays_bounded() {
        let sanitized = sanitize_log_message(&"\n".repeat(10 * MAX_LOG_MESSAGE_BYTES));

        assert_eq!(sanitized, format!(" {TRUNCATION_MARKER}"));
    }

    #[test]
    fn deserializes_only_the_four_known_levels() {
        for (raw, level) in [
            ("\"debug\"", DesktopLogLevel::Debug),
            ("\"info\"", DesktopLogLevel::Info),
            ("\"warn\"", DesktopLogLevel::Warn),
            ("\"error\"", DesktopLogLevel::Error),
        ] {
            assert_eq!(serde_json::from_str::<DesktopLogLevel>(raw).unwrap(), level);
        }

        assert!(serde_json::from_str::<DesktopLogLevel>("\"trace\"").is_err());
        assert!(serde_json::from_str::<DesktopLogLevel>("\"ERROR\"").is_err());
    }

    struct CapturingLogger {
        records: Mutex<Vec<(log::Level, String, String)>>,
    }

    impl log::Log for CapturingLogger {
        fn enabled(&self, _metadata: &log::Metadata) -> bool {
            true
        }

        fn log(&self, record: &log::Record) {
            self.records.lock().unwrap().push((
                record.level(),
                record.target().to_string(),
                record.args().to_string(),
            ));
        }

        fn flush(&self) {}
    }

    static LOGGER: CapturingLogger = CapturingLogger {
        records: Mutex::new(Vec::new()),
    };

    #[test]
    fn writes_sanitized_entries_to_the_webview_target() {
        // No other test installs a logger, so this one owns the process-wide slot.
        log::set_logger(&LOGGER).expect("no logger should be installed yet");
        log::set_max_level(log::LevelFilter::Trace);

        let state = DesktopLogState::default();
        let start = Instant::now();

        write_webview_log(
            &state,
            start,
            DesktopLogLevel::Error,
            "render crashed\nat App",
        );
        write_webview_log(&state, start, DesktopLogLevel::Debug, "route changed");

        // Spend the rest of the burst, then overflow it by three entries.
        for _ in 1..LOG_BURST_CAPACITY + 3 {
            write_webview_log(&state, start, DesktopLogLevel::Info, "storm");
        }
        // Errors have their own allowance, so this one is written at once.
        write_webview_log(&state, start, DesktopLogLevel::Error, "after the storm");

        // More drops with no later entry: the exit flush reports them, once.
        write_webview_log(&state, start, DesktopLogLevel::Warn, "late storm");
        write_webview_log(&state, start, DesktopLogLevel::Warn, "late storm");
        state.flush_dropped();
        state.flush_dropped();

        // With the backend at Info, as in a release build, debug entries are
        // discarded before they cost a token. The info entry still fits.
        let release_state = DesktopLogState::default();
        log::set_max_level(log::LevelFilter::Info);
        for _ in 0..LOG_BURST_CAPACITY * 2 {
            write_webview_log(&release_state, start, DesktopLogLevel::Debug, "filtered");
        }
        for _ in 0..LOG_BURST_CAPACITY {
            write_webview_log(&release_state, start, DesktopLogLevel::Info, "kept");
        }
        log::set_max_level(log::LevelFilter::Trace);
        release_state.flush_dropped();

        let records = LOGGER.records.lock().unwrap();
        let webview_records: Vec<_> = records
            .iter()
            .filter(|(_, target, _)| target == WEBVIEW_LOG_TARGET)
            .map(|(level, _, message)| (*level, message.as_str()))
            .collect();

        assert_eq!(
            webview_records[..2],
            [
                (log::Level::Error, "render crashed at App"),
                (log::Level::Debug, "route changed"),
            ]
        );
        assert_eq!(
            webview_records
                .iter()
                .filter(|(_, message)| *message == "storm")
                .count(),
            (LOG_BURST_CAPACITY - 1) as usize
        );

        let after_storm = (LOG_BURST_CAPACITY + 1) as usize;
        assert_eq!(
            webview_records[after_storm..after_storm + 3],
            [
                (
                    log::Level::Warn,
                    "3 webview log entries dropped by the rate limit"
                ),
                (log::Level::Error, "after the storm"),
                (
                    log::Level::Warn,
                    "2 webview log entries dropped by the rate limit"
                ),
            ]
        );

        let release_records = &webview_records[after_storm + 3..];
        assert_eq!(release_records.len(), LOG_BURST_CAPACITY as usize);
        assert!(release_records
            .iter()
            .all(|record| *record == (log::Level::Info, "kept")));
    }

    #[test]
    fn low_severity_traffic_cannot_use_up_the_error_allowance() {
        let mut limits = LogLimits::default();
        let start = Instant::now();

        for level in [
            DesktopLogLevel::Debug,
            DesktopLogLevel::Info,
            DesktopLogLevel::Warn,
        ] {
            for _ in 0..LOG_BURST_CAPACITY {
                limits.admit(level, start);
            }
        }
        assert_eq!(
            limits.admit(DesktopLogLevel::Info, start),
            LogAdmission::Drop
        );

        // 2 * LOG_BURST_CAPACITY + 1 lower-level entries were refused above.
        assert_eq!(
            limits.admit(DesktopLogLevel::Error, start),
            LogAdmission::Write {
                dropped: u64::from(2 * LOG_BURST_CAPACITY + 1)
            }
        );
        for _ in 1..LOG_ERROR_BURST_CAPACITY {
            assert_eq!(
                limits.admit(DesktopLogLevel::Error, start),
                LogAdmission::Write { dropped: 0 }
            );
        }
        assert_eq!(
            limits.admit(DesktopLogLevel::Error, start),
            LogAdmission::Drop
        );
    }

    #[test]
    fn an_error_storm_cannot_use_up_the_allowance_of_other_levels() {
        let mut limits = LogLimits::default();
        let start = Instant::now();

        for _ in 0..LOG_ERROR_BURST_CAPACITY + 4 {
            limits.admit(DesktopLogLevel::Error, start);
        }

        assert_eq!(
            limits.admit(DesktopLogLevel::Info, start),
            LogAdmission::Write { dropped: 4 }
        );

        // A fifth of a second refills one error token at five per second.
        let later = start + Duration::from_millis(200);
        assert_eq!(
            limits.admit(DesktopLogLevel::Error, later),
            LogAdmission::Write { dropped: 0 }
        );
        assert_eq!(
            limits.admit(DesktopLogLevel::Error, later),
            LogAdmission::Drop
        );
    }

    #[test]
    fn rate_limiter_allows_a_burst_then_refills_over_time() {
        let mut limits = LogLimits::default();
        let start = Instant::now();

        for _ in 0..LOG_BURST_CAPACITY {
            assert_eq!(
                limits.admit(DesktopLogLevel::Info, start),
                LogAdmission::Write { dropped: 0 }
            );
        }
        assert_eq!(
            limits.admit(DesktopLogLevel::Info, start),
            LogAdmission::Drop
        );
        assert_eq!(
            limits.admit(DesktopLogLevel::Info, start),
            LogAdmission::Drop
        );

        // Half a second refills five tokens at ten entries per second.
        let later = start + Duration::from_millis(500);
        assert_eq!(
            limits.admit(DesktopLogLevel::Info, later),
            LogAdmission::Write { dropped: 2 }
        );
        for _ in 0..4 {
            assert_eq!(
                limits.admit(DesktopLogLevel::Info, later),
                LogAdmission::Write { dropped: 0 }
            );
        }
        assert_eq!(
            limits.admit(DesktopLogLevel::Info, later),
            LogAdmission::Drop
        );
    }

    #[test]
    fn rate_limiter_never_holds_more_than_one_burst() {
        let mut limits = LogLimits::default();
        let start = Instant::now();
        assert_eq!(
            limits.admit(DesktopLogLevel::Info, start),
            LogAdmission::Write { dropped: 0 }
        );

        let much_later = start + Duration::from_secs(3600);
        for _ in 0..LOG_BURST_CAPACITY {
            assert_eq!(
                limits.admit(DesktopLogLevel::Info, much_later),
                LogAdmission::Write { dropped: 0 }
            );
        }
        assert_eq!(
            limits.admit(DesktopLogLevel::Info, much_later),
            LogAdmission::Drop
        );
    }

    #[test]
    fn rate_limiter_ignores_a_clock_that_goes_backwards() {
        let mut limits = LogLimits::default();
        let start = Instant::now() + Duration::from_secs(10);

        for _ in 0..LOG_BURST_CAPACITY {
            limits.admit(DesktopLogLevel::Info, start);
        }

        assert_eq!(
            limits.admit(DesktopLogLevel::Info, start - Duration::from_secs(5)),
            LogAdmission::Drop
        );
    }
}
