//! A scanner for Rex's own operating system command, program activity
//! (OSC 7501), which libghostty does not know. It also reads the other
//! commands Rex cares about (directory, prompt marks, notifications,
//! progress) for tests and tools; the server takes those from libghostty.
//! It sees the bytes in chunks split anywhere and keeps only what it needs.

use crate::proto::Activity;

/// An OSC the server acts on.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Osc {
    /// OSC 7: `file://host/path`.
    Cwd(String),
    /// OSC 133 A (prompt start) or B (command start ends the prompt).
    PromptStart,
    CommandStart,
    /// OSC 133 D: a command finished with this code.
    CommandEnd(Option<i32>),
    /// OSC 9 (body) and OSC 777;notify;title;body.
    Notify { title: Option<String>, body: String },
    /// OSC 9;4;state;percent. `None` hides progress.
    Progress(Option<u8>),
    /// OSC 7501;state[;message].
    Activity { activity: Activity, message: Option<String> },
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum State {
    Ground,
    Esc,
    Osc,
    OscEsc,
}

/// Longest OSC payload kept; longer ones (an inline image) are skipped.
const MAX_PAYLOAD: usize = 8 * 1024;

#[derive(Debug)]
pub struct OscScanner {
    state: State,
    buf: Vec<u8>,
    overflow: bool,
}

impl Default for OscScanner {
    fn default() -> Self {
        Self::new()
    }
}

impl OscScanner {
    pub fn new() -> Self {
        Self { state: State::Ground, buf: Vec::new(), overflow: false }
    }

    /// Scans `bytes`, pushing every recognised OSC to `out`.
    pub fn scan(&mut self, bytes: &[u8], out: &mut Vec<Osc>) {
        let mut i = 0;
        while i < bytes.len() {
            if self.state == State::Ground {
                // Text between escapes is most of the output: skip to the
                // next ESC eight bytes at a time.
                match find_esc(&bytes[i..]) {
                    Some(k) => i += k,
                    None => return,
                }
            }
            let b = bytes[i];
            i += 1;
            match self.state {
                State::Ground => {
                    // Only the 7-bit form: a C1 OSC byte is part of UTF-8 text.
                    if b == 0x1b {
                        self.state = State::Esc;
                    }
                }
                State::Esc => {
                    if b == b']' {
                        self.state = State::Osc;
                        self.buf.clear();
                        self.overflow = false;
                    } else if b == 0x1b {
                        self.state = State::Esc;
                    } else {
                        self.state = State::Ground;
                    }
                }
                State::Osc => match b {
                    0x07 => self.finish(out),
                    0x1b => self.state = State::OscEsc,
                    0x18 | 0x1a => self.state = State::Ground,
                    _ => self.push(b),
                },
                State::OscEsc => {
                    if b == b'\\' {
                        self.finish(out);
                    } else {
                        // ESC inside an OSC that is not ST: abandon it, as
                        // terminals do, and treat this as a new escape.
                        self.state = if b == b']' {
                            self.buf.clear();
                            self.overflow = false;
                            State::Osc
                        } else {
                            State::Ground
                        };
                    }
                }
            }
        }
    }

    fn push(&mut self, b: u8) {
        if self.buf.len() < MAX_PAYLOAD {
            self.buf.push(b);
        } else {
            self.overflow = true;
        }
    }

    fn finish(&mut self, out: &mut Vec<Osc>) {
        self.state = State::Ground;
        if self.overflow {
            return;
        }
        let text = String::from_utf8_lossy(&self.buf).into_owned();
        if let Some(osc) = parse(&text) {
            out.push(osc);
        }
    }
}

/// The index of the first ESC in `s`.
fn find_esc(s: &[u8]) -> Option<usize> {
    const LO: u64 = 0x0101_0101_0101_0101;
    const HI: u64 = 0x8080_8080_8080_8080;
    const ESC: u64 = 0x1b * LO;
    let mut i = 0;
    while i + 8 <= s.len() {
        let x = u64::from_le_bytes(s[i..i + 8].try_into().unwrap()) ^ ESC;
        // The lowest flagged byte is the first one equal to ESC.
        let t = x.wrapping_sub(LO) & !x & HI;
        if t != 0 {
            return Some(i + (t.trailing_zeros() / 8) as usize);
        }
        i += 8;
    }
    s[i..].iter().position(|&b| b == 0x1b).map(|k| i + k)
}

fn parse(text: &str) -> Option<Osc> {
    let (code, rest) = text.split_once(';').unwrap_or((text, ""));
    match code {
        "7" => parse_cwd(rest).map(Osc::Cwd),
        "133" => {
            let mut parts = rest.split(';');
            match parts.next()? {
                "A" => Some(Osc::PromptStart),
                "B" => Some(Osc::CommandStart),
                "C" => None,
                "D" => Some(Osc::CommandEnd(parts.next().and_then(|c| c.parse().ok()))),
                _ => None,
            }
        }
        "9" => {
            if let Some(progress) = rest.strip_prefix("4;") {
                let mut parts = progress.split(';');
                let state: u8 = parts.next()?.parse().ok()?;
                let pct: Option<u8> = parts.next().and_then(|p| p.parse().ok());
                return Some(Osc::Progress(match state {
                    0 => None,
                    // 1 normal, 2 error, 3 indeterminate, 4 paused.
                    3 => Some(pct.unwrap_or(0).min(100)),
                    _ => Some(pct.unwrap_or(0).min(100)),
                }));
            }
            // ConEmu's other OSC 9 forms are numbers; a notification is text.
            if rest.is_empty() || rest.split(';').next().is_some_and(|p| p.parse::<u32>().is_ok()) {
                return None;
            }
            Some(Osc::Notify { title: None, body: rest.to_owned() })
        }
        "777" => {
            let mut parts = rest.splitn(3, ';');
            if parts.next()? != "notify" {
                return None;
            }
            let title = parts.next().map(str::to_owned).filter(|t| !t.is_empty());
            let body = parts.next().unwrap_or_default().to_owned();
            Some(Osc::Notify { title, body })
        }
        "7501" => {
            let (state, message) = match rest.split_once(';') {
                Some((s, m)) => (s, Some(m.to_owned()).filter(|m| !m.is_empty())),
                None => (rest, None),
            };
            // Accept `state=working` as well as the bare word.
            let state = state.strip_prefix("state=").unwrap_or(state);
            Some(Osc::Activity { activity: Activity::parse(state)?, message })
        }
        _ => None,
    }
}

/// The path of an OSC 7 URI (`file://host/path`) or a plain path.
pub fn parse_cwd(uri: &str) -> Option<String> {
    let path = if let Some(rest) = uri.strip_prefix("file://") {
        // Drop the host.
        let slash = rest.find('/')?;
        &rest[slash..]
    } else if uri.starts_with('/') || uri.chars().nth(1) == Some(':') {
        uri
    } else {
        return None;
    };
    let decoded = percent_decode(path);
    // `/C:/Users` on Windows.
    let trimmed = if decoded.len() > 2
        && decoded.starts_with('/')
        && decoded.as_bytes()[2] == b':'
    {
        decoded[1..].to_owned()
    } else {
        decoded
    };
    Some(trimmed)
}

fn percent_decode(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let Ok(v) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
                out.push(v);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_escapes_anywhere() {
        for len in 0..40 {
            for at in 0..len {
                let mut v = vec![b'a'; len];
                v[at] = 0x1b;
                if at + 3 < len {
                    v[at + 3] = 0x1b;
                }
                assert_eq!(find_esc(&v), Some(at), "len {len} at {at}");
            }
            assert_eq!(find_esc(&vec![0x9b; len]), None);
        }
    }

    fn scan_all(chunks: &[&[u8]]) -> Vec<Osc> {
        let mut s = OscScanner::new();
        let mut out = Vec::new();
        for c in chunks {
            s.scan(c, &mut out);
        }
        out
    }

    #[test]
    fn cwd_split_across_chunks() {
        let out = scan_all(&[b"hi\x1b]7;file://box/home/me%20x", b"/src\x07more"]);
        assert_eq!(out, vec![Osc::Cwd("/home/me x/src".into())]);
    }

    #[test]
    fn windows_cwd() {
        let out = scan_all(&[b"\x1b]7;file://pc/C:/Users/me\x1b\\"]);
        assert_eq!(out, vec![Osc::Cwd("C:/Users/me".into())]);
    }

    #[test]
    fn notifications_progress_activity() {
        let out = scan_all(&[
            b"\x1b]9;Build finished\x07",
            b"\x1b]777;notify;Claude;Needs input\x07",
            b"\x1b]9;4;1;42\x07\x1b]9;4;0\x07",
            b"\x1b]7501;blocked;Allow edit?\x07",
            b"\x1b]133;D;1\x07\x1b]133;A\x07",
        ]);
        assert_eq!(
            out,
            vec![
                Osc::Notify { title: None, body: "Build finished".into() },
                Osc::Notify { title: Some("Claude".into()), body: "Needs input".into() },
                Osc::Progress(Some(42)),
                Osc::Progress(None),
                Osc::Activity { activity: Activity::Blocked, message: Some("Allow edit?".into()) },
                Osc::CommandEnd(Some(1)),
                Osc::PromptStart,
            ]
        );
    }

    #[test]
    fn titles_are_left_to_the_emulator() {
        assert!(scan_all(&[b"\x1b]0;title\x07\x1b]2;t\x1b\\"]).is_empty());
    }
}
