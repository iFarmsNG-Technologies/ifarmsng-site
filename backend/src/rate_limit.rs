//! Limits how many inquiries one address can send. Counts live in memory, so
//! they reset on restart and are not shared between server instances.

use std::{
    collections::HashMap,
    net::IpAddr,
    sync::Mutex,
    time::{Duration, Instant},
};

pub struct RateLimiter {
    max: u32,
    window: Duration,
    state: Mutex<State>,
}

struct State {
    /// Start of the current window and requests seen in it, per address.
    clients: HashMap<IpAddr, (Instant, u32)>,
    last_cleanup: Instant,
}

impl RateLimiter {
    pub fn new(max: u32, window: Duration) -> Self {
        Self {
            max,
            window,
            state: Mutex::new(State {
                clients: HashMap::new(),
                last_cleanup: Instant::now(),
            }),
        }
    }

    /// Counts a request and returns whether it is within the limit.
    pub fn allow(&self, ip: IpAddr) -> bool {
        self.allow_at(ip, Instant::now())
    }

    fn allow_at(&self, ip: IpAddr, now: Instant) -> bool {
        let expired = |start: Instant| now.duration_since(start) >= self.window;
        let mut state = self.state.lock().unwrap();

        if expired(state.last_cleanup) {
            state.clients.retain(|_, (start, _)| !expired(*start));
            state.last_cleanup = now;
        }

        let (start, count) = state.clients.entry(client_key(ip)).or_insert((now, 0));
        if expired(*start) {
            (*start, *count) = (now, 0);
        }
        if *count >= self.max {
            return false;
        }
        *count += 1;
        true
    }
}

/// One IPv6 customer usually controls a whole /64, so count that as one client.
fn client_key(ip: IpAddr) -> IpAddr {
    match ip.to_canonical() {
        IpAddr::V6(v6) => IpAddr::V6((u128::from(v6) >> 64 << 64).into()),
        v4 => v4,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn limits_each_client_and_resets_after_the_window() {
        let limiter = RateLimiter::new(2, Duration::from_secs(60));
        let start = Instant::now();
        let (a, b) = ("192.0.2.1".parse().unwrap(), "192.0.2.2".parse().unwrap());

        assert!(limiter.allow_at(a, start));
        assert!(limiter.allow_at(a, start));
        assert!(!limiter.allow_at(a, start + Duration::from_secs(59)));
        assert!(limiter.allow_at(b, start));
        assert!(limiter.allow_at(a, start + Duration::from_secs(60)));
    }

    #[test]
    fn treats_an_ipv6_network_as_one_client() {
        let key = |s: &str| client_key(s.parse().unwrap());
        assert_eq!(key("2001:db8:0:1::1"), key("2001:db8:0:1:ffff::9"));
        assert_ne!(key("2001:db8:0:1::1"), key("2001:db8:0:2::1"));
        assert_eq!(key("::ffff:192.0.2.1"), key("192.0.2.1"));
    }
}
