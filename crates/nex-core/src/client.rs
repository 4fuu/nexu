//! A client connection to a Rex server: blocking I/O on threads of its
//! own, messages delivered to the caller's sink as they arrive.

use std::io::{self, BufReader, BufWriter};
use std::net::{TcpStream, ToSocketAddrs};
use std::path::PathBuf;
use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{Sender, channel};
use std::thread;
use std::time::{Duration, Instant};

use crate::paths::{self, Endpoint};
use crate::proto::*;

/// What the connection reports.
#[derive(Debug)]
pub enum ClientEvent {
    Message(ServerMsg),
    /// The connection ended; `None` when it closed cleanly.
    Closed(Option<String>),
}

#[derive(Clone)]
pub struct Connection {
    tx: Sender<ClientMsg>,
    next_id: Arc<AtomicU64>,
    pub client_id: ClientId,
    pub info: ServerInfo,
    pub address: String,
    /// The protocol the server speaks: below [`PROTOCOL_VERSION`] for an
    /// older server still running (7: no moving a tab to another session, 6:
    /// no cell size, 5: no hidden panes, 4: no floating panes either).
    pub protocol: u32,
}

impl Connection {
    /// Connects and says hello; `sink` gets every message after the
    /// welcome, on the connection's reader thread.
    pub fn connect(
        address: &str,
        token: &str,
        client_name: &str,
        sink: impl Fn(ClientEvent) + Send + 'static,
    ) -> io::Result<Connection> {
        let mut hello = Self::connect_with(address, token, client_name, PROTOCOL_VERSION);
        for old in LEGACY_PROTOCOLS {
            match &hello {
                // An older server: speak its protocol.
                Err(e) if e.kind() == io::ErrorKind::PermissionDenied && e.to_string().starts_with("Protocol ") => {
                    hello = Self::connect_with(address, token, client_name, old);
                }
                _ => break,
            }
        }
        hello.and_then(|hello| hello.run(sink))
    }

    fn connect_with(address: &str, token: &str, client_name: &str, protocol: u32) -> io::Result<Hello> {
        let addr = address
            .to_socket_addrs()?
            .next()
            .ok_or_else(|| io::Error::new(io::ErrorKind::NotFound, "no address"))?;
        let stream = TcpStream::connect_timeout(&addr, Duration::from_secs(3))?;
        stream.set_nodelay(true)?;
        let mut writer = BufWriter::new(stream.try_clone()?);
        let mut reader = BufReader::with_capacity(256 * 1024, stream);
        write_frame(
            &mut writer,
            &ClientMsg::Hello { protocol, token: token.into(), client_name: client_name.into() },
        )?;
        let (client_id, info) = match read_frame::<_, ServerMsg>(&mut reader)? {
            Some(ServerMsg::Welcome { client, info }) => (client, info),
            Some(ServerMsg::Rejected { reason }) => {
                return Err(io::Error::new(io::ErrorKind::PermissionDenied, reason));
            }
            _ => return Err(io::Error::new(io::ErrorKind::InvalidData, "the server did not welcome this client")),
        };
        Ok(Hello { writer, reader, client_id, info, address: address.into(), protocol })
    }
}

/// A connection welcomed, before its threads start.
struct Hello {
    writer: BufWriter<TcpStream>,
    reader: BufReader<TcpStream>,
    client_id: ClientId,
    info: ServerInfo,
    address: String,
    protocol: u32,
}

impl Hello {
    fn run(self, sink: impl Fn(ClientEvent) + Send + 'static) -> io::Result<Connection> {
        let Hello { mut writer, mut reader, client_id, info, address, protocol } = self;
        let legacy = protocol < MODEL_PROTOCOL;
        let (tx, rx) = channel::<ClientMsg>();
        thread::Builder::new().name("nex-client-out".into()).spawn(move || {
            while let Ok(msg) = rx.recv() {
                if write_frame(&mut writer, &msg).is_err() {
                    break;
                }
            }
        })?;
        thread::Builder::new().name("nex-client-in".into()).spawn(move || {
            loop {
                let frame = if legacy {
                    read_frame_bytes(&mut reader).and_then(|b| b.map(|b| legacy::decode(&b, protocol)).transpose())
                } else {
                    read_frame::<_, ServerMsg>(&mut reader)
                };
                match frame {
                    Ok(Some(msg)) => sink(ClientEvent::Message(msg)),
                    Ok(None) => {
                        sink(ClientEvent::Closed(None));
                        break;
                    }
                    Err(e) => {
                        sink(ClientEvent::Closed(Some(e.to_string())));
                        break;
                    }
                }
            }
        })?;
        Ok(Connection { tx, next_id: Arc::new(AtomicU64::new(1)), client_id, info, address, protocol })
    }
}

impl Connection {
    pub fn send(&self, msg: ClientMsg) -> bool {
        self.tx.send(msg).is_ok()
    }

    /// Sends a request; its reply arrives as [`ServerMsg::Reply`] with the
    /// returned id.
    pub fn request(&self, request: Request) -> u64 {
        let id = self.next_id.fetch_add(1, Ordering::Relaxed);
        let _ = self.tx.send(ClientMsg::Request { id, request });
        id
    }
}

/// How a client found its server.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Origin {
    /// A server already running (`server.json`).
    Running,
    /// A `nexud` this client started; it keeps running after the client.
    Spawned,
    /// A server inside this process, for when no `nexud` is available; it
    /// ends with the process.
    Embedded,
}

/// Where a `nexud` binary may be: `NEXU_SERVER_BIN`, beside this program,
/// the source tree's build output. Never a different binary from PATH.
pub fn find_server_binary() -> Option<PathBuf> {
    let current = std::env::current_exe().ok();
    let override_bin = std::env::var_os("NEXU_SERVER_BIN").map(paths::from_start_folder);
    resolve_server_binary(
        override_bin.as_deref(),
        current.as_deref(),
        option_env!("NEXU_SOURCE_ROOT"),
        cfg!(windows),
    )
}

fn server_exe_name(windows: bool) -> &'static str {
    if windows { "nexud.exe" } else { "nexud" }
}

fn is_nexud(path: &std::path::Path) -> bool {
    path.file_stem()
        .and_then(|s| s.to_str())
        .is_some_and(|s| s.eq_ignore_ascii_case("nexud"))
}

fn resolve_server_binary(
    override_bin: Option<&std::path::Path>,
    current_exe: Option<&std::path::Path>,
    source_root: Option<&str>,
    windows: bool,
) -> Option<PathBuf> {
    if let Some(p) = override_bin.filter(|p| is_nexud(p) && p.is_file()) {
        return Some(p.to_path_buf());
    }
    if let Some(dir) = current_exe.and_then(|e| e.parent()) {
        let p = dir.join(server_exe_name(windows));
        if is_nexud(&p) && p.is_file() {
            return Some(p);
        }
    }
    if let Some(dir) = source_root {
        for profile in ["release", "debug"] {
            let p = std::path::Path::new(dir)
                .join("crates/nexd/target")
                .join(profile)
                .join(server_exe_name(windows));
            if is_nexud(&p) && p.is_file() {
                return Some(p);
            }
        }
    }
    None
}

fn try_endpoint(ep: &Endpoint) -> bool {
    ep.address
        .to_socket_addrs()
        .ok()
        .and_then(|mut a| a.next())
        .is_some_and(|a| TcpStream::connect_timeout(&a, Duration::from_millis(400)).is_ok())
}

/// Finds the local server, starting one when none runs: a detached `nexud`
/// when one is installed, else a server in this process.
pub fn ensure_local_server() -> io::Result<(Endpoint, Origin)> {
    match paths::read_endpoint_checked() {
        Ok(Some(ep)) if try_endpoint(&ep) => {
            let origin = if ep.pid == std::process::id() { Origin::Embedded } else { Origin::Running };
            return Ok((ep, origin));
        }
        Ok(_) => {}
        Err(e) => return Err(io::Error::new(io::ErrorKind::InvalidData, e.to_string())),
    }
    if std::env::var_os("NEXU_NO_DAEMON").is_none()
        && let Some(bin) = find_server_binary()
    {
        let mut cmd = std::process::Command::new(&bin);
        cmd.arg("--detach-child");
        paths::strip_legacy_env(&mut cmd);
        if std::env::var_os("NEXU_HOME").is_some() {
            // Absolute: it is not started in the folder a relative one is in.
            cmd.env("NEXU_HOME", paths::home());
        }
        #[cfg(unix)]
        if let Some(start) = paths::start_folder()
            && let Ok(value) = std::env::var("NEXU_REX_LISTEN")
        {
            // The child inherits the app's home folder; explicit relative
            // unix listeners still mean the folder the app was started in.
            cmd.env("NEXU_REX_LISTEN", paths::resolve_rex_listen(start, &value));
        }
        cmd.stdin(std::process::Stdio::null())
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null());
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            // DETACHED_PROCESS | CREATE_NO_WINDOW. Not CREATE_NEW_PROCESS_GROUP:
            // it turns Ctrl+C off for the server, and every shell it starts
            // would inherit that (the server turns it back on too).
            cmd.creation_flags(0x0000_0008 | 0x0800_0000);
        }
        if cmd.spawn().is_ok() {
            let deadline = Instant::now() + Duration::from_secs(5);
            while Instant::now() < deadline {
                if let Some(ep) = paths::read_endpoint()
                    && try_endpoint(&ep)
                {
                    return Ok((ep, Origin::Spawned));
                }
                thread::sleep(Duration::from_millis(50));
            }
        }
    }
    let handle = crate::server::start(crate::server::ServerConfig::default())?;
    let ep = handle.endpoint.clone();
    // The embedded server lives as long as the process.
    std::mem::forget(handle);
    Ok((ep, Origin::Embedded))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn server_binary_must_be_nexud_not_nexd() {
        let dir = std::env::temp_dir().join(format!("nexu-server-bin-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let bin = dir.join("bin");
        std::fs::create_dir_all(&bin).unwrap();
        std::fs::write(bin.join("nexd"), b"").unwrap();
        let exe = bin.join("nexd");
        assert_eq!(resolve_server_binary(Some(&exe), Some(&exe), None, false), None);
        assert_eq!(resolve_server_binary(None, Some(&exe), None, false), None);

        std::fs::write(bin.join("nexud"), b"").unwrap();
        assert_eq!(resolve_server_binary(None, Some(&exe), None, false), Some(bin.join("nexud")));
        assert_eq!(resolve_server_binary(Some(&bin.join("nexd")), None, None, false), None);
        assert_eq!(
            resolve_server_binary(Some(&bin.join("nexud")), None, None, false),
            Some(bin.join("nexud"))
        );

        let root = dir.join("src");
        let release = root.join("crates/nexd/target/release");
        std::fs::create_dir_all(&release).unwrap();
        std::fs::write(release.join("nexd"), b"").unwrap();
        assert_eq!(resolve_server_binary(None, None, Some(root.to_str().unwrap()), false), None);
        std::fs::write(release.join("nexud"), b"").unwrap();
        assert_eq!(
            resolve_server_binary(None, None, Some(root.to_str().unwrap()), false),
            Some(release.join("nexud"))
        );

        let windows_dir = dir.join("win");
        std::fs::create_dir_all(&windows_dir).unwrap();
        std::fs::write(windows_dir.join("nexud.exe"), b"").unwrap();
        let win_exe = windows_dir.join("app.exe");
        assert_eq!(
            resolve_server_binary(None, Some(&win_exe), None, true),
            Some(windows_dir.join("nexud.exe"))
        );

        let scoop_dir = dir.join("scoop/apps/nexu/current");
        std::fs::create_dir_all(&scoop_dir).unwrap();
        let scoop_exe = scoop_dir.join("Nexu.exe");
        assert_eq!(resolve_server_binary(None, Some(&scoop_exe), None, true), None);
        let scoop_server = scoop_dir.join("nexud.exe");
        std::fs::write(&scoop_server, b"").unwrap();
        assert_eq!(resolve_server_binary(None, Some(&scoop_exe), None, true), Some(scoop_server.clone()));
        assert_eq!(
            resolve_server_binary(None, Some(&scoop_exe), Some(dir.to_str().unwrap()), true),
            Some(scoop_server)
        );

        assert!(is_nexud(std::path::Path::new("NEXUD.EXE")));
        let _ = std::fs::remove_dir_all(&dir);
    }
}
