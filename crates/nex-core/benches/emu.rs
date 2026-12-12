//! Emulator and wire-format benchmarks.
//!
//! `cargo bench --bench emu` (add `-- quick` for a smaller run).

mod common;

use common::*;
use nex_core::emu::Emulator;
use nex_core::proto::{read_frame, write_frame, ServerMsg};
use std::hint::black_box;

fn main() {
    let quick = std::env::args().any(|a| a == "quick");
    let total = if quick { 8 << 20 } else { 50 << 20 };
    let data = workload(total, 0x5eed);
    println!("== nex-core emulator benches ({} MB mixed ANSI workload) ==", data.len() >> 20);

    // Feed throughput: 64 KiB chunks, as the PTY reader delivers them.
    for &(cols, rows) in &[(80u16, 24u16), (200, 60)] {
        let (best, med) = time(3, || {
            let mut e = Emulator::new(cols, rows, 10_000);
            for chunk in data.chunks(64 * 1024) {
                e.feed(chunk);
            }
            black_box(e.take_events());
        });
        println!(
            "feed {cols}x{rows}, 10k scrollback: best {:.1} MB/s, median {:.1} MB/s",
            mbps(data.len(), best),
            mbps(data.len(), med)
        );
    }
    // 256 KiB writes: what the server's emulator thread coalesces a burst to.
    {
        let (best, _) = time(3, || {
            let mut e = Emulator::new(200, 60, 10_000);
            for chunk in data.chunks(256 * 1024) {
                e.feed(chunk);
            }
        });
        println!("feed 200x60 in 256 KiB writes: best {:.1} MB/s", mbps(data.len(), best));
    }
    // The server's side-channel scanner runs over every byte too.
    {
        let (best, _) = time(3, || {
            let mut s = nex_core::osc::OscScanner::new();
            let mut out = Vec::new();
            for chunk in data.chunks(256 * 1024) {
                s.scan(chunk, &mut out);
                out.clear();
            }
        });
        println!("OscScanner::scan: best {:.0} MB/s", mbps(data.len(), best));
    }
    // Small writes, as an interactive program makes them.
    {
        let small = &data[..data.len().min(4 << 20)];
        let (best, _) = time(3, || {
            let mut e = Emulator::new(200, 60, 10_000);
            for chunk in small.chunks(256) {
                e.feed(chunk);
            }
        });
        println!("feed 200x60 in 256 B writes: best {:.1} MB/s", mbps(small.len(), best));
    }

    // How many lines the default "10k lines" budget really keeps at 200
    // columns (libghostty's budget is bytes; see Emulator::new).
    for cols in [80u16, 200] {
        let mut e = Emulator::new(cols, 24, 10_000);
        let mut rng = Rng::new(7);
        let mut buf = Vec::new();
        for _ in 0..30_000 {
            line(&mut rng, &mut buf);
        }
        e.feed(&buf);
        println!("scrollback kept at {cols} cols with a 10k-line budget: {} lines", e.history());
    }

    // Snapshot of a terminal with 10k lines of scrollback (budget raised so
    // all of them are kept).
    let mut e = Emulator::new(200, 60, 100_000);
    let mut rng = Rng::new(7);
    let mut buf = Vec::new();
    for _ in 0..10_060 {
        line(&mut rng, &mut buf);
    }
    e.feed(&buf);
    let snap = e.snapshot();
    let (enc_best, enc_med) = time(10, || {
        black_box(e.snapshot());
    });
    let (dec_best, dec_med) = time(10, || {
        black_box(Emulator::from_snapshot(&snap, 100_000).unwrap());
    });
    println!(
        "snapshot 200x60 + {} lines scrollback: {:.2} MB; encode best {:.2} ms (median {:.2}); decode best {:.2} ms (median {:.2})",
        e.history(),
        snap.len() as f64 / 1e6,
        ms(enc_best),
        ms(enc_med),
        ms(dec_best),
        ms(dec_med)
    );

    // Wire framing of output: encode + decode of 64 KiB Output frames.
    let chunk = data[..64 * 1024].to_vec();
    let n = 2000;
    let (best, _) = time(3, || {
        let mut wire = Vec::with_capacity(n * (chunk.len() + 16));
        for _ in 0..n {
            write_frame(&mut wire, &ServerMsg::Output { pane: 7, data: chunk.clone() }).unwrap();
        }
        black_box(&wire);
    });
    println!("frame encode Output 64 KiB: {:.0} MB/s", mbps(n * chunk.len(), best));
    let mut wire = Vec::new();
    for _ in 0..n {
        write_frame(&mut wire, &ServerMsg::Output { pane: 7, data: chunk.clone() }).unwrap();
    }
    let (best, _) = time(3, || {
        let mut r = &wire[..];
        while let Some(m) = read_frame::<_, ServerMsg>(&mut r).unwrap() {
            black_box(m);
        }
    });
    println!("frame decode Output 64 KiB: {:.0} MB/s", mbps(n * chunk.len(), best));
    let snap_msg = ServerMsg::Snapshot { pane: 1, cols: 200, rows: 60, data: snap.clone() };
    let (best, _) = time(10, || {
        let mut w = Vec::new();
        write_frame(&mut w, &snap_msg).unwrap();
        black_box(w);
    });
    println!("frame encode Snapshot ({:.2} MB): {:.2} ms", snap.len() as f64 / 1e6, ms(best));
}
