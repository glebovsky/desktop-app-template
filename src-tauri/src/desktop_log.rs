use serde::Deserialize;
use std::sync::{Mutex, PoisonError};
use std::time::Instant;

/// Log target of every entry forwarded from the webview.
pub const WEBVIEW_LOG_TARGET: &str = "webview";

/// Longest message written to the log, in bytes, including the truncation marker.
pub const MAX_LOG_MESSAGE_BYTES: usize = 8 * 1024;

const TRUNCATION_MARKER: &str = "... [truncated]";

/// Entries the webview may write in one burst before the rate limit applies.
pub const LOG_BURST_CAPACITY: u32 = 50;

/// Entries per second the webview may write once the burst is spent.
pub const LOG_REFILL_PER_SECOND: u32 = 10;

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
    tokens: f64,
    last_refill: Option<Instant>,
    dropped: u64,
}

impl Default for LogRateLimiter {
    fn default() -> Self {
        Self {
            tokens: f64::from(LOG_BURST_CAPACITY),
            last_refill: None,
            dropped: 0,
        }
    }
}

impl LogRateLimiter {
    fn admit(&mut self, now: Instant) -> LogAdmission {
        if let Some(last_refill) = self.last_refill {
            let elapsed = now.saturating_duration_since(last_refill).as_secs_f64();
            self.tokens = (self.tokens + elapsed * f64::from(LOG_REFILL_PER_SECOND))
                .min(f64::from(LOG_BURST_CAPACITY));
        }
        self.last_refill = Some(now);

        if self.tokens < 1.0 {
            self.dropped += 1;
            return LogAdmission::Drop;
        }

        self.tokens -= 1.0;
        LogAdmission::Write {
            dropped: std::mem::take(&mut self.dropped),
        }
    }
}

/// Rate-limit state of the `desktop_log` command.
#[derive(Debug, Default)]
pub struct DesktopLogState {
    limiter: Mutex<LogRateLimiter>,
}

impl DesktopLogState {
    fn admit(&self, now: Instant) -> LogAdmission {
        self.limiter
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .admit(now)
    }
}

fn write_webview_log(state: &DesktopLogState, now: Instant, level: DesktopLogLevel, message: &str) {
    let LogAdmission::Write { dropped } = state.admit(now) else {
        return;
    };

    if dropped > 0 {
        log::warn!(
            target: WEBVIEW_LOG_TARGET,
            "{dropped} webview log entries dropped by the rate limit"
        );
    }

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
/// [`LOG_REFILL_PER_SECOND`], are dropped. The next entry that gets through is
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
        for _ in 2..LOG_BURST_CAPACITY + 3 {
            write_webview_log(&state, start, DesktopLogLevel::Info, "storm");
        }
        // One token is back after a tenth of a second at ten entries per second.
        write_webview_log(
            &state,
            start + Duration::from_millis(100),
            DesktopLogLevel::Error,
            "after the storm",
        );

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
            (LOG_BURST_CAPACITY - 2) as usize
        );
        assert_eq!(
            webview_records[webview_records.len() - 2..],
            [
                (
                    log::Level::Warn,
                    "3 webview log entries dropped by the rate limit"
                ),
                (log::Level::Error, "after the storm"),
            ]
        );
    }

    #[test]
    fn rate_limiter_allows_a_burst_then_refills_over_time() {
        let mut limiter = LogRateLimiter::default();
        let start = Instant::now();

        for _ in 0..LOG_BURST_CAPACITY {
            assert_eq!(limiter.admit(start), LogAdmission::Write { dropped: 0 });
        }
        assert_eq!(limiter.admit(start), LogAdmission::Drop);
        assert_eq!(limiter.admit(start), LogAdmission::Drop);

        // Half a second refills five tokens at ten entries per second.
        let later = start + Duration::from_millis(500);
        assert_eq!(limiter.admit(later), LogAdmission::Write { dropped: 2 });
        for _ in 0..4 {
            assert_eq!(limiter.admit(later), LogAdmission::Write { dropped: 0 });
        }
        assert_eq!(limiter.admit(later), LogAdmission::Drop);
    }

    #[test]
    fn rate_limiter_never_holds_more_than_one_burst() {
        let mut limiter = LogRateLimiter::default();
        let start = Instant::now();
        assert_eq!(limiter.admit(start), LogAdmission::Write { dropped: 0 });

        let much_later = start + Duration::from_secs(3600);
        for _ in 0..LOG_BURST_CAPACITY {
            assert_eq!(
                limiter.admit(much_later),
                LogAdmission::Write { dropped: 0 }
            );
        }
        assert_eq!(limiter.admit(much_later), LogAdmission::Drop);
    }

    #[test]
    fn rate_limiter_ignores_a_clock_that_goes_backwards() {
        let mut limiter = LogRateLimiter::default();
        let start = Instant::now() + Duration::from_secs(10);

        for _ in 0..LOG_BURST_CAPACITY {
            limiter.admit(start);
        }

        assert_eq!(
            limiter.admit(start - Duration::from_secs(5)),
            LogAdmission::Drop
        );
    }
}
