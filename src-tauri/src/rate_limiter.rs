use std::time::Instant;

/// Token bucket that bounds how often the webview can make a command do work.
///
/// It starts full, so `capacity` calls pass in a burst. After that it refills
/// at `refill_per_second` and never holds more than `capacity`. The caller
/// passes the time in, which keeps the bucket testable without sleeping.
#[derive(Debug)]
pub struct TokenBucket {
    capacity: f64,
    refill_per_second: f64,
    tokens: f64,
    last_refill: Option<Instant>,
}

impl TokenBucket {
    pub fn new(capacity: u32, refill_per_second: u32) -> Self {
        Self {
            capacity: f64::from(capacity),
            refill_per_second: f64::from(refill_per_second),
            tokens: f64::from(capacity),
            last_refill: None,
        }
    }

    /// Takes one token when there is one. Returns `false` when the bucket is
    /// empty, and the call must then be refused.
    pub fn try_take(&mut self, now: Instant) -> bool {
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

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;

    #[test]
    fn allows_one_burst_then_refills_at_the_configured_rate() {
        let start = Instant::now();
        let mut bucket = TokenBucket::new(3, 2);

        assert!((0..3).all(|_| bucket.try_take(start)));
        assert!(!bucket.try_take(start));

        // Half a second refills one token at two per second.
        let later = start + Duration::from_millis(500);
        assert!(bucket.try_take(later));
        assert!(!bucket.try_take(later));
    }

    #[test]
    fn never_holds_more_than_one_burst() {
        let start = Instant::now();
        let mut bucket = TokenBucket::new(2, 1);
        assert!(bucket.try_take(start));

        let much_later = start + Duration::from_secs(3600);
        assert!((0..2).all(|_| bucket.try_take(much_later)));
        assert!(!bucket.try_take(much_later));
    }

    #[test]
    fn ignores_a_clock_that_goes_backwards() {
        let start = Instant::now() + Duration::from_secs(10);
        let mut bucket = TokenBucket::new(1, 1);

        assert!(bucket.try_take(start));
        assert!(!bucket.try_take(start - Duration::from_secs(5)));
    }
}
