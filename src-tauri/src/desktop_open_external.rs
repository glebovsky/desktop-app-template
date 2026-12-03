use crate::rate_limiter::TokenBucket;
use serde::Serialize;
use std::sync::{Mutex, PoisonError};
use std::time::Instant;
use tauri::Url;

/// URL schemes the webview may hand to the system default handler. The
/// TypeScript check in `src/app/services/external-url.ts` allows the same two.
pub const ALLOWED_EXTERNAL_SCHEMES: [&str; 2] = ["https", "mailto"];

/// Longest URL the command accepts, in bytes. It applies to the string the
/// webview sent and to the normalized URL, which can be longer. A longer URL
/// is rejected, never cut. `MAX_EXTERNAL_URL_BYTES` in `external-url.ts` is the
/// same number.
pub const MAX_EXTERNAL_URL_BYTES: usize = 2048;

/// URLs the webview may open in one burst before the rate limit applies.
pub const OPEN_EXTERNAL_BURST_CAPACITY: u32 = 5;

/// URLs per second once the burst is spent.
pub const OPEN_EXTERNAL_REFILL_PER_SECOND: u32 = 1;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum OpenExternalErrorCode {
    InvalidUrl,
    UrlTooLong,
    SchemeNotAllowed,
    RateLimited,
    OpenFailed,
}

/// Error returned to the webview. Every message is fixed text: nothing from
/// the URL or from the system opener crosses IPC, because the TypeScript
/// adapter writes the message to the log.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenExternalError {
    pub code: OpenExternalErrorCode,
    pub message: &'static str,
}

impl OpenExternalError {
    const fn invalid_url() -> Self {
        Self {
            code: OpenExternalErrorCode::InvalidUrl,
            message: "The URL could not be parsed",
        }
    }

    const fn url_too_long() -> Self {
        Self {
            code: OpenExternalErrorCode::UrlTooLong,
            message: "The URL is longer than 2048 bytes",
        }
    }

    const fn scheme_not_allowed() -> Self {
        Self {
            code: OpenExternalErrorCode::SchemeNotAllowed,
            message: "Only https: and mailto: URLs can be opened",
        }
    }

    const fn rate_limited() -> Self {
        Self {
            code: OpenExternalErrorCode::RateLimited,
            message: "Too many external URLs were opened in a short time",
        }
    }

    const fn open_failed() -> Self {
        Self {
            code: OpenExternalErrorCode::OpenFailed,
            message: "The system could not open the URL",
        }
    }
}

/// Parses a URL sent by the webview and returns it only when it fits in
/// [`MAX_EXTERNAL_URL_BYTES`] and its scheme is in [`ALLOWED_EXTERNAL_SCHEMES`].
///
/// The webview is not trusted, so this repeats the check the TypeScript adapter
/// already made. The length is checked before parsing, so an oversized string
/// is never parsed. The caller opens the returned, normalized URL and never the
/// raw input, so the system handler receives exactly the string validated here.
pub fn validate_external_url(url: &str) -> Result<Url, OpenExternalError> {
    if url.len() > MAX_EXTERNAL_URL_BYTES {
        return Err(OpenExternalError::url_too_long());
    }

    let parsed = Url::parse(url).map_err(|_| OpenExternalError::invalid_url())?;

    if !ALLOWED_EXTERNAL_SCHEMES.contains(&parsed.scheme()) {
        return Err(OpenExternalError::scheme_not_allowed());
    }

    // Normalizing percent-encodes some characters, so the result can outgrow
    // an input that was within the limit.
    if parsed.as_str().len() > MAX_EXTERNAL_URL_BYTES {
        return Err(OpenExternalError::url_too_long());
    }

    Ok(parsed)
}

/// Rate-limit state of the `desktop_open_external` command.
#[derive(Debug)]
pub struct DesktopOpenExternalState {
    limiter: Mutex<TokenBucket>,
}

impl Default for DesktopOpenExternalState {
    fn default() -> Self {
        Self {
            limiter: Mutex::new(TokenBucket::new(
                OPEN_EXTERNAL_BURST_CAPACITY,
                OPEN_EXTERNAL_REFILL_PER_SECOND,
            )),
        }
    }
}

impl DesktopOpenExternalState {
    fn try_take(&self, now: Instant) -> bool {
        self.limiter
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .try_take(now)
    }
}

/// What the Rust log may say about a failed open: the error kind, never the
/// error text. The `open` crate formats a failed launcher as its full command
/// line, which ends with the URL.
fn failure_kind(error: &tauri_plugin_opener::Error) -> String {
    match error {
        tauri_plugin_opener::Error::Io(error) => format!("io error, {:?}", error.kind()),
        _ => "opener error".to_owned(),
    }
}

/// Validates `url`, takes one rate-limit token, and hands the normalized URL
/// to `launch`. A rejected URL costs no token, so a page that sends bad URLs
/// cannot use up the allowance of a valid one.
fn open_external_url(
    state: &DesktopOpenExternalState,
    now: Instant,
    url: &str,
    launch: impl FnOnce(&str) -> Result<(), tauri_plugin_opener::Error>,
) -> Result<(), OpenExternalError> {
    let target = validate_external_url(url)?;

    if !state.try_take(now) {
        return Err(OpenExternalError::rate_limited());
    }

    launch(target.as_str()).map_err(|error| {
        // At most one line per token, so the rate limit bounds these too.
        log::warn!(
            "desktop_open_external: the system opener failed ({})",
            failure_kind(&error)
        );
        OpenExternalError::open_failed()
    })
}

/// Opens an `https:` or `mailto:` URL in the system default handler.
///
/// The webview may open [`OPEN_EXTERNAL_BURST_CAPACITY`] URLs in a burst and
/// [`OPEN_EXTERNAL_REFILL_PER_SECOND`] per second after that. A call beyond
/// the limit returns `rateLimited` and opens nothing.
///
/// A rejected URL is reported to the caller and not logged here: the webview
/// could otherwise fill the log file by calling this command in a loop, past
/// the rate limit `desktop_log` applies. The TypeScript adapter records the
/// rejection through the rate-limited `LogService`.
#[tauri::command]
pub(crate) async fn desktop_open_external(
    state: tauri::State<'_, DesktopOpenExternalState>,
    url: String,
) -> Result<(), OpenExternalError> {
    open_external_url(&state, Instant::now(), &url, |target| {
        tauri_plugin_opener::open_url(target, None::<&str>)
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;

    fn rejection(url: &str) -> OpenExternalErrorCode {
        validate_external_url(url)
            .expect_err("the URL must be rejected")
            .code
    }

    #[test]
    fn allows_https_urls() {
        let url = validate_external_url("https://example.com/docs?page=2#intro")
            .expect("https must be allowed");

        assert_eq!(url.as_str(), "https://example.com/docs?page=2#intro");
    }

    #[test]
    fn allows_mailto_urls() {
        let url = validate_external_url("mailto:hello@example.com?subject=Hi")
            .expect("mailto must be allowed");

        assert_eq!(url.as_str(), "mailto:hello@example.com?subject=Hi");
    }

    #[test]
    fn returns_the_normalized_url() {
        let url = validate_external_url("  HTTPS://Example.COM  ").expect("https must be allowed");

        assert_eq!(url.as_str(), "https://example.com/");
    }

    #[test]
    fn rejects_every_other_scheme() {
        for url in [
            "http://example.com",
            "file:///etc/passwd",
            "javascript:alert(1)",
            "data:text/html,<script>alert(1)</script>",
            "tel:+15555550100",
            "ftp://example.com/file",
            "myapp://open",
            "tauri://localhost",
            "about:blank",
            "blob:https://example.com/7f8a1b",
        ] {
            assert_eq!(
                rejection(url),
                OpenExternalErrorCode::SchemeNotAllowed,
                "{url}"
            );
        }
    }

    #[test]
    fn rejects_malformed_urls() {
        for url in [
            "",
            "   ",
            "example.com",
            "/relative/path",
            "https://",
            "https://exa mple.com",
            "://example.com",
        ] {
            assert_eq!(rejection(url), OpenExternalErrorCode::InvalidUrl, "{url:?}");
        }
    }

    #[test]
    fn does_not_treat_a_scheme_inside_the_url_as_the_scheme() {
        assert_eq!(
            rejection("javascript:https://example.com"),
            OpenExternalErrorCode::SchemeNotAllowed
        );
        assert_eq!(
            rejection("http://example.com/?next=https://example.com"),
            OpenExternalErrorCode::SchemeNotAllowed
        );
    }

    #[test]
    fn rejects_a_url_longer_than_the_limit_before_parsing_it() {
        let prefix = "https://example.com/";
        let at_limit = format!(
            "{prefix}{}",
            "a".repeat(MAX_EXTERNAL_URL_BYTES - prefix.len())
        );
        let over_limit = format!("{at_limit}a");

        assert_eq!(at_limit.len(), MAX_EXTERNAL_URL_BYTES);
        assert_eq!(
            validate_external_url(&at_limit)
                .expect("a URL at the limit is allowed")
                .as_str(),
            at_limit
        );
        assert_eq!(rejection(&over_limit), OpenExternalErrorCode::UrlTooLong);
        // Not a URL at all, yet the length is what gets reported.
        assert_eq!(
            rejection(&"x".repeat(MAX_EXTERNAL_URL_BYTES + 1)),
            OpenExternalErrorCode::UrlTooLong
        );
        assert_eq!(
            rejection(&format!("https://example.com/{}", "a".repeat(1_000_000))),
            OpenExternalErrorCode::UrlTooLong
        );
    }

    #[test]
    fn counts_the_limit_in_bytes() {
        // 1024 two-byte characters are 2048 bytes but only 1024 characters.
        let padding = "\u{e9}".repeat(MAX_EXTERNAL_URL_BYTES / 2);

        assert_eq!(
            rejection(&format!("https://example.com/{padding}")),
            OpenExternalErrorCode::UrlTooLong
        );
    }

    #[test]
    fn rejects_a_url_that_outgrows_the_limit_when_normalized() {
        // Each space becomes `%20`, so 1000 input bytes become 3000. The
        // trailing `a` keeps the parser from trimming the spaces.
        let url = format!("https://example.com/{}a", " ".repeat(1000));

        assert!(url.len() <= MAX_EXTERNAL_URL_BYTES);
        assert_eq!(rejection(&url), OpenExternalErrorCode::UrlTooLong);
    }

    fn launch_ok(_: &str) -> Result<(), tauri_plugin_opener::Error> {
        Ok(())
    }

    #[test]
    fn hands_the_normalized_url_to_the_launcher() {
        let state = DesktopOpenExternalState::default();
        let mut launched = Vec::new();

        let result = open_external_url(&state, Instant::now(), " HTTPS://Example.com ", |url| {
            launched.push(url.to_owned());
            Ok(())
        });

        assert_eq!(result, Ok(()));
        assert_eq!(launched, ["https://example.com/"]);
    }

    #[test]
    fn allows_one_burst_then_refuses_until_a_token_refills() {
        let state = DesktopOpenExternalState::default();
        let start = Instant::now();
        let mut launches = 0;
        let mut open = |now| {
            open_external_url(&state, now, "https://example.com", |_| {
                launches += 1;
                Ok(())
            })
        };

        for _ in 0..OPEN_EXTERNAL_BURST_CAPACITY {
            assert_eq!(open(start), Ok(()));
        }
        assert_eq!(
            open(start).map_err(|error| error.code),
            Err(OpenExternalErrorCode::RateLimited)
        );
        assert_eq!(
            open(start + Duration::from_millis(900)).map_err(|error| error.code),
            Err(OpenExternalErrorCode::RateLimited)
        );

        // One second after the burst, one more URL opens.
        assert_eq!(open(start + Duration::from_secs(1)), Ok(()));
        assert_eq!(
            open(start + Duration::from_secs(1)).map_err(|error| error.code),
            Err(OpenExternalErrorCode::RateLimited)
        );
        assert_eq!(launches, OPEN_EXTERNAL_BURST_CAPACITY + 1);
    }

    #[test]
    fn a_rejected_url_opens_nothing_and_costs_no_token() {
        let state = DesktopOpenExternalState::default();
        let now = Instant::now();

        for _ in 0..100 {
            let result = open_external_url(&state, now, "http://example.com", |_| {
                panic!("a rejected URL must not reach the launcher")
            });
            assert_eq!(
                result.map_err(|error| error.code),
                Err(OpenExternalErrorCode::SchemeNotAllowed)
            );
        }

        for _ in 0..OPEN_EXTERNAL_BURST_CAPACITY {
            assert_eq!(
                open_external_url(&state, now, "https://example.com", launch_ok),
                Ok(())
            );
        }
    }

    #[test]
    fn a_launcher_failure_returns_fixed_text_with_no_part_of_the_url() {
        let state = DesktopOpenExternalState::default();
        let url = "https://secret-host.example/private/path?token=s3cr3t#frag";

        // The text the `open` crate produces for a launcher that exits non-zero.
        let error = open_external_url(&state, Instant::now(), url, |target| {
            Err(tauri_plugin_opener::Error::Io(std::io::Error::other(
                format!("Launcher \"/usr/bin/open\" \"--\" \"{target}\" failed with ExitStatus(1)"),
            )))
        })
        .expect_err("the launcher failed");

        assert_eq!(error, OpenExternalError::open_failed());
        assert_eq!(error.message, "The system could not open the URL");

        let serialized = serde_json::to_string(&error).expect("the error serializes");
        for leaked in [
            "secret-host",
            "example",
            "private",
            "token",
            "s3cr3t",
            "frag",
            "https",
            "/usr/bin/open",
            "Launcher",
            "ExitStatus",
        ] {
            assert!(!serialized.contains(leaked), "{leaked} in {serialized}");
        }
    }

    #[test]
    fn the_logged_failure_kind_leaves_the_error_text_out() {
        let io_error = tauri_plugin_opener::Error::Io(std::io::Error::new(
            std::io::ErrorKind::NotFound,
            "Launcher \"/usr/bin/open\" \"--\" \"https://example.com/?token=s3cr3t\" failed",
        ));
        let other_error = tauri_plugin_opener::Error::UnknownProgramName(
            "https://example.com/?token=s3cr3t".to_owned(),
        );

        assert_eq!(failure_kind(&io_error), "io error, NotFound");
        assert_eq!(failure_kind(&other_error), "opener error");
    }

    #[test]
    fn serializes_every_error_with_a_camel_case_code_and_fixed_text() {
        let serialized =
            |error: OpenExternalError| serde_json::to_value(&error).expect("the error serializes");

        assert_eq!(
            serialized(OpenExternalError::scheme_not_allowed()),
            serde_json::json!({
                "code": "schemeNotAllowed",
                "message": "Only https: and mailto: URLs can be opened",
            })
        );
        assert_eq!(
            serialized(OpenExternalError::invalid_url())["code"],
            "invalidUrl"
        );
        assert_eq!(
            serialized(OpenExternalError::url_too_long())["code"],
            "urlTooLong"
        );
        assert_eq!(
            serialized(OpenExternalError::rate_limited())["code"],
            "rateLimited"
        );
        assert_eq!(
            serialized(OpenExternalError::open_failed())["code"],
            "openFailed"
        );
    }
}
