//! End-to-end fixes at the tab/session and pane lifecycle boundary: explicit
//! `-s` constrains block IDs, non-tiled panes are reachable through `rex`,
//! and exited kept-open panes keep reads while refusing input and stale PID
//! reporting.
//!
//! Each test starts its own `nexud` and real PTY programs in a temporary home.

#![cfg(unix)]

use nex_core::client::{ClientEvent, Connection};
use nex_core::proto::{Reply, Request, ServerMsg};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Output, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{self, Receiver};
use std::time::{Duration, Instant};

const BIN: &str = env!("CARGO_BIN_EXE_nexud");
const REX_TIMEOUT: Duration = Duration::from_secs(30);

static NEXT: AtomicU64 = AtomicU64::new(1);

struct TempDir(PathBuf);

impl TempDir {
    fn new(name: &str) -> Self {
        let dir = std::env::temp_dir().join(format!(
            "nexu-rex-ownership-{name}-{}-{}",
            std::process::id(),
            NEXT.fetch_add(1, Ordering::Relaxed)
        ));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        TempDir(dir)
    }
}

impl Drop for TempDir {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

fn command_output_within(mut cmd: Command, timeout: Duration) -> Result<Output, String> {
    cmd.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
    let mut child = cmd.spawn().map_err(|e| e.to_string())?;
    let deadline = Instant::now() + timeout;
    loop {
        match child.try_wait() {
            Ok(Some(_)) => return child.wait_with_output().map_err(|e| e.to_string()),
            Ok(None) if Instant::now() >= deadline => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(format!("timed out after {timeout:?}"));
            }
            Ok(None) => std::thread::sleep(Duration::from_millis(20)),
            Err(e) => return Err(e.to_string()),
        }
    }
}

struct Home {
    root: PathBuf,
    home: PathBuf,
    user_home: PathBuf,
}

impl Home {
    fn new(root: &Path, name: &str) -> Self {
        let home = root.join(format!("Nexu Home {name}"));
        let user_home = root.join(format!("User Home {name}"));
        std::fs::create_dir_all(&home).unwrap();
        std::fs::create_dir_all(&user_home).unwrap();
        Home { root: root.to_path_buf(), home, user_home }
    }

    fn path_env(&self) -> std::ffi::OsString {
        let mut parts = vec![self.home.join("bin")];
        if let Some(path) = std::env::var_os("PATH") {
            parts.extend(std::env::split_paths(&path));
        }
        std::env::join_paths(parts).unwrap()
    }

    fn apply(&self, cmd: &mut Command) {
        cmd.env("NEXU_HOME", &self.home)
            .env("NEXU_AGENT_HOME", &self.user_home)
            .env("HOME", &self.user_home)
            .env("PATH", self.path_env());
    }

    fn server_command(&self) -> Command {
        let mut cmd = Command::new(BIN);
        cmd.args(["--listen", "127.0.0.1:0", "--shell", "/bin/sh", "--no-session"]);
        self.apply(&mut cmd);
        cmd.env("NEX_HOME", self.root.join("legacy"))
            .env("REX_SERVER", "unix:///foreign/rex.sock")
            .env("REX_BLOCK", "999")
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());
        cmd
    }

    fn rex(&self, args: &[&str]) -> Output {
        let mut cmd = Command::new(BIN);
        cmd.arg("rex").args(args);
        self.apply(&mut cmd);
        command_output_within(cmd, REX_TIMEOUT).unwrap_or_else(|e| panic!("rex {args:?}: {e}"))
    }
}

struct Server {
    child: Child,
    home: Home,
    endpoint: serde_json::Value,
}

impl Server {
    fn start(home: Home) -> Server {
        let mut child = home.server_command().spawn().unwrap();
        let file = home.home.join("server.json");
        let deadline = Instant::now() + Duration::from_secs(25);
        while !file.is_file() && Instant::now() < deadline {
            if let Ok(Some(status)) = child.try_wait() {
                panic!("nexud exited early: {status}");
            }
            std::thread::sleep(Duration::from_millis(40));
        }
        assert!(file.is_file(), "nexud did not publish server.json");
        let endpoint: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(&file).unwrap()).unwrap();
        assert_eq!(endpoint["product"], "nexu");
        Server { child, home, endpoint }
    }

    fn rex(&self, args: &[&str]) -> Output {
        self.home.rex(args)
    }

    fn stop(mut self) {
        let mut cmd = Command::new(BIN);
        cmd.arg("--stop");
        self.home.apply(&mut cmd);
        let _ = command_output_within(cmd, Duration::from_secs(10));
        let deadline = Instant::now() + Duration::from_secs(10);
        while Instant::now() < deadline {
            if matches!(self.child.try_wait(), Ok(Some(_))) {
                return;
            }
            std::thread::sleep(Duration::from_millis(40));
        }
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

impl Drop for Server {
    fn drop(&mut self) {
        if let Ok(None) = self.child.try_wait() {
            let mut cmd = Command::new(BIN);
            cmd.arg("--stop");
            self.home.apply(&mut cmd);
            let _ = command_output_within(cmd, Duration::from_secs(5));
            let deadline = Instant::now() + Duration::from_secs(5);
            while Instant::now() < deadline {
                if matches!(self.child.try_wait(), Ok(Some(_))) {
                    return;
                }
                std::thread::sleep(Duration::from_millis(40));
            }
            let _ = self.child.kill();
            let _ = self.child.wait();
        }
    }
}

fn out_text(out: &Output) -> String {
    String::from_utf8_lossy(&out.stdout).into_owned()
}

fn err_text(out: &Output) -> String {
    String::from_utf8_lossy(&out.stderr).into_owned()
}

fn code(out: &Output) -> i32 {
    out.status.code().unwrap_or(-1)
}

fn json_out(out: &Output) -> serde_json::Value {
    serde_json::from_slice(&out.stdout).unwrap_or_else(|e| {
        panic!(
            "not JSON ({e}): stdout={:?} stderr={:?}",
            out_text(out),
            err_text(out)
        )
    })
}

fn full_id(prefix: &str, n: u64) -> String {
    format!("{prefix}:00000000-0000-4000-8000-{n:012x}")
}

fn block_id(n: u64) -> String {
    full_id("block", n)
}

fn window_id(n: u64) -> String {
    full_id("window", n)
}

fn connect(server: &Server) -> (Connection, Receiver<Reply>) {
    let (tx, rx) = mpsc::channel();
    let conn = Connection::connect(
        server.endpoint["address"].as_str().unwrap(),
        server.endpoint["token"].as_str().unwrap(),
        "ownership-test",
        move |event| {
            if let ClientEvent::Message(ServerMsg::Reply { reply, .. }) = event {
                let _ = tx.send(reply);
            }
        },
    )
    .unwrap();
    (conn, rx)
}

fn ask(conn: &Connection, rx: &Receiver<Reply>, request: Request) -> Reply {
    conn.request(request);
    rx.recv_timeout(Duration::from_secs(10)).unwrap()
}

fn create_session(conn: &Connection, rx: &Receiver<Reply>, name: &str) -> (u64, u64, u64) {
    match ask(
        conn,
        rx,
        Request::CreateSession {
            name: Some(name.into()),
            cwd: None,
            command: Some(vec!["/bin/cat".into()]),
        },
    ) {
        Reply::Session(session, tab, pane) => (session, tab, pane),
        other => panic!("creating {name} failed: {other:?}"),
    }
}

fn capture_until(server: &Server, args: &[&str], needle: &str) -> String {
    let deadline = Instant::now() + Duration::from_secs(10);
    loop {
        let out = server.rex(args);
        let text = out_text(&out);
        if code(&out) == 0 && text.contains(needle) {
            return text;
        }
        assert!(
            Instant::now() < deadline,
            "capture {args:?} never showed {needle:?}: code={} out={text:?} err={:?}",
            code(&out),
            err_text(&out)
        );
        std::thread::sleep(Duration::from_millis(50));
    }
}

fn block_row(server: &Server, session: &str, id: &str) -> Option<serde_json::Value> {
    let out = server.rex(&["block", "ls", "-s", session, "--json"]);
    if code(&out) != 0 {
        return None;
    }
    json_out(&out)["blocks"]
        .as_array()
        .and_then(|blocks| blocks.iter().find(|b| b["block_id"] == id).cloned())
}

fn block_row_until(server: &Server, session: &str, id: &str, what: &str, ready: impl Fn(&serde_json::Value) -> bool) -> serde_json::Value {
    let deadline = Instant::now() + Duration::from_secs(10);
    loop {
        if let Some(row) = block_row(server, session, id)
            && ready(&row)
        {
            return row;
        }
        assert!(Instant::now() < deadline, "block {id} never became {what}");
        std::thread::sleep(Duration::from_millis(100));
    }
}

#[test]
fn explicit_session_constrains_block_ids_and_omitted_session_follows_the_moved_tab() {
    let tmp = TempDir::new("routing");
    let server = Server::start(Home::new(&tmp.0, "routing"));
    let (conn, rx) = connect(&server);
    let (_alpha, alpha_tab, alpha_pane) = create_session(&conn, &rx, "alpha");
    let (bravo, _bravo_tab, _bravo_pane) = create_session(&conn, &rx, "bravo");
    assert!(matches!(
        ask(
            &conn,
            &rx,
            Request::MoveTabToSession { tab: alpha_tab, session: bravo, index: None }
        ),
        Reply::Ok
    ));
    let id = block_id(alpha_pane);
    let number = alpha_pane.to_string();

    let capture = server.rex(&["capture", "-s", "alpha", "-b", &id, "--trim"]);
    assert_eq!(code(&capture), 3, "{:?}", err_text(&capture));
    assert!(err_text(&capture).contains("not in session"), "{:?}", err_text(&capture));

    let send = server.rex(&["send", "-s", "alpha", "-b", &number, "MISROUTED"]);
    assert_ne!(code(&send), 0, "{:?}", out_text(&send));
    assert!(err_text(&send).contains("not in session"), "{:?}", err_text(&send));

    let key = server.rex(&["send-key", "-s", "alpha", "-b", &id, "enter"]);
    assert_ne!(code(&key), 0, "{:?}", out_text(&key));
    assert!(err_text(&key).contains("not in session"), "{:?}", err_text(&key));

    let wait = server.rex(&["wait", "-s", "alpha", &number]);
    assert_eq!(code(&wait), 3, "{:?}", err_text(&wait));
    assert!(err_text(&wait).contains("not in session"), "{:?}", err_text(&wait));

    let split = server.rex(&["run", "-s", "alpha", "--split", "right", "-b", &id, "--", "/bin/true"]);
    assert_ne!(code(&split), 0, "{:?}", out_text(&split));
    assert!(err_text(&split).contains("not in session"), "{:?}", err_text(&split));

    let routed = server.rex(&["send", "--submit", "-s", "bravo", "-b", &id, "ROUTED"]);
    assert_eq!(code(&routed), 0, "{:?}", err_text(&routed));
    let captured = capture_until(&server, &["capture", "-s", "bravo", "-b", &id, "--trim"], "ROUTED");
    assert!(!captured.contains("MISROUTED"), "{captured:?}");

    // Without -s, the block ID still follows its moved tab.
    let followed = server.rex(&["send", "--submit", "-b", &id, "FOLLOWED"]);
    assert_eq!(code(&followed), 0, "{:?}", err_text(&followed));
    let captured = capture_until(&server, &["capture", "-b", &id, "--trim"], "FOLLOWED");
    assert!(!captured.contains("MISROUTED"), "{captured:?}");
    server.stop();
}

#[test]
fn non_tiled_panes_are_listed_read_written_and_keep_their_window_and_layout_rules() {
    let tmp = TempDir::new("nontiled");
    let server = Server::start(Home::new(&tmp.0, "nontiled"));
    let (conn, rx) = connect(&server);
    let (alpha, alpha_tab, alpha_pane) = create_session(&conn, &rx, "alpha");
    let (_bravo, _bravo_tab, bravo_pane) = create_session(&conn, &rx, "bravo");
    let float = match ask(
        &conn,
        &rx,
        Request::NewFloat {
            tab: alpha_tab,
            bounds: [0.1, 0.1, 0.5, 0.5],
            cwd: None,
            command: Some(vec!["/bin/cat".into()]),
        },
    ) {
        Reply::Pane(pane) => pane,
        other => panic!("creating float failed: {other:?}"),
    };
    let hidden = match ask(
        &conn,
        &rx,
        Request::NewHiddenPane {
            session: alpha,
            cwd: None,
            command: Some(vec!["/bin/cat".into()]),
        },
    ) {
        Reply::Pane(pane) => pane,
        other => panic!("creating hidden pane failed: {other:?}"),
    };
    assert!(matches!(
        ask(&conn, &rx, Request::RenamePane { pane: float, name: Some("floater".into()) }),
        Reply::Ok
    ));
    assert!(matches!(
        ask(&conn, &rx, Request::RenamePane { pane: hidden, name: Some("hider".into()) }),
        Reply::Ok
    ));
    // The moved tab takes its floating pane; the hidden pane stays in alpha.
    assert!(matches!(
        ask(
            &conn,
            &rx,
            Request::MoveTabToSession { tab: alpha_tab, session: _bravo, index: None }
        ),
        Reply::Ok
    ));

    let ls = server.rex(&["block", "ls", "-A", "--json"]);
    assert_eq!(code(&ls), 0, "{:?}", err_text(&ls));
    let list = json_out(&ls);
    let blocks = list["blocks"].as_array().unwrap();
    let find = |id: &str| {
        blocks
            .iter()
            .find(|b| b["block_id"] == id)
            .unwrap_or_else(|| panic!("missing {id} in {list:?}"))
    };
    let float_row = find(&block_id(float));
    assert_eq!(float_row["window_id"], window_id(alpha_tab), "{float_row:?}");
    assert_eq!(float_row["placement"], "placed", "{float_row:?}");
    assert!(float_row["layer_id"].as_str().is_some(), "{float_row:?}");
    let hidden_row = find(&block_id(hidden));
    assert!(hidden_row["window_id"].is_null(), "{hidden_row:?}");
    assert!(hidden_row["layer_id"].is_null(), "{hidden_row:?}");
    assert_eq!(hidden_row["placement"], "detached", "{hidden_row:?}");
    assert_eq!(find(&block_id(alpha_pane))["window_id"], window_id(alpha_tab));
    find(&block_id(bravo_pane));

    let sent = server.rex(&["send", "--submit", "-b", "floater", "FLOATOK"]);
    assert_eq!(code(&sent), 0, "{:?}", err_text(&sent));
    capture_until(&server, &["capture", "-b", "floater", "--trim"], "FLOATOK");
    let sent = server.rex(&["send", "--submit", "-b", "hider", "HIDDENOK"]);
    assert_eq!(code(&sent), 0, "{:?}", err_text(&sent));
    capture_until(&server, &["capture", "-b", "hider", "--trim"], "HIDDENOK");

    let wrong_float = server.rex(&["capture", "-s", "alpha", "-b", "floater", "--trim"]);
    assert_eq!(code(&wrong_float), 3, "{:?}", err_text(&wrong_float));
    let wrong_hidden = server.rex(&["capture", "-s", "bravo", "-b", "hider", "--trim"]);
    assert_eq!(code(&wrong_hidden), 3, "{:?}", err_text(&wrong_hidden));

    let split_float = server.rex(&["run", "-s", "bravo", "--split", "right", "-b", "floater", "--", "/bin/true"]);
    assert_ne!(code(&split_float), 0, "{:?}", out_text(&split_float));
    assert!(err_text(&split_float).contains("floating"), "{:?}", err_text(&split_float));
    let split_hidden = server.rex(&["run", "-s", "alpha", "--split", "right", "-b", "hider", "--", "/bin/true"]);
    assert_ne!(code(&split_hidden), 0, "{:?}", out_text(&split_hidden));
    assert!(err_text(&split_hidden).contains("not in a window"), "{:?}", err_text(&split_hidden));
    server.stop();
}

#[test]
fn exited_kept_open_panes_keep_reads_reject_input_and_clear_program_and_pid() {
    let tmp = TempDir::new("exited");
    let server = Server::start(Home::new(&tmp.0, "exited"));
    let run = server.rex(&[
        "run",
        "-s",
        "alpha",
        "--label",
        "kept",
        "--keep-open",
        "--wait",
        "--",
        "/bin/sh",
        "-c",
        "printf bye; exit 4",
    ]);
    assert_eq!(code(&run), 4, "{:?} {:?}", out_text(&run), err_text(&run));
    let id = out_text(&run).lines().next().unwrap().trim().to_owned();
    assert!(id.starts_with("block:"), "{id:?}");

    let capture = server.rex(&["capture", "-b", &id, "--trim"]);
    assert_eq!(code(&capture), 0, "{:?}", err_text(&capture));
    assert!(out_text(&capture).contains("bye"), "{:?}", out_text(&capture));

    let send = server.rex(&["send", "-b", &id, "dead"]);
    assert_ne!(code(&send), 0, "{:?}", out_text(&send));
    assert!(err_text(&send).contains("exited"), "{:?}", err_text(&send));
    let key = server.rex(&["send-key", "-b", &id, "enter"]);
    assert_ne!(code(&key), 0, "{:?}", out_text(&key));
    assert!(err_text(&key).contains("exited"), "{:?}", err_text(&key));

    let ls = server.rex(&["block", "ls", "-s", "alpha", "--json"]);
    assert_eq!(code(&ls), 0, "{:?}", err_text(&ls));
    let list = json_out(&ls);
    let row = list["blocks"]
        .as_array()
        .unwrap()
        .iter()
        .find(|b| b["block_id"] == id.as_str())
        .unwrap_or_else(|| panic!("kept block missing from {list:?}"));
    assert_eq!(row["exited"], 4, "{row:?}");
    assert!(row["program"].is_null(), "{row:?}");
    assert!(row["pid"].is_null(), "{row:?}");

    let table = server.rex(&["block", "ls", "-s", "alpha"]);
    assert_eq!(code(&table), 0, "{:?}", err_text(&table));
    let text = out_text(&table);
    assert!(text.contains("EXITED"), "{text:?}");
    assert!(
        text.lines().any(|line| line.contains("kept") && line.split_whitespace().last() == Some("4")),
        "{text:?}"
    );
    server.stop();
}

#[test]
fn active_foreground_pid_matches_the_foreground_program_and_is_not_the_parent_shell() {
    let tmp = TempDir::new("fgpid");
    let server = Server::start(Home::new(&tmp.0, "fgpid"));
    let run = server.rex(&[
        "run",
        "-s",
        "alpha",
        "--label",
        "active",
        "--",
        "/bin/bash",
        "--noprofile",
        "--norc",
        "-i",
    ]);
    assert_eq!(code(&run), 0, "{:?}", err_text(&run));
    let id = out_text(&run).lines().next().unwrap().trim().to_owned();
    let initial = block_row_until(&server, "alpha", &id, "the shell", |row| row["program"].as_str() == Some("bash"));
    let shell_pid = initial["pid"].as_u64();

    let sent = server.rex(&["send", "--submit", "-b", &id, "sleep 30"]);
    assert_eq!(code(&sent), 0, "{:?}", err_text(&sent));
    let row = block_row_until(&server, "alpha", &id, "sleep in front", |row| row["program"].as_str() == Some("sleep"));
    if let Some(pid) = row["pid"].as_u64() {
        assert_ne!(
            Some(pid),
            shell_pid,
            "sleep was reported with the parent shell's PID: initial={initial:?} sleep={row:?}"
        );
        #[cfg(target_os = "linux")]
        assert_eq!(
            std::fs::read_to_string(format!("/proc/{pid}/comm")).unwrap().trim(),
            "sleep",
            "foreground PID does not belong to sleep: {row:?}"
        );
    }
    server.stop();
}
