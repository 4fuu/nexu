//! Server end to end: a real server, a pane running a program that floods
//! its terminal, a client over TCP counting what is delivered.
//!
//! `cargo bench --bench server` (add `-- quick` for a smaller run).
//!
//! The flooding program is this bench binary itself, re-run with
//! `flood-child <bytes>`: it waits for a line on stdin (so the timer starts
//! after the client attached), writes the workload in 64 KiB writes, then a
//! marker line, then idles until the server kills it. The marker arriving at
//! the client stops the clock.
//!
//! On Windows the bytes pass through ConPTY, which parses and re-renders
//! them; delivered bytes then differ from written ones, and ConPTY itself
//! bounds the throughput. Both numbers are printed.

mod common;

use common::*;
use rex_core::client::{ClientEvent, Connection};
use rex_core::proto::*;
use rex_core::server::{start, ServerConfig};
use std::io::{BufRead, Write};
use std::sync::mpsc::channel;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

const MARKER: &[u8] = b"@@REX-BENCH-DONE@@";

fn flood_child(bytes: usize) {
    let data = workload(bytes, 0xf100d);
    let mut line = String::new();
    let _ = std::io::stdin().lock().read_line(&mut line);
    let mut out = std::io::stdout().lock();
    for chunk in data.chunks(64 * 1024) {
        out.write_all(chunk).unwrap();
    }
    out.write_all(b"\x1b[0m\r\n").unwrap();
    out.write_all(MARKER).unwrap();
    out.write_all(b"\r\n").unwrap();
    out.flush().unwrap();
    std::thread::sleep(Duration::from_secs(600));
}

#[derive(Default)]
struct Count {
    bytes: usize,
    frames: usize,
    tail: Vec<u8>,
    done: bool,
}

fn run(bytes: usize, cols: u16, rows: u16) {
    let exe = std::env::current_exe().unwrap().to_string_lossy().into_owned();
    let h = start(ServerConfig {
        publish_endpoint: false,
        initial_session: false,
        token: Some("t".into()),
        ..ServerConfig::default()
    })
    .unwrap();
    let (tx, rx) = channel::<ServerMsg>();
    let count = Arc::new(Mutex::new(Count::default()));
    let (done_tx, done_rx) = channel::<Instant>();
    let c2 = count.clone();
    let conn = Connection::connect(h.address(), "t", "bench", move |ev| {
        if let ClientEvent::Message(m) = ev {
            if let ServerMsg::Output { data, .. } = &m {
                let mut c = c2.lock().unwrap();
                c.bytes += data.len();
                c.frames += 1;
                if !c.done {
                    let mut hay = std::mem::take(&mut c.tail);
                    hay.extend_from_slice(&data[data.len().saturating_sub(4096)..]);
                    if hay.windows(MARKER.len()).any(|w| w == MARKER) {
                        c.done = true;
                        let _ = done_tx.send(Instant::now());
                    }
                    let keep = hay.len().saturating_sub(MARKER.len());
                    c.tail = hay[keep..].to_vec();
                }
                return;
            }
            let _ = tx.send(m);
        }
    })
    .unwrap();
    let id = conn.request(Request::CreateSession {
        name: None,
        cwd: None,
        command: Some(vec![exe, "flood-child".into(), bytes.to_string()]),
    });
    let pane = loop {
        match rx.recv_timeout(Duration::from_secs(20)).expect("reply") {
            ServerMsg::Reply { id: i, reply: Reply::Session(_, _, pane) } if i == id => break pane,
            _ => {}
        }
    };
    conn.send(ClientMsg::Resize { pane, cols, rows });
    conn.send(ClientMsg::Attach { pane });
    loop {
        if let ServerMsg::Snapshot { .. } = rx.recv_timeout(Duration::from_secs(20)).expect("snapshot") {
            break;
        }
    }
    std::thread::sleep(Duration::from_millis(300));
    *count.lock().unwrap() = Count::default();
    let t0 = Instant::now();
    conn.send(ClientMsg::Input { pane, data: b"go\r".to_vec() });
    let end = done_rx.recv_timeout(Duration::from_secs(300)).expect("marker");
    let d = end - t0;
    let c = count.lock().unwrap();
    println!(
        "server e2e {cols}x{rows}: program wrote {:.1} MB in {:.0} ms -> {:.1} MB/s written; {:.1} MB delivered in {} frames -> {:.1} MB/s delivered",
        bytes as f64 / 1e6,
        ms(d),
        mbps(bytes, d),
        c.bytes as f64 / 1e6,
        c.frames,
        mbps(c.bytes, d)
    );
    drop(c);
    h.shutdown();
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    if args.get(1).map(String::as_str) == Some("flood-child") {
        flood_child(args[2].parse().unwrap());
        return;
    }
    let quick = args.iter().any(|a| a == "quick");
    let bytes = if quick { 8 << 20 } else { 50 << 20 };
    println!("== rex-core server end-to-end bench ==");
    run(bytes, 80, 24);
    run(bytes, 200, 60);
}
