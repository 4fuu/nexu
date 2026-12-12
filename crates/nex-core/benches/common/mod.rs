//! Shared helpers for the benches: a deterministic mixed-ANSI workload and
//! a tiny timing harness (no external bench crate needed).

#![allow(dead_code)]

use std::time::{Duration, Instant};

/// A small deterministic PRNG (xorshift64*), so every run feeds the same bytes.
pub struct Rng(u64);

impl Rng {
    pub fn new(seed: u64) -> Self {
        Rng(seed.max(1))
    }
    pub fn next(&mut self) -> u64 {
        let mut x = self.0;
        x ^= x >> 12;
        x ^= x << 25;
        x ^= x >> 27;
        self.0 = x;
        x.wrapping_mul(0x2545_F491_4F6C_DD1D)
    }
    pub fn below(&mut self, n: u64) -> u64 {
        self.next() % n
    }
}

const WORDS: &[&str] = &[
    "src", "target", "Cargo.toml", "README.md", "main.rs", "lib.rs", "build.sh", "node_modules", "package.json",
    "index.ts", "server", "client", "proto", "emu", "paint", "draw", "store", "terminal", "keys", "layout", "osc",
    "debug", "release", "deps", "incremental", "examples", "benches", "tests", "docs", ".gitignore",
];
const CJK: &[&str] = &["中文", "字符", "测试", "終端", "日本語", "한국어", "表示", "性能", "渲染", "滚动"];

/// One line of a mixed workload, written into `out` (ends with CRLF).
pub fn line(rng: &mut Rng, out: &mut Vec<u8>) {
    use std::io::Write;
    match rng.below(10) {
        // `ls --color` style: bold blue dirs, green executables, plain files.
        0..=2 => {
            for _ in 0..(4 + rng.below(6)) {
                let w = WORDS[rng.below(WORDS.len() as u64) as usize];
                match rng.below(3) {
                    0 => write!(out, "\x1b[0m\x1b[01;34m{w}\x1b[0m  ").unwrap(),
                    1 => write!(out, "\x1b[01;32m{w}\x1b[0m  ").unwrap(),
                    _ => write!(out, "{w}  ").unwrap(),
                }
            }
        }
        // 256-colour SGR per word.
        3 | 4 => {
            for _ in 0..(6 + rng.below(8)) {
                let w = WORDS[rng.below(WORDS.len() as u64) as usize];
                write!(out, "\x1b[38;5;{}m{w} ", rng.below(256)).unwrap();
            }
            out.extend_from_slice(b"\x1b[0m");
        }
        // Truecolor fg + bg, bold/italic/underline mixed in.
        5 => {
            for _ in 0..(4 + rng.below(6)) {
                let w = WORDS[rng.below(WORDS.len() as u64) as usize];
                let attr = ["1", "3", "4", "0", "2"][rng.below(5) as usize];
                write!(
                    out,
                    "\x1b[{attr};38;2;{};{};{};48;2;{};{};{}m{w}\x1b[0m ",
                    rng.below(256),
                    rng.below(256),
                    rng.below(256),
                    rng.below(64),
                    rng.below(64),
                    rng.below(64)
                )
                .unwrap();
            }
        }
        // CJK (wide characters).
        6 => {
            for _ in 0..(5 + rng.below(10)) {
                out.extend_from_slice(CJK[rng.below(CJK.len() as u64) as usize].as_bytes());
                out.push(b' ');
            }
        }
        // Plain log lines, the most common output of all.
        _ => {
            write!(out, "[{:>8}] INFO ", rng.below(100_000_000)).unwrap();
            for _ in 0..(6 + rng.below(12)) {
                out.extend_from_slice(WORDS[rng.below(WORDS.len() as u64) as usize].as_bytes());
                out.push(b' ');
            }
        }
    }
    out.extend_from_slice(b"\r\n");
}

/// About `bytes` of mixed output (whole lines).
pub fn workload(bytes: usize, seed: u64) -> Vec<u8> {
    let mut rng = Rng::new(seed);
    let mut out = Vec::with_capacity(bytes + 4096);
    while out.len() < bytes {
        line(&mut rng, &mut out);
    }
    out
}

/// Runs `f` `iters` times, returns (best, median) per-iteration time.
pub fn time<F: FnMut()>(iters: usize, mut f: F) -> (Duration, Duration) {
    let mut ts: Vec<Duration> = (0..iters)
        .map(|_| {
            let t = Instant::now();
            f();
            t.elapsed()
        })
        .collect();
    ts.sort();
    (ts[0], ts[ts.len() / 2])
}

pub fn mbps(bytes: usize, d: Duration) -> f64 {
    bytes as f64 / d.as_secs_f64() / 1e6
}

pub fn ms(d: Duration) -> f64 {
    d.as_secs_f64() * 1e3
}
