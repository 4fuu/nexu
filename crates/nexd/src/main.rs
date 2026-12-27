//! `nexud`: the Nexu session server (package `nexd`).
//!
//! ```text
//! nexud                 run in the foreground
//! nexud --listen ADDR   listen on ADDR (default 127.0.0.1:0, a free port)
//! nexud --rex-listen EP also accept Rex clients on EP (`unix://PATH`, `npipe://NAME`, or `HOST:PORT`)
//! nexud --status        say whether a server runs, and where
//! nexud --stop          ask the running server to stop (its programs end)
//! nexud rex …           Nexu's `rex` command for agents and Rex plugins (see rex.rs)
//! ```
//!
//! A local client starts it on demand (`--detach-child`) when none runs; it
//! then keeps running after the client quits, so programs keep running too.

use nex_core::client::Connection;
use nex_core::paths;
use nex_core::proto::Request;
use nex_core::server::{self, ServerConfig};

mod agent;
mod rex;
mod rexwire;

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    // `nexud rex …`: Nexu's `rex` command (see rex.rs).
    if args.first().is_some_and(|a| a == "rex") {
        rex::main(args[1..].to_vec());
    }
    // Not for `nexud rex`: it opens panes in the folder it is run in.
    paths::leave_start_folder();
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
            "--rex-listen" => {
                i += 1;
                let endpoint = args.get(i).cloned().unwrap_or_else(|| usage());
                config.rex_listen.push(endpoint);
            }
            "--rex-allow-anonymous" => config.rex_allow_anonymous = true,
            "--no-session" => config.initial_session = false,
            "--detach-child" => {}
            "--status" => return status(),
            "--stop" => return stop(),
            "-h" | "--help" => usage(),
            "-V" | "--version" => {
                println!("nexud {}", server::VERSION);
                return;
            }
            other => {
                eprintln!("nexud: unknown argument {other}");
                usage();
            }
        }
        i += 1;
    }
    match paths::read_endpoint_checked() {
        Ok(Some(ep)) if std::net::TcpStream::connect(&ep.address).is_ok() => {
            eprintln!("nexud: a server already runs at {} (pid {})", ep.address, ep.pid);
            std::process::exit(1);
        }
        Ok(_) => {}
        Err(e) => {
            eprintln!("nexud: {e}");
            std::process::exit(1);
        }
    }
    let handle = match server::start(config) {
        Ok(h) => h,
        Err(e) => {
            eprintln!("nexud: {e}");
            std::process::exit(1);
        }
    };
    eprintln!("nexud {} listening on {}", server::VERSION, handle.address());
    for endpoint in &handle.rex_endpoints {
        eprintln!("nexud rex control listening on {endpoint}");
    }
    handle.wait();
}

fn usage() -> ! {
    eprintln!(
        "usage: nexud [--listen ADDR] [--rex-listen ENDPOINT]... [--rex-allow-anonymous] [--shell CMD] [--no-session] | --status | --stop | --version"
    );
    eprintln!("  --rex-listen takes unix://PATH, npipe://NAME or HOST:PORT; non-loopback TCP needs --rex-allow-anonymous");
    std::process::exit(2);
}

fn status() {
    let ep = match paths::read_endpoint_checked() {
        Ok(Some(ep)) => ep,
        Ok(None) => {
            println!("not running");
            std::process::exit(1);
        }
        Err(e) => {
            eprintln!("nexud: {e}");
            std::process::exit(1);
        }
    };
    if std::net::TcpStream::connect(&ep.address).is_ok() {
        println!("running at {} (pid {}, version {})", ep.address, ep.pid, ep.version);
        for endpoint in &ep.rex_listeners {
            println!("rex control: {endpoint}");
        }
    } else {
        println!("not running");
        std::process::exit(1);
    }
}

fn stop() {
    let ep = match paths::read_endpoint_checked() {
        Ok(Some(ep)) => ep,
        Ok(None) => {
            println!("not running");
            return;
        }
        Err(e) => {
            eprintln!("nexud: {e}");
            std::process::exit(1);
        }
    };
    match Connection::connect(&ep.address, &ep.token, "nexud --stop", |_| {}) {
        Ok(c) => {
            c.request(Request::StopServer);
            std::thread::sleep(std::time::Duration::from_millis(300));
            println!("stopped");
        }
        Err(e) => {
            eprintln!("nexud: {e}");
            std::process::exit(1);
        }
    }
}
