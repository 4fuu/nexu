//! `rexd`: the Rex NSH server.
//!
//! ```text
//! rexd                 run in the foreground
//! rexd --listen ADDR   listen on ADDR (default 127.0.0.1:0, a free port)
//! rexd --status        say whether a server runs, and where
//! rexd --stop          ask the running server to stop (its programs end)
//! ```
//!
//! A local client starts it on demand (`--detach-child`) when none runs; it
//! then keeps running after the client quits, so programs keep running too.

use rex_core::client::Connection;
use rex_core::paths;
use rex_core::proto::Request;
use rex_core::server::{self, ServerConfig};

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let mut config = ServerConfig::default();
    let mut i = 0;
    while i < args.len() {
        match args[i].as_str() {
            "--listen" => {
                i += 1;
                config.listen = args.get(i).cloned().unwrap_or_else(|| usage());
            }
            "--shell" => {
                i += 1;
                let s = args.get(i).cloned().unwrap_or_else(|| usage());
                config.shell = Some(s.split_whitespace().map(str::to_owned).collect());
            }
            "--no-session" => config.initial_session = false,
            "--detach-child" => {}
            "--status" => return status(),
            "--stop" => return stop(),
            "-h" | "--help" => usage(),
            "-V" | "--version" => {
                println!("rexd {}", server::VERSION);
                return;
            }
            other => {
                eprintln!("rexd: unknown argument {other}");
                usage();
            }
        }
        i += 1;
    }
    if let Some(ep) = paths::read_endpoint()
        && std::net::TcpStream::connect(&ep.address).is_ok()
    {
        eprintln!("rexd: a server already runs at {} (pid {})", ep.address, ep.pid);
        std::process::exit(1);
    }
    let handle = match server::start(config) {
        Ok(h) => h,
        Err(e) => {
            eprintln!("rexd: {e}");
            std::process::exit(1);
        }
    };
    eprintln!("rexd {} listening on {}", server::VERSION, handle.address());
    handle.wait();
}

fn usage() -> ! {
    eprintln!("usage: rexd [--listen ADDR] [--shell CMD] [--no-session] | --status | --stop | --version");
    std::process::exit(2);
}

fn status() {
    match paths::read_endpoint() {
        Some(ep) if std::net::TcpStream::connect(&ep.address).is_ok() => {
            println!("running at {} (pid {}, version {})", ep.address, ep.pid, ep.version)
        }
        _ => {
            println!("not running");
            std::process::exit(1);
        }
    }
}

fn stop() {
    let Some(ep) = paths::read_endpoint() else {
        println!("not running");
        return;
    };
    match Connection::connect(&ep.address, &ep.token, "rexd --stop", |_| {}) {
        Ok(c) => {
            c.request(Request::StopServer);
            std::thread::sleep(std::time::Duration::from_millis(300));
            println!("stopped");
        }
        Err(e) => {
            eprintln!("rexd: {e}");
            std::process::exit(1);
        }
    }
}
