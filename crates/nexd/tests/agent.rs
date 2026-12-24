//! End-to-end tests for Nexu's `rex` command: real `nexud`, real `rex`
//! (including the Windows `rex.cmd`), real programs in panes, and isolated
//! temporary homes so no real Agent configuration is read or written.

use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpListener;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Output, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc;
use std::time::{Duration, Instant};

const BIN: &str = env!("CARGO_BIN_EXE_nexud");

static NEXT: AtomicU64 = AtomicU64::new(1);

struct TempDir(PathBuf);

impl TempDir {
    fn new(name: &str) -> Self {
        #[cfg(unix)]
        let base = {
            let short = PathBuf::from("/tmp");
            if short.is_dir() { short } else { std::env::temp_dir() }
        };
        #[cfg(not(unix))]
        let base = std::env::temp_dir();
        let dir = base.join(format!(
            "nexu-agent-{name}-{}-{}",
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
    opts.open(path).unwrap().write_all(body.as_bytes()).unwrap();
}

const REX_TIMEOUT: Duration = Duration::from_secs(30);

#[cfg(windows)]
fn kill_tree(pid: u32) {
    let mut cmd = Command::new("taskkill");
    cmd.args(["/PID", &pid.to_string(), "/T", "/F"]).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
    let Ok(mut child) = cmd.spawn() else { return };
    let deadline = Instant::now() + Duration::from_secs(3);
    while Instant::now() < deadline {
        if matches!(child.try_wait(), Ok(Some(_))) {
            return;
        }
        std::thread::sleep(Duration::from_millis(20));
    }
    let _ = child.kill();
    let _ = child.wait();
}

fn command_output_within(mut cmd: Command, timeout: Duration) -> Result<Output, String> {
    cmd.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
    let mut child = cmd.spawn().map_err(|e| e.to_string())?;
    let mut stdout = child.stdout.take().ok_or("stdout was not piped")?;
    let mut stderr = child.stderr.take().ok_or("stderr was not piped")?;
    let out_reader = std::thread::spawn(move || {
        let mut buf = Vec::new();
        stdout.read_to_end(&mut buf).map(|_| buf)
    });
    let err_reader = std::thread::spawn(move || {
        let mut buf = Vec::new();
        stderr.read_to_end(&mut buf).map(|_| buf)
    });
    let deadline = Instant::now() + timeout;
    let status = loop {
        match child.try_wait() {
            Ok(Some(status)) => break status,
            Ok(None) if Instant::now() >= deadline => {
                #[cfg(windows)]
                kill_tree(child.id());
                let _ = child.kill();
                let _ = child.wait();
                // A still-closing descendant may hold the pipes; do not make
                // the timeout itself wait on the readers.
                drop(out_reader);
                drop(err_reader);
                return Err(format!("timed out after {timeout:?}"));
            }
            Ok(None) => std::thread::sleep(Duration::from_millis(20)),
            Err(e) => return Err(e.to_string()),
        }
    };
    let stdout = out_reader
        .join()
        .map_err(|_| "stdout reader panicked".to_owned())?
        .map_err(|e| e.to_string())?;
    let stderr = err_reader
        .join()
        .map_err(|_| "stderr reader panicked".to_owned())?
        .map_err(|e| e.to_string())?;
    Ok(Output { status, stdout, stderr })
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

    fn rex_path_env(&self) -> std::ffi::OsString {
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
            .env("USERPROFILE", &self.user_home)
            .env("APPDATA", self.user_home.join("AppData/Roaming"))
            .env("XDG_CONFIG_HOME", self.user_home.join(".config"))
            .env("PATH", std::env::var_os("PATH").unwrap_or_default());
        // A parent pane's Rex/Nex context must not reach these isolated commands.
        for name in [
            nex_core::paths::REX_INSTANCE_ENV,
            "NEXU_REX_LISTEN",
            "REX_SERVER",
            "REX_BLOCK",
            "REX_SESSION",
            "REX_WINDOW",
            "NEX_HOME",
            "NEX_SERVER_BIN",
            "NEX_BLOCK",
            "NEX_SESSION",
            "NEXU_PANE_ID",
            "NEXU",
            "NEXU_TOKEN",
        ] {
            cmd.env_remove(name);
        }
    }

    fn server_command(&self, extra: &[(&str, &str)], no_session: bool) -> Command {
        let mut cmd = Command::new(BIN);
        cmd.args(["--listen", "127.0.0.1:0"]);
        #[cfg(windows)]
        cmd.args(["--shell", "cmd.exe"]);
        #[cfg(not(windows))]
        cmd.args(["--shell", "/bin/sh"]);
        if no_session {
            cmd.arg("--no-session");
        }
        self.apply(&mut cmd);
        // Legacy Nex variables and a Rex context must not reach panes.
        cmd.env("NEX_HOME", self.root.join("legacy"))
            .env("NEX_SERVER_BIN", self.root.join("legacy-nexd"))
            .env("NEX_BLOCK", "legacy-block")
            .env("NEX_SESSION", "legacy-session")
            .env("REX_SERVER", "unix:///foreign/rex.sock")
            .env("REX_SESSION", "foreign-session")
            .env("REX_WINDOW", "foreign-window")
            .env("REX_BLOCK", "999")
            .env(nex_core::paths::REX_INSTANCE_ENV, "stale-generation");
        for (k, v) in extra {
            cmd.env(k, v);
        }
        cmd.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
        cmd
    }

    fn rex(&self, args: &[&str]) -> Output {
        self.rex_with_env(args, &[])
    }

    fn rex_with_env(&self, args: &[&str], extra: &[(&str, &str)]) -> Output {
        let wrapper = self.home.join("bin").join(if cfg!(windows) { "rex.cmd" } else { "rex" });
        #[cfg(windows)]
        let mut cmd = if wrapper.is_file() {
            let mut c = Command::new("cmd.exe");
            c.args(["/D", "/C", "rex"]);
            c.args(args);
            c
        } else {
            let mut c = Command::new(BIN);
            c.arg("rex").args(args);
            c
        };
        #[cfg(not(windows))]
        let mut cmd = if wrapper.is_file() {
            let mut c = Command::new(&wrapper);
            c.args(args);
            c
        } else {
            let mut c = Command::new(BIN);
            c.arg("rex").args(args);
            c
        };
        self.apply(&mut cmd);
        cmd.env("PATH", self.rex_path_env());
        for (k, v) in extra {
            cmd.env(k, v);
        }
        command_output_within(cmd, REX_TIMEOUT).unwrap_or_else(|e| panic!("rex {args:?}: {e}"))
    }
}

struct Server {
    child: Child,
    home: Home,
    endpoint: serde_json::Value,
}

impl Server {
    fn start(home: Home, extra: &[(&str, &str)], no_session: bool) -> Server {
        let mut child = home.server_command(extra, no_session).spawn().unwrap();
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
        let server = Server { child, home, endpoint };
        if !no_session {
            let deadline = Instant::now() + Duration::from_secs(20);
            loop {
                let ls = server.home.rex(&["ls", "--json"]);
                if code(&ls) == 0
                    && json_out(&ls)["sessions"].as_array().is_some_and(|s| !s.is_empty())
                {
                    break;
                }
                assert!(Instant::now() < deadline, "first session did not start: {:?} {:?}", out_text(&ls), err_text(&ls));
                std::thread::sleep(Duration::from_millis(100));
            }
        }
        server
    }

    fn pid(&self) -> u64 {
        self.endpoint["pid"].as_u64().unwrap()
    }

    fn listeners(&self) -> Vec<String> {
        self.endpoint["rex_listeners"]
            .as_array()
            .map(|a| a.iter().filter_map(|v| v.as_str().map(str::to_owned)).collect())
            .unwrap_or_default()
    }

    fn stop(mut self) {
        let mut cmd = Command::new(BIN);
        cmd.arg("--stop");
        self.home.apply(&mut cmd);
        let _ = command_output_within(cmd, Duration::from_secs(10));
        let deadline = Instant::now() + Duration::from_secs(10);
        while Instant::now() < deadline {
            if let Ok(Some(_)) = self.child.try_wait() {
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
        panic!("not JSON ({e}): stdout={:?} stderr={:?}", out_text(out), err_text(out))
    })
}

fn first_block(server: &Server) -> String {
    let out = server.home.rex(&["block", "ls", "--json"]);
    assert_eq!(code(&out), 0, "{}", err_text(&out));
    let blocks = json_out(&out);
    blocks["blocks"]
        .as_array()
        .and_then(|a| a.first())
        .and_then(|b| b["block_id"].as_str())
        .map(str::to_owned)
        .unwrap_or_else(|| panic!("no blocks in {blocks}"))
}

fn generation(server: &Server) -> String {
    server.endpoint["generation"]
        .as_str()
        .filter(|s| !s.is_empty())
        .expect("server endpoint has a generation")
        .to_owned()
}

#[test]
fn agent_integration_uses_only_the_injected_home_and_session_start_has_no_credentials() {
    let root = TempDir::new("skill");
    let home = Home::new(&root.0, "skill");
    std::fs::create_dir_all(home.user_home.join(".claude")).unwrap();
    std::fs::create_dir_all(home.user_home.join(".codex")).unwrap();
    std::fs::write(home.user_home.join(".claude/settings.json"), r#"{"model":"opus"}"#).unwrap();

    let status = home.rex(&["skill", "status"]);
    assert_eq!(code(&status), 0, "{}", err_text(&status));
    assert!(out_text(&status).contains("Claude Code: skill missing"));

    let setup = home.rex(&["skill", "setup"]);
    assert_eq!(code(&setup), 0, "{}", err_text(&setup));
    let skill = home.user_home.join(".claude/skills/rex/SKILL.md");
    assert!(skill.is_file());
    assert!(std::fs::read_to_string(home.user_home.join(".claude/settings.json")).unwrap().contains("rex __internal session-start"));
    assert!(home.user_home.join(".agents/skills/rex/SKILL.md").is_file());
    assert!(home.user_home.join(".codex/hooks.json").is_file());

    let again = home.rex(&["skill", "setup"]);
    assert_eq!(code(&again), 0, "{}", err_text(&again));
    assert!(out_text(&again).contains("Already set up."));

    let secret = "supersecret-token-must-not-appear";
    let foreign_session = home.rex_with_env(
        &["__internal", "session-start", "--agent", "claude"],
        &[("NEXU", "1"), ("REX_BLOCK", "7"), ("REX_SERVER", "npipe://test-pipe"), ("NEXU_TOKEN", secret)],
    );
    assert_eq!(code(&foreign_session), 0, "{}", err_text(&foreign_session));
    assert!(out_text(&foreign_session).is_empty(), "{:?}", out_text(&foreign_session));
    assert!(!out_text(&foreign_session).contains(secret));

    // Outside a Nexu pane the hook prints nothing: a real Rex there keeps its own.
    let outside = home.rex_with_env(&["__internal", "session-start"], &[("NEXU", "0"), ("REX_BLOCK", "7")]);
    assert_eq!(code(&outside), 0);
    assert!(out_text(&outside).is_empty());

    let remove = home.rex(&["skill", "remove"]);
    assert_eq!(code(&remove), 0, "{}", err_text(&remove));
    assert!(!skill.exists());
    let settings: serde_json::Value =
        serde_json::from_str(&std::fs::read_to_string(home.user_home.join(".claude/settings.json")).unwrap()).unwrap();
    assert_eq!(settings["model"], "opus");
    assert!(settings["hooks"]["SessionStart"].as_array().is_none_or(|a| a.is_empty()));
}

#[test]
fn skill_status_reports_a_hook_for_another_system_and_remove_keeps_it() {
    let root = TempDir::new("otherhook");
    let home = Home::new(&root.0, "otherhook");
    std::fs::create_dir_all(home.user_home.join(".claude")).unwrap();
    let command = if cfg!(windows) {
        "/bin/sh -c 'rex __internal session-start --agent claude 2>/dev/null; : nexu-installed'"
    } else {
        "cmd.exe /c \"rex __internal session-start --agent claude 2>nul & rem nexu-installed\""
    };
    let settings = serde_json::json!({
        "hooks": {
            "SessionStart": [{ "hooks": [{ "type": "command", "command": command, "timeout": 5 }] }]
        }
    });
    let path = home.user_home.join(".claude/settings.json");
    let before = serde_json::to_string(&settings).unwrap();
    std::fs::write(&path, &before).unwrap();
    let status = home.rex(&["skill", "status"]);
    assert_eq!(code(&status), 0, "{}", err_text(&status));
    assert!(out_text(&status).contains("another system"), "{:?}", out_text(&status));
    let remove = home.rex(&["skill", "remove"]);
    assert_eq!(code(&remove), 0, "{}", err_text(&remove));
    assert_eq!(std::fs::read_to_string(&path).unwrap(), before);
    assert!(out_text(&remove).contains("another system"), "{:?}", out_text(&remove));
}

#[cfg(unix)]
#[test]
fn unix_socket_is_private_and_agent_commands_work() {
    use std::os::unix::fs::PermissionsExt;
    let root = TempDir::new("unix");
    let home = Home::new(&root.0, "unix");
    let server = Server::start(home, &[], false);
    let listeners = server.listeners();
    assert_eq!(listeners.len(), 1, "{listeners:?}");
    assert!(listeners[0].starts_with("unix://"), "{listeners:?}");
    let socket = nex_core::paths::unix_endpoint_path(&listeners[0]).unwrap();
    assert_eq!(std::fs::metadata(&socket).unwrap().permissions().mode() & 0o777, 0o600);
    assert_eq!(socket, server.home.home.join("rex.sock"));

    let who = server.home.rex(&["whoami", "--json"]);
    assert_eq!(code(&who), 0, "{}", err_text(&who));
    let who = json_out(&who);
    assert_eq!(who["version"], format!("nexu {}", nex_core::server::VERSION));
    assert_eq!(who["pid"], server.pid());
    // A foreign REX_SERVER does not redirect automatic discovery.
    let foreign = server
        .home
        .rex_with_env(&["whoami", "--json"], &[("REX_SERVER", "unix:///foreign/rex.sock")]);
    assert_eq!(code(&foreign), 0, "{}", err_text(&foreign));
    assert_eq!(json_out(&foreign)["pid"], server.pid());

    // The first pane sees this server's own context and none of the inherited one.
    let out_file = server.home.root.join("pane-env.txt");
    let run = server.home.rex(&[
        "run",
        "--wait",
        "--",
        "/bin/sh",
        "-c",
        &format!(
            "printf '%s|%s|%s|%s|%s|%s' \"$REX_SERVER\" \"$NEXU\" \"$NEXU_PANE_ID\" \"$NEX_SESSION\" \"$REX_WINDOW\" \"$NEXU_REX_INSTANCE\" > '{}'",
            out_file.display()
        ),
    ]);
    assert_eq!(code(&run), 0, "{}", err_text(&run));
    let pane = std::fs::read_to_string(&out_file).unwrap();
    let parts: Vec<&str> = pane.split('|').collect();
    assert_eq!(parts[0], listeners[0]);
    assert_eq!(parts[1], "1");
    assert!(!parts[2].is_empty());
    assert_eq!(parts[3], "");
    assert_eq!(parts[4], "");
    assert_eq!(parts[5], generation(&server));

    let calc = server.home.rex(&[
        "run",
        "--split",
        "right",
        "--focus=false",
        "--label",
        "calc",
        "--env",
        "PS1=",
        "--",
        "/bin/sh",
    ]);
    assert_eq!(code(&calc), 0, "{}", err_text(&calc));
    let sent = server.home.rex(&["send", "--submit", "-b", "calc", "echo $((6*7))"]);
    assert_eq!(code(&sent), 0, "{}", err_text(&sent));
    let deadline = Instant::now() + Duration::from_secs(10);
    loop {
        let cap = server.home.rex(&["capture", "-b", "calc", "--trim"]);
        if out_text(&cap).lines().any(|l| l.trim() == "42") {
            break;
        }
        assert!(Instant::now() < deadline, "capture never showed 42: {:?}", out_text(&cap));
        std::thread::sleep(Duration::from_millis(100));
    }

    let env_run = server.home.rex(&["run", "--wait", "--env", "NEX_TEST_ENV=ok", "--", "/bin/sh", "-c", "test \"$NEX_TEST_ENV\" = ok"]);
    assert_eq!(code(&env_run), 0, "{}", err_text(&env_run));

    let wait7 = server.home.rex(&["run", "--wait", "--", "/bin/sh", "-c", "exit 7"]);
    assert_eq!(code(&wait7), 7, "{}", err_text(&wait7));

    let kept = server.home.rex(&[
        "run",
        "--split",
        "right",
        "--focus=false",
        "--label",
        "kept",
        "--keep-open",
        "--",
        "/bin/sh",
        "-c",
        "echo bye; exit 4",
    ]);
    assert_eq!(code(&kept), 0, "{}", err_text(&kept));
    let wait4 = server.home.rex(&["wait", "kept"]);
    assert_eq!(code(&wait4), 4, "{}", err_text(&wait4));
    let cap = server.home.rex(&["capture", "-b", "kept", "--trim"]);
    assert!(out_text(&cap).contains("bye"), "{:?}", out_text(&cap));

    let legacy = server.home.rex(&["run", "--wait", "--", "/bin/sh", "-c", "test -z \"$NEX_SESSION\" && test -z \"$REX_SESSION\" && test -z \"$REX_WINDOW\""]);
    assert_eq!(code(&legacy), 0, "{}", err_text(&legacy));
}

#[test]
fn disabled_listener_falls_back_to_the_app_for_plain_send_and_capture() {
    let root = TempDir::new("fallback");
    let home = Home::new(&root.0, "fallback");
    let server = Server::start(home, &[("NEXU_REX_LISTEN", "none")], true);
    assert!(server.listeners().is_empty(), "{:?}", server.listeners());
    let current_generation = generation(&server);

    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let address = listener.local_addr().unwrap().to_string();
    let token = "test-app-token";
    write_private(
        &server.home.home.join("plugins.json"),
        &serde_json::json!({ "address": address, "token": token, "pid": std::process::id() }).to_string(),
    );
    let (tx, rx) = mpsc::channel::<String>();
    std::thread::spawn(move || {
        for stream in listener.incoming().take(12) {
            let Ok(stream) = stream else { continue };
            let mut reader = BufReader::new(stream.try_clone().unwrap());
            let mut line = String::new();
            if reader.read_line(&mut line).unwrap_or(0) == 0 {
                continue;
            }
            let req: serde_json::Value = serde_json::from_str(&line).unwrap_or(serde_json::Value::Null);
            if let Some(host) = req["host"].as_str() {
                let _ = tx.send(host.to_owned());
                let value = match (host, req["params"]["block_id"].as_u64()) {
                    ("block_text", Some(7)) => serde_json::json!("fallback text\n"),
                    ("block_text", Some(10)) => serde_json::json!("pane ten\n"),
                    _ => serde_json::Value::Null,
                };
                let _ = writeln!(stream.try_clone().unwrap(), "{}", serde_json::json!({ "value": value }));
            }
        }
    });

    // An explicit endpoint that fails must not be retried through the app.
    let explicit = server.home.rex(&["-S", "npipe://nexu-missing", "capture", "-b", "7"]);
    assert_ne!(code(&explicit), 0, "{:?} {:?}", out_text(&explicit), err_text(&explicit));
    assert!(err_text(&explicit).contains("could not reach"), "{}", err_text(&explicit));

    let capture = server.home.rex(&["capture", "-b", "7", "--trim"]);
    assert_eq!(code(&capture), 0, "{}", err_text(&capture));
    assert_eq!(out_text(&capture).trim(), "fallback text");

    let submit = server.home.rex(&["send", "--submit", "-b", "7", "hi"]);
    assert_eq!(code(&submit), 2, "{}", err_text(&submit));
    assert!(err_text(&submit).contains("NEXU_REX_LISTEN"), "{}", err_text(&submit));

    let send = server.home.rex(&["send", "-b", "7", "hello"]);
    assert_eq!(code(&send), 0, "{}", err_text(&send));
    let mut legacy = server.endpoint.clone();
    legacy["protocol"] = serde_json::json!(7);
    legacy["rex_listeners"] = serde_json::json!(["npipe://legacy-listener"]);
    let path = server.home.home.join("server.json");
    write_private(&path, &legacy.to_string());
    let legacy_capture = server.home.rex(&["capture", "-b", "block:00000000-0000-4000-8000-00000000000a"]);
    write_private(&path, &server.endpoint.to_string());
    assert_eq!(out_text(&legacy_capture).trim(), "pane ten");

    // A foreign REX_SERVER invalidates its REX_BLOCK: without -b the app is
    // not asked to touch this machine's 7; an explicit -b still targets 7.
    let foreign = [("REX_SERVER", "npipe://foreign-pipe"), ("REX_BLOCK", "7")];
    let foreign_capture = server.home.rex_with_env(&["capture", "--trim"], &foreign);
    assert_eq!(code(&foreign_capture), 2, "{}", err_text(&foreign_capture));
    assert!(err_text(&foreign_capture).contains("name a block with -b"), "{}", err_text(&foreign_capture));
    let foreign_send = server.home.rex_with_env(&["send", "sample"], &foreign);
    assert_eq!(code(&foreign_send), 2, "{}", err_text(&foreign_send));
    assert!(err_text(&foreign_send).contains("name a block with -b"), "{}", err_text(&foreign_send));
    let with_session = server.home.rex(&["send", "-b", "7", "-s", "work", "sample"]);
    assert_eq!(code(&with_session), 2, "{}", err_text(&with_session));
    let with_session = server.home.rex(&["capture", "-b", "7", "-s", "work"]);
    assert_eq!(code(&with_session), 2, "{}", err_text(&with_session));
    let explicit_capture = server.home.rex_with_env(&["capture", "-b", "7", "--trim"], &foreign);
    assert_eq!(code(&explicit_capture), 0, "{}", err_text(&explicit_capture));
    assert_eq!(out_text(&explicit_capture).trim(), "fallback text");
    let explicit_send = server.home.rex_with_env(&["send", "-b", "7", "explicit"], &foreign);
    assert_eq!(code(&explicit_send), 0, "{}", err_text(&explicit_send));

    // A pane of a server without a listener has no REX_SERVER and keeps its
    // own REX_BLOCK, but only in this server generation.
    let own = [
        ("REX_SERVER", ""),
        ("REX_BLOCK", "7"),
        ("NEXU_REX_INSTANCE", current_generation.as_str()),
    ];
    let own_capture = server.home.rex_with_env(&["capture", "--trim"], &own);
    assert_eq!(code(&own_capture), 0, "{}", err_text(&own_capture));
    assert_eq!(out_text(&own_capture).trim(), "fallback text");
    let own_send = server.home.rex_with_env(&["send", "own"], &own);
    assert_eq!(code(&own_send), 0, "{}", err_text(&own_send));
    let stale = [("REX_SERVER", ""), ("REX_BLOCK", "7"), ("NEXU_REX_INSTANCE", "old-generation")];
    let stale_capture = server.home.rex_with_env(&["capture", "--trim"], &stale);
    assert_eq!(code(&stale_capture), 2, "{}", err_text(&stale_capture));
    let stale_send = server.home.rex_with_env(&["send", "stale"], &stale);
    assert_eq!(code(&stale_send), 2, "{}", err_text(&stale_send));
    let stale_explicit = server.home.rex_with_env(&["capture", "-b", "7", "--trim"], &stale);
    assert_eq!(code(&stale_explicit), 0, "{}", err_text(&stale_explicit));
    assert_eq!(out_text(&stale_explicit).trim(), "fallback text");
    let valid_session = server.home.rex_with_env(
        &["__internal", "session-start", "--agent", "claude"],
        &[
            ("NEXU", "1"),
            ("REX_SERVER", ""),
            ("REX_BLOCK", "7"),
            ("NEXU_REX_INSTANCE", current_generation.as_str()),
        ],
    );
    assert_eq!(code(&valid_session), 0, "{}", err_text(&valid_session));
    let text = out_text(&valid_session);
    assert!(text.contains("REX_BLOCK=7") && !text.contains("REX_SERVER="), "{text}");
    let stale_session = server.home.rex_with_env(
        &["__internal", "session-start", "--agent", "claude"],
        &[("NEXU", "1"), ("REX_SERVER", ""), ("REX_BLOCK", "7"), ("NEXU_REX_INSTANCE", "old-generation")],
    );
    assert_eq!(code(&stale_session), 0, "{}", err_text(&stale_session));
    assert!(out_text(&stale_session).is_empty(), "{:?}", out_text(&stale_session));
    let foreign_session = server.home.rex_with_env(
        &["__internal", "session-start", "--agent", "claude"],
        &[("NEXU", "1"), ("REX_SERVER", "npipe://foreign-pipe"), ("REX_BLOCK", "7")],
    );
    assert_eq!(code(&foreign_session), 0, "{}", err_text(&foreign_session));
    assert!(out_text(&foreign_session).is_empty(), "{:?}", out_text(&foreign_session));

    // Plugin commands use the same validated context.
    let stale_focus = server.home.rex_with_env(&["focus"], &stale);
    assert_eq!(code(&stale_focus), 2, "{}", err_text(&stale_focus));
    let own_focus = server.home.rex_with_env(&["focus"], &own);
    assert_eq!(code(&own_focus), 0, "{}", err_text(&own_focus));

    let mut hosts = Vec::new();
    let deadline = Instant::now() + Duration::from_secs(5);
    while hosts.len() < 9 && Instant::now() < deadline {
        if let Ok(host) = rx.recv_timeout(Duration::from_millis(100)) {
            hosts.push(host);
        }
    }
    assert_eq!(
        hosts,
        vec![
            "block_text",
            "send_text",
            "block_text",
            "block_text",
            "send_text",
            "block_text",
            "send_text",
            "block_text",
            "focus_block"
        ]
    );
    assert!(rx.recv_timeout(Duration::from_millis(500)).is_err(), "a rejected context sent a request");
    server.stop();
}

#[test]
fn pane_context_is_bound_to_its_server_and_explicit_server_does_not_borrow_it() {
    let root = TempDir::new("context");
    let home1 = Home::new(&root.0, "ctx1");
    let home2 = Home::new(&root.0, "ctx2");
    let server1 = Server::start(home1, &[], false);
    let server2 = Server::start(home2, &[], false);
    let l1 = server1.listeners();
    let l2 = server2.listeners();
    assert_eq!(l1.len(), 1, "{l1:?}");
    assert_eq!(l2.len(), 1, "{l2:?}");
    let b1 = first_block(&server1);
    let b2 = first_block(&server2);
    let gen1 = generation(&server1);
    assert_eq!(b1, b2, "both servers number their first pane alike");

    let send1 = server1.home.rex(&["send", "--submit", "-b", &b1, "echo SERVER1-INITIAL"]);
    assert_eq!(code(&send1), 0, "{}", err_text(&send1));
    let send2 = server2.home.rex(&["send", "--submit", "-b", &b2, "echo SERVER2-INITIAL"]);
    assert_eq!(code(&send2), 0, "{}", err_text(&send2));
    #[cfg(windows)]
    let new2 = server2.home.rex(&["run", "--label", "focus2", "--json", "--", "cmd.exe", "/Q"]);
    #[cfg(not(windows))]
    let new2 = server2.home.rex(&["run", "--label", "focus2", "--json", "--", "/bin/sh"]);
    assert_eq!(code(&new2), 0, "{}", err_text(&new2));
    let bf2 = json_out(&new2)["block_ids"][0].as_str().unwrap().to_owned();
    assert_ne!(bf2, b2);
    let sendf = server2.home.rex(&["send", "--submit", "-b", &bf2, "echo SERVER2-FOCUS"]);
    assert_eq!(code(&sendf), 0, "{}", err_text(&sendf));

    let secret = "session-token-must-not-appear";
    let session = server1.home.rex_with_env(
        &["__internal", "session-start", "--agent", "claude"],
        &[
            ("NEXU", "1"),
            ("REX_SERVER", l1[0].as_str()),
            ("REX_BLOCK", b1.as_str()),
            ("NEXU_REX_INSTANCE", gen1.as_str()),
            ("NEXU_TOKEN", secret),
        ],
    );
    assert_eq!(code(&session), 0, "{}", err_text(&session));
    let session_text = out_text(&session);
    assert!(session_text.contains(&format!("REX_SERVER={}", l1[0])), "{session_text}");
    assert!(session_text.contains(&format!("REX_BLOCK={b1}")), "{session_text}");
    assert!(!session_text.contains(secret) && !session_text.contains("NEXU_TOKEN"), "{session_text}");
    let foreign_session = server1.home.rex_with_env(
        &["__internal", "session-start", "--agent", "claude"],
        &[("NEXU", "1"), ("REX_SERVER", "npipe://foreign-pipe"), ("REX_BLOCK", b1.as_str())],
    );
    assert_eq!(code(&foreign_session), 0, "{}", err_text(&foreign_session));
    assert!(out_text(&foreign_session).is_empty(), "{:?}", out_text(&foreign_session));

    let capture_has = |server: &Server, block: &str, needle: &str| {
        let cap = server.home.rex(&["capture", "-b", block, "--trim"]);
        code(&cap) == 0 && out_text(&cap).contains(needle)
    };
    let deadline = Instant::now() + Duration::from_secs(20);
    loop {
        if capture_has(&server1, &b1, "SERVER1-INITIAL")
            && capture_has(&server2, &b2, "SERVER2-INITIAL")
            && capture_has(&server2, &bf2, "SERVER2-FOCUS")
        {
            break;
        }
        assert!(Instant::now() < deadline, "shells never printed their markers");
        std::thread::sleep(Duration::from_millis(100));
    }

    // A foreign REX_SERVER is ignored, and its REX_BLOCK goes with it.
    let foreign = server1.home.rex_with_env(
        &["whoami", "--json"],
        &[("REX_SERVER", "npipe://foreign-pipe"), ("REX_BLOCK", &b1)],
    );
    assert_eq!(code(&foreign), 0, "{}", err_text(&foreign));
    let foreign = json_out(&foreign);
    assert_eq!(foreign["pid"], server1.pid());
    assert!(foreign.get("block_id").is_none(), "foreign REX_BLOCK was borrowed: {foreign}");

    // This server's own REX_SERVER and REX_BLOCK still name its pane.
    let env = [
        ("REX_SERVER", l1[0].as_str()),
        ("REX_BLOCK", b1.as_str()),
        ("NEXU_REX_INSTANCE", gen1.as_str()),
    ];
    let own = server1.home.rex_with_env(&["whoami", "--json"], &env);
    assert_eq!(code(&own), 0, "{}", err_text(&own));
    let own = json_out(&own);
    assert_eq!(own["pid"], server1.pid());
    assert_eq!(own["block_id"], b1.as_str());

    // Explicitly switching servers does not reuse the same-numbered pane of
    // the other server: whoami has no pane and capture uses the target's focus.
    let switched = server1.home.rex_with_env(&["-S", &l2[0], "whoami", "--json"], &env);
    assert_eq!(code(&switched), 0, "{}", err_text(&switched));
    let switched = json_out(&switched);
    assert_eq!(switched["pid"], server2.pid());
    assert!(switched.get("block_id").is_none(), "REX_BLOCK was borrowed across servers: {switched}");
    let cap = server1.home.rex_with_env(&["-S", &l2[0], "capture", "--trim"], &env);
    assert_eq!(code(&cap), 0, "{}", err_text(&cap));
    let text = out_text(&cap);
    assert!(text.contains("SERVER2-FOCUS"), "target focus was not used: {text:?}");
    assert!(!text.contains("SERVER2-INITIAL"), "the env pane number was used on the other server: {text:?}");
    server1.stop();
    server2.stop();
}

#[test]
fn restarted_server_rejects_stale_pane_context() {
    let probe = TcpListener::bind("127.0.0.1:0").unwrap();
    let custom = format!("127.0.0.1:{}", probe.local_addr().unwrap().port());
    drop(probe);
    let root = TempDir::new("restart");
    let first = Server::start(Home::new(&root.0, "restart"), &[("NEXU_REX_LISTEN", &custom)], false);
    let listeners = first.listeners();
    assert_eq!(listeners, vec![custom.clone()]);
    let old_gen = generation(&first);
    let old_block = first_block(&first);
    first.stop();

    let second = Server::start(Home::new(&root.0, "restart"), &[("NEXU_REX_LISTEN", &custom)], false);
    assert_eq!(second.listeners(), vec![custom.clone()]);
    let new_gen = generation(&second);
    assert_ne!(old_gen, new_gen);
    let same_block = first_block(&second);
    assert_eq!(same_block, old_block, "restart reuses the same block number");

    let send_initial = second.home.rex(&["send", "--submit", "-b", &same_block, "echo NEW-INITIAL"]);
    assert_eq!(code(&send_initial), 0, "{}", err_text(&send_initial));
    #[cfg(windows)]
    let new_focus = second.home.rex(&["run", "--label", "focus", "--json", "--", "cmd.exe", "/Q"]);
    #[cfg(not(windows))]
    let new_focus = second.home.rex(&["run", "--label", "focus", "--json", "--", "/bin/sh"]);
    assert_eq!(code(&new_focus), 0, "{}", err_text(&new_focus));
    let focus_block = json_out(&new_focus)["block_ids"][0].as_str().unwrap().to_owned();
    assert_ne!(focus_block, same_block);
    let send_focus = second.home.rex(&["send", "--submit", "-b", &focus_block, "echo NEW-FOCUS"]);
    assert_eq!(code(&send_focus), 0, "{}", err_text(&send_focus));
    let capture_has = |block: &str, needle: &str| {
        let cap = second.home.rex(&["capture", "-b", block, "--trim"]);
        code(&cap) == 0 && out_text(&cap).contains(needle)
    };
    let deadline = Instant::now() + Duration::from_secs(20);
    loop {
        if capture_has(&same_block, "NEW-INITIAL") && capture_has(&focus_block, "NEW-FOCUS") {
            break;
        }
        assert!(Instant::now() < deadline, "new instance shells never printed markers");
        std::thread::sleep(Duration::from_millis(100));
    }

    let stale = [
        ("REX_SERVER", custom.as_str()),
        ("REX_BLOCK", old_block.as_str()),
        ("NEXU_REX_INSTANCE", old_gen.as_str()),
    ];
    let who = second.home.rex_with_env(&["whoami", "--json"], &stale);
    assert_eq!(code(&who), 0, "{}", err_text(&who));
    let who = json_out(&who);
    assert_eq!(who["pid"], second.pid());
    assert!(who.get("block_id").is_none(), "stale generation claimed a pane: {who}");
    let cap = second.home.rex_with_env(&["capture", "--trim"], &stale);
    assert_eq!(code(&cap), 2, "{}", err_text(&cap));
    assert!(err_text(&cap).contains("another or an earlier"), "{}", err_text(&cap));
    for args in [
        &["capture", ""][..],
        &["capture", "  "],
        &["capture", "--", " "],
        &["capture", "-b", "\t"],
        &["capture", "--session", " "],
        &["capture", "-b"],
        &["wait", "--", " "],
    ] {
        let rejected = second.home.rex_with_env(args, &stale);
        assert_eq!(code(&rejected), 2, "{args:?}: {}", err_text(&rejected));
        assert!(out_text(&rejected).is_empty());
    }
    let sent = second.home.rex_with_env(&["send", "--submit", "echo STALE-WROTE"], &stale);
    assert_eq!(code(&sent), 2, "{}", err_text(&sent));
    assert!(err_text(&sent).contains("another or an earlier"), "{}", err_text(&sent));
    let keyed = second.home.rex_with_env(&["send-key", "enter"], &stale);
    assert_eq!(code(&keyed), 2, "{}", err_text(&keyed));
    for args in [&["run", "--", "whoami"][..], &["run", "--split", "right", "--", "whoami"], &["block", "ls"]] {
        let implicit = second.home.rex_with_env(args, &stale);
        assert_eq!(code(&implicit), 2, "{args:?}: {}", err_text(&implicit));
        assert!(err_text(&implicit).contains("-s"));
    }
    std::thread::sleep(Duration::from_millis(300));
    assert!(!capture_has(&same_block, "STALE-WROTE"), "stale send reached the initial pane");
    assert!(!capture_has(&focus_block, "STALE-WROTE"), "stale send reached the focused pane");

    // Explicit targets and -S keep their normal meaning with a stale env.
    let explicit = second.home.rex_with_env(&["capture", "-b", &same_block, "--trim"], &stale);
    assert_eq!(code(&explicit), 0, "{}", err_text(&explicit));
    assert!(out_text(&explicit).contains("NEW-INITIAL"));
    let explicit_send = second.home.rex_with_env(&["send", "--submit", "-b", &same_block, "echo EXPLICIT-WROTE"], &stale);
    assert_eq!(code(&explicit_send), 0, "{}", err_text(&explicit_send));
    let deadline = Instant::now() + Duration::from_secs(15);
    loop {
        if capture_has(&same_block, "EXPLICIT-WROTE") {
            break;
        }
        assert!(Instant::now() < deadline, "explicit send did not reach the named pane");
        std::thread::sleep(Duration::from_millis(100));
    }
    assert!(!capture_has(&focus_block, "EXPLICIT-WROTE"));
    let switched = second.home.rex_with_env(&["-S", &custom, "capture", "--trim"], &stale);
    assert_eq!(code(&switched), 0, "{}", err_text(&switched));
    let switched_text = out_text(&switched);
    assert!(switched_text.contains("NEW-FOCUS") && !switched_text.contains("NEW-INITIAL"), "{switched_text:?}");
    let sessions = json_out(&second.home.rex(&["ls", "--json"]));
    let session_id = sessions["sessions"][0]["session_id"].as_str().unwrap().to_owned();
    let session_send = second.home.rex_with_env(
        &["send", "--submit", "-s", &session_id, "echo SESSION-WROTE"],
        &stale,
    );
    assert_eq!(code(&session_send), 0, "{}", err_text(&session_send));
    let deadline = Instant::now() + Duration::from_secs(15);
    loop {
        if capture_has(&focus_block, "SESSION-WROTE") {
            break;
        }
        assert!(Instant::now() < deadline, "-s send did not use the session focus");
        std::thread::sleep(Duration::from_millis(100));
    }
    let no_pane = [("REX_SERVER", ""), ("REX_BLOCK", ""), ("NEXU_REX_INSTANCE", "")];
    let plain = second.home.rex_with_env(&["capture", "--trim"], &no_pane);
    assert_eq!(code(&plain), 0, "{}", err_text(&plain));
    assert!(out_text(&plain).contains("NEW-FOCUS"));

    let current = [
        ("REX_SERVER", custom.as_str()),
        ("REX_BLOCK", same_block.as_str()),
        ("NEXU_REX_INSTANCE", new_gen.as_str()),
    ];
    let who = second.home.rex_with_env(&["whoami", "--json"], &current);
    assert_eq!(code(&who), 0, "{}", err_text(&who));
    assert_eq!(json_out(&who)["block_id"], same_block.as_str());
    let stale_session = second.home.rex_with_env(
        &["__internal", "session-start", "--agent", "claude"],
        &[
            ("NEXU", "1"),
            ("REX_SERVER", custom.as_str()),
            ("REX_BLOCK", old_block.as_str()),
            ("NEXU_REX_INSTANCE", old_gen.as_str()),
        ],
    );
    assert_eq!(code(&stale_session), 0, "{}", err_text(&stale_session));
    assert!(out_text(&stale_session).is_empty(), "{:?}", out_text(&stale_session));
    let current_session = second.home.rex_with_env(
        &["__internal", "session-start", "--agent", "claude"],
        &[
            ("NEXU", "1"),
            ("REX_SERVER", custom.as_str()),
            ("REX_BLOCK", same_block.as_str()),
            ("NEXU_REX_INSTANCE", new_gen.as_str()),
        ],
    );
    assert_eq!(code(&current_session), 0, "{}", err_text(&current_session));
    assert!(out_text(&current_session).contains(&format!("REX_BLOCK={same_block}")));
    second.stop();
}

#[cfg(windows)]
#[test]
fn windows_rex_cmd_agent_commands_and_exit_codes() {
    let root = TempDir::new("windows");
    let home1 = Home::new(&root.0, "one");
    let home2 = Home::new(&root.0, "two");
    let server1 = Server::start(home1, &[], false);
    let server2 = Server::start(home2, &[], false);
    let l1 = server1.listeners();
    let l2 = server2.listeners();
    assert_eq!(l1.len(), 1, "{l1:?}");
    assert_eq!(l2.len(), 1, "{l2:?}");
    assert!(l1[0].starts_with("npipe://nexu-rex-"), "{l1:?}");
    assert!(l2[0].starts_with("npipe://nexu-rex-"), "{l2:?}");
    assert_ne!(l1[0], l2[0], "each instance gets its own named pipe");

    let who1 = server1.home.rex(&["whoami", "--json"]);
    assert_eq!(code(&who1), 0, "{}", err_text(&who1));
    let who1 = json_out(&who1);
    assert_eq!(who1["version"], format!("nexu {}", nex_core::server::VERSION));
    assert_eq!(who1["pid"], server1.pid());
    let who2 = server2.home.rex(&["whoami", "--json"]);
    assert_eq!(code(&who2), 0, "{}", err_text(&who2));
    assert_eq!(json_out(&who2)["pid"], server2.pid());

    let first = first_block(&server1);
    let foreign = server1.home.rex_with_env(
        &["whoami", "--json"],
        &[("REX_SERVER", "npipe://foreign-pipe"), ("REX_BLOCK", &first)],
    );
    assert_eq!(code(&foreign), 0, "{}", err_text(&foreign));
    let foreign = json_out(&foreign);
    assert_eq!(foreign["pid"], server1.pid());
    assert!(foreign.get("block_id").is_none(), "foreign REX_BLOCK was borrowed: {foreign}");

    // The real first pane has Nexu's own rex.cmd first on PATH and resolves
    // whoami to this server and this pane, without any test-preloaded copy.
    std::thread::sleep(Duration::from_millis(500));
    let where_out = root.0.join("first-pane-where.txt");
    let who_out = root.0.join("first-pane-who.txt");
    let done_out = root.0.join("first-pane-done.txt");
    let first_cmd = format!(
        "where rex > \"{0}\" 2>&1 & rex whoami --json > \"{1}\" 2>&1 & echo DONE>\"{2}\"",
        where_out.display(),
        who_out.display(),
        done_out.display()
    );
    let first_sent = server1.home.rex(&["send", "--submit", "-b", &first, &first_cmd]);
    assert_eq!(code(&first_sent), 0, "{}", err_text(&first_sent));
    let deadline = Instant::now() + Duration::from_secs(20);
    loop {
        if std::fs::read_to_string(&done_out).is_ok_and(|t| t.contains("DONE")) {
            break;
        }
        assert!(Instant::now() < deadline, "first pane did not run where rex and rex whoami");
        std::thread::sleep(Duration::from_millis(100));
    }
    let where_text = std::fs::read_to_string(&where_out).unwrap_or_default().replace('\r', "");
    let where_first = where_text.lines().find(|l| !l.trim().is_empty()).unwrap_or("").trim();
    let expected_rex = server1.home.home.join("bin").join("rex.cmd");
    let where_resolved = Path::new(where_first)
        .canonicalize()
        .unwrap_or_else(|e| panic!("where rex path {where_first:?} could not be resolved: {e}"));
    let expected_resolved = expected_rex
        .canonicalize()
        .unwrap_or_else(|e| panic!("expected rex path {:?} could not be resolved: {e}", expected_rex));
    let same_rex = where_resolved == expected_resolved
        || where_resolved.to_string_lossy().eq_ignore_ascii_case(&expected_resolved.to_string_lossy());
    assert!(same_rex, "where rex put {where_first:?} first, expected {:?}", expected_rex);
    let who_text = std::fs::read_to_string(&who_out).unwrap_or_default().replace('\r', "");
    let who_text = who_text.trim();
    let first_who: serde_json::Value =
        serde_json::from_str(who_text).unwrap_or_else(|e| panic!("first pane whoami not JSON ({e}): {who_text:?}"));
    assert_eq!(first_who["pid"], server1.pid());
    assert_eq!(first_who["endpoint"], l1[0].as_str());
    assert_eq!(first_who["block_id"], first.as_str());

    // First pane attribution: own private pipe and context, no inherited ones.
    let out_file = root.0.join("pane-env.txt");
    let env_script = root.0.join("envcheck.cmd");
    std::fs::write(
        &env_script,
        format!(
            "@echo off\r\n>\"{}\" echo REX_SERVER=%REX_SERVER%\r\n>>\"{}\" echo NEXU=%NEXU%\r\n>>\"{}\" echo NEXU_PANE_ID=%NEXU_PANE_ID%\r\n>>\"{}\" echo REX_BLOCK=%REX_BLOCK%\r\n>>\"{}\" echo NEXU_REX_INSTANCE=%NEXU_REX_INSTANCE%\r\nif defined NEX_BLOCK exit /b 11\r\nif defined NEX_SESSION exit /b 12\r\nif defined REX_SESSION exit /b 13\r\nif defined REX_WINDOW exit /b 14\r\nif not \"%NEXU_TEST_ENV%\"==\"blue\" exit /b 9\r\nexit /b 0\r\n",
            out_file.display(),
            out_file.display(),
            out_file.display(),
            out_file.display(),
            out_file.display()
        ),
    )
    .unwrap();
    let run_env = server1
        .home
        .rex(&["run", "--wait", "--env", "NEXU_TEST_ENV=blue", "--", "cmd.exe", "/D", "/C", env_script.to_str().unwrap()]);
    assert_eq!(code(&run_env), 0, "{}", err_text(&run_env));
    let pane = std::fs::read_to_string(&out_file).unwrap().replace('\r', "");
    let value = |key: &str| pane.lines().find_map(|l| l.strip_prefix(&format!("{key}="))).map(str::to_owned);
    assert_eq!(value("REX_SERVER").as_deref(), Some(l1[0].as_str()));
    assert_eq!(value("NEXU").as_deref(), Some("1"));
    assert!(value("REX_BLOCK").is_some());
    assert_eq!(value("NEXU_PANE_ID"), value("REX_BLOCK"));
    assert_eq!(value("NEXU_REX_INSTANCE"), Some(generation(&server1)));

    let exit7 = root.0.join("exit7.cmd");
    std::fs::write(&exit7, "@exit /b 7\r\n").unwrap();
    let wait7 = server1
        .home
        .rex(&["run", "--wait", "--", "cmd.exe", "/D", "/C", exit7.to_str().unwrap()]);
    assert_eq!(code(&wait7), 7, "{}", err_text(&wait7));

    let calc = server1.home.rex(&["run", "--split", "right", "--focus=false", "--label", "calc", "--keep-open", "--", "cmd.exe", "/Q"]);
    assert_eq!(code(&calc), 0, "{}", err_text(&calc));
    std::thread::sleep(Duration::from_millis(500));
    let sent = server1.home.rex(&["send", "--submit", "-b", "calc", "set /a 6*7"]);
    assert_eq!(code(&sent), 0, "{}", err_text(&sent));
    let deadline = Instant::now() + Duration::from_secs(20);
    loop {
        let cap = server1.home.rex(&["capture", "-b", "calc", "--trim"]);
        if out_text(&cap).lines().any(|l| l.trim() == "42") {
            break;
        }
        assert!(Instant::now() < deadline, "capture never showed 42: {:?}", out_text(&cap));
        std::thread::sleep(Duration::from_millis(150));
    }

    let keep = root.0.join("keep.cmd");
    std::fs::write(&keep, "@echo bye\r\n@exit /b 4\r\n").unwrap();
    let kept = server1.home.rex(&[
        "run",
        "--split",
        "right",
        "--focus=false",
        "--label",
        "kept",
        "--keep-open",
        "--",
        "cmd.exe",
        "/D",
        "/S",
        "/C",
        keep.to_str().unwrap(),
    ]);
    assert_eq!(code(&kept), 0, "{}", err_text(&kept));
    let wait4 = server1.home.rex(&["wait", "kept"]);
    assert_eq!(code(&wait4), 4, "{}", err_text(&wait4));
    let cap = server1.home.rex(&["capture", "-b", "kept", "--trim"]);
    assert!(out_text(&cap).contains("bye"), "{:?}", out_text(&cap));

    // Stopping a server with a kept-open exited pane must not kill a reused PID.
    server1.stop();
    let still2 = server2.home.rex(&["whoami", "--json"]);
    assert_eq!(code(&still2), 0, "{}", err_text(&still2));
    assert_eq!(json_out(&still2)["pid"], server2.pid());
    server2.stop();
}

#[cfg(unix)]
#[path = "agent/rex_ownership.rs"]
mod rex_ownership;
