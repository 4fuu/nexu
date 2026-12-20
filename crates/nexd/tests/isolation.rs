//! Coexistence checks for the `nexud` command line: it only uses its own
//! endpoint, never connects to or stops a foreign/incompatible server, and
//! ignores the old Nex environment.

use nex_core::proto::PROTOCOL_VERSION;
use std::io::Write;
use std::net::TcpListener;
use std::path::{Path, PathBuf};
use std::process::{Command, Output, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, Instant};

const BIN: &str = env!("CARGO_BIN_EXE_nexud");

struct TempDir(PathBuf);

impl TempDir {
    fn new(name: &str) -> Self {
        static NEXT: AtomicU64 = AtomicU64::new(1);
        let dir = std::env::temp_dir().join(format!(
            "nexu-cli-{name}-{}-{}",
            std::process::id(),
            NEXT.fetch_add(1, Ordering::Relaxed)
        ));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        TempDir(dir)
    }

    fn path(&self) -> &Path {
        &self.0
    }
}

impl Drop for TempDir {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

fn write_private(path: &Path, body: &str) {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).unwrap();
    }
    let mut opts = std::fs::OpenOptions::new();
    opts.write(true).create(true).truncate(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        opts.mode(0o600);
    }
    let mut file = opts.open(path).unwrap();
    file.write_all(body.as_bytes()).unwrap();
}

fn run(home: &Path, args: &[&str]) -> Output {
    Command::new(BIN)
        .args(args)
        .env("NEXU_HOME", home)
        .output()
        .unwrap()
}

fn stderr(out: &Output) -> String {
    String::from_utf8_lossy(&out.stderr).into_owned()
}

fn stdout(out: &Output) -> String {
    String::from_utf8_lossy(&out.stdout).into_owned()
}

#[test]
fn status_and_stop_reject_foreign_and_incompatible_endpoints() {
    let root = TempDir::new("reject");
    let home = root.path().join("home");
    std::fs::create_dir_all(&home).unwrap();
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    listener.set_nonblocking(true).unwrap();
    let addr = listener.local_addr().unwrap().to_string();

    for (product, protocol) in [("nex", PROTOCOL_VERSION), ("nexu", 999)] {
        let endpoint = format!(
            r#"{{"product":"{product}","protocol":{protocol},"address":"{addr}","token":"old-token","pid":1,"version":"0.1.0"}}"#
        );
        let file = home.join("server.json");
        write_private(&file, &endpoint);

        for flag in ["--status", "--stop"] {
            let out = run(&home, &[flag]);
            assert!(!out.status.success(), "{flag} should reject foreign endpoint: {}", stderr(&out));
            let err = stderr(&out);
            assert!(err.contains("another app") || err.contains("incompatible"), "{flag}: {err}");
            assert_eq!(std::fs::read_to_string(&file).unwrap(), endpoint);
        }
        std::thread::sleep(Duration::from_millis(20));
        assert!(listener.accept().is_err(), "must not contact a foreign endpoint");
    }
}

#[test]
fn old_nex_environment_and_endpoint_are_ignored() {
    let root = TempDir::new("legacy");
    let home = root.path().join("nexu-home");
    let legacy = root.path().join("nex-legacy");
    std::fs::create_dir_all(&home).unwrap();
    std::fs::create_dir_all(&legacy).unwrap();
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    listener.set_nonblocking(true).unwrap();
    let addr = listener.local_addr().unwrap().to_string();
    let legacy_endpoint = format!(
        r#"{{"address":"{addr}","token":"old-token","pid":42,"version":"0.1.0"}}"#
    );
    write_private(&legacy.join("server.json"), &legacy_endpoint);

    let run_legacy = |flag: &str| {
        Command::new(BIN)
            .arg(flag)
            .env("NEXU_HOME", &home)
            .env("NEX_HOME", &legacy)
            .env("NEX_SERVER_BIN", legacy.join("nexd"))
            .env("NEX_NO_DAEMON", "1")
            .env("NEX_REX_LISTEN", "127.0.0.1:1")
            .env("NEX_REX_ALLOW_ANONYMOUS", "1")
            .output()
            .unwrap()
    };

    let status = run_legacy("--status");
    assert!(!status.status.success());
    assert_eq!(stdout(&status).trim(), "not running");
    let stop = run_legacy("--stop");
    assert!(stop.status.success());
    assert_eq!(stdout(&stop).trim(), "not running");
    assert_eq!(std::fs::read_to_string(legacy.join("server.json")).unwrap(), legacy_endpoint);
    assert!(!home.join("server.json").exists());
    std::thread::sleep(Duration::from_millis(20));
    assert!(listener.accept().is_err(), "old endpoint must not be contacted");
}

#[cfg(unix)]
#[test]
fn own_server_publishes_nexu_endpoint_and_stops() {
    use std::os::unix::fs::PermissionsExt;

    let root = TempDir::new("own");
    let home = root.path().join("home");
    std::fs::create_dir_all(&home).unwrap();
    let legacy = root.path().join("legacy");
    std::fs::create_dir_all(&legacy).unwrap();
    let mut child = Command::new(BIN)
        .args(["--listen", "127.0.0.1:0", "--no-session"])
        .env("NEXU_HOME", &home)
        .env("NEX_HOME", &legacy)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .unwrap();

    let endpoint_file = home.join("server.json");
    let deadline = Instant::now() + Duration::from_secs(10);
    while !endpoint_file.is_file() && Instant::now() < deadline {
        std::thread::sleep(Duration::from_millis(30));
    }
    assert!(endpoint_file.is_file(), "nexud did not publish its endpoint");
    let mode = std::fs::metadata(&endpoint_file).unwrap().permissions().mode() & 0o777;
    assert_eq!(mode, 0o600);
    let endpoint: serde_json::Value = serde_json::from_slice(&std::fs::read(&endpoint_file).unwrap()).unwrap();
    assert_eq!(endpoint["product"], "nexu");
    assert_eq!(endpoint["protocol"], PROTOCOL_VERSION);
    assert_eq!(endpoint["pid"], child.id());
    assert!(!legacy.join("server.json").exists());

    let status = run(&home, &["--status"]);
    assert!(status.status.success(), "{}", stderr(&status));
    assert!(stdout(&status).starts_with("running at "), "{}", stdout(&status));

    let stop = run(&home, &["--stop"]);
    assert!(stop.status.success(), "{}", stderr(&stop));
    assert!(stdout(&stop).contains("stopped"), "{}", stdout(&stop));

    let deadline = Instant::now() + Duration::from_secs(10);
    let mut exited = None;
    while Instant::now() < deadline {
        if let Some(s) = child.try_wait().unwrap() {
            exited = Some(s);
            break;
        }
        std::thread::sleep(Duration::from_millis(30));
    }
    if exited.is_none() {
        let _ = child.kill();
        let _ = child.wait();
    }
    assert!(exited.is_some_and(|s| s.success()), "nexud did not stop cleanly");
    assert!(!endpoint_file.exists(), "stop should remove the endpoint");
}
