#![cfg_attr(not(test), no_std)]

#[cfg(not(test))]
#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    core::arch::wasm32::unreachable()
}

const DAY: u32 = 86400;
const INVALID: u32 = u32::MAX;

#[no_mangle]
pub extern "C" fn retry_seconds(failures: u32) -> u32 {
    match failures {
        0 => 900,
        1 => 3600,
        2 => 21600,
        _ => DAY,
    }
}

// The host fills this fixed buffer synchronously before invoking the parser.
static mut INPUT: [u8; 4096] = [0; 4096];

#[no_mangle]
pub extern "C" fn input() -> *mut u8 {
    core::ptr::addr_of_mut!(INPUT).cast()
}

#[no_mangle]
pub extern "C" fn valid_token(len: usize) -> bool {
    if !(1..=4096).contains(&len) {
        return false;
    }
    // SAFETY: single-threaded module, bounded length, no calls into the host.
    unsafe { INPUT[..len].iter().all(u8::is_ascii_alphanumeric) }
}

#[no_mangle]
pub extern "C" fn parse(len: usize) -> u32 {
    if !(7..=12).contains(&len) {
        return INVALID;
    }
    // SAFETY: same invariants as valid_token.
    parse_time(unsafe { &INPUT[..len] }).unwrap_or(INVALID)
}

fn parse_time(s: &[u8]) -> Option<u32> {
    fn number(part: &[u8]) -> Option<u32> {
        part.iter().try_fold(0u32, |n, &c| {
            if c.is_ascii_digit() {
                Some(n * 10 + u32::from(c - b'0'))
            } else {
                None
            }
        })
    }
    let mut parts = s.split(|&c| c == b':');
    let (h, m, s) = (parts.next()?, parts.next()?, parts.next()?);
    if !(1..=6).contains(&h.len()) || m.len() != 2 || s.len() != 2 || parts.next().is_some() {
        return None;
    }
    let (m, s) = (number(m)?, number(s)?);
    if m > 59 || s > 59 {
        return None;
    }
    Some(number(h)? * 3600 + m * 60 + s)
}

// Return codes form the ABI with service/worker.js.
#[repr(u32)]
#[derive(Debug, PartialEq)]
pub enum Step {
    Unverified,
    Expired,
    Healthy,
    Reset,
    Verify,
    Renewed,
    SessionChanged,
}

#[no_mangle]
pub extern "C" fn advance(
    stage: u32,
    same_session: bool,
    success: bool,
    before: u32,
    current: u32,
) -> Step {
    use Step::*;
    if !same_session {
        return SessionChanged;
    }
    if !success {
        return Unverified;
    }
    match stage {
        0 if current == INVALID => Unverified,
        0 if current == 0 => Expired,
        0 if current > 7 * DAY => Healthy,
        0 => Reset,
        1 if (1..=7 * DAY).contains(&before) => Verify,
        2 if (1..=7 * DAY).contains(&before) && current != INVALID && current > before + 60 => {
            Renewed
        }
        _ => Unverified,
    }
}

#[cfg(test)]
mod tests {
    use super::{Step::*, *};
    #[test]
    fn boundaries() {
        for (t, want) in [
            (0, Expired),
            (1, Reset),
            (604800, Reset),
            (604801, Healthy),
            (INVALID, Unverified),
        ] {
            assert_eq!(advance(0, true, true, 0, t), want);
        }
        assert_eq!(advance(1, true, true, 1, 0), Verify);
        assert_eq!(advance(2, true, true, 1, 61), Unverified);
        assert_eq!(advance(2, true, true, 1, 62), Renewed);
        assert_eq!(advance(2, true, true, 1, INVALID), Unverified);
    }
    #[test]
    fn fail_closed() {
        for stage in 0..3 {
            assert_eq!(advance(stage, false, true, 1, 300), SessionChanged);
            assert_eq!(advance(stage, true, false, 1, 300), Unverified);
        }
        assert_eq!(parse_time(b"999999:59:59"), Some(3599999999));
        assert_eq!(parse_time(b"1:60:00"), None);
        assert_eq!(parse_time(b"/:00:00"), None);
        assert_eq!(
            [0, 1, 2, 3, 99].map(retry_seconds_wrapper),
            [900, 3600, 21600, 86400, 86400]
        );
    }
    fn retry_seconds_wrapper(x: u32) -> u32 {
        retry_seconds(x)
    }
}
