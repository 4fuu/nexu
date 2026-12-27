//! The server outlives the window that started it, so it must not keep the
//! folder it was started in: Windows would refuse to delete it.

use nex_core::client::{ClientEvent, Connection};
use nex_core::proto::ServerMsg;
use std::path::Path;
use std::process::{Command, Stdio};
use std::sync::mpsc;
use std::time::{Duration, Instant};

fn nexud(cwd: &Path, home: &Path) -> Command {
    let mut cmd = Command::new(env!("CARGO_BIN_EXE_nexud"));
    cmd.current_dir(cwd)
        .env("NEXU_HOME", home)
        .env("NEXU_REX_LISTEN", "none")
        .env_remove("NEXU_SHELL")
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    cmd
}

fn wait_for_pane(endpoint_file: &Path) -> bool {
    let deadline = Instant::now() + Duration::from_secs(20);
    while Instant::now() < deadline {
        let Ok(text) = std::fs::read_to_string(endpoint_file) else {
            std::thread::sleep(Duration::from_millis(50));
            continue;
        };
        let Ok(ep) = serde_json::from_str::<nex_core::paths::Endpoint>(&text) else {
            std::thread::sleep(Duration::from_millis(50));
            continue;
        };
        let (tx, rx) = mpsc::channel();
        let Ok(_conn) = Connection::connect(&ep.address, &ep.token, "start-folder-test", move |ev| {
            if let ClientEvent::Message(msg) = ev {
                let _ = tx.send(msg);
            }
        }) else {
            std::thread::sleep(Duration::from_millis(50));
            continue;
        };
        while Instant::now() < deadline {
            if let Ok(ServerMsg::Model(model)) = rx.recv_timeout(Duration::from_millis(100))
                && !model.panes.is_empty()
            {
                return true;
            }
        }
    }
    false
}

#[test]
fn the_folder_it_was_started_in_can_be_deleted() {
    let root = std::env::temp_dir().join(format!("nexu-nexd-start-folder-{}", std::process::id()));
    let start = root.join("project");
    std::fs::create_dir_all(&start).unwrap();

    // With a session, so its first pane's shell and console run too. Wait for
    // the pane: server.json is published before it starts. The relative
    // `NEXU_HOME` is still the one beside the folder it left.
    let mut server = nexud(&start, Path::new("../home")).spawn().unwrap();
    let endpoint = root.join("home").join("server.json");
    let deadline = Instant::now() + Duration::from_secs(20);
    while !endpoint.is_file() && Instant::now() < deadline {
        std::thread::sleep(Duration::from_millis(50));
    }
    let started = endpoint.is_file();
    let pane_started = started && wait_for_pane(&endpoint);
    let rex_command = root.join("home").join("bin").join(if cfg!(windows) { "rex.cmd" } else { "rex" });
    let rex_installed = rex_command.is_file();
    #[cfg(target_os = "linux")]
    let working_folder = std::fs::read_link(format!("/proc/{}/cwd", server.id()));
    let deleted = std::fs::remove_dir(&start);

    let stopped = nexud(&root, Path::new("home")).arg("--stop").status();
    // The server's own `NEXU_HOME` was `../home`; after `project` is gone,
    // its resolved path must still remove the endpoint.
    let deadline = Instant::now() + Duration::from_secs(5);
    while endpoint.exists() && Instant::now() < deadline {
        std::thread::sleep(Duration::from_millis(50));
    }
    let endpoint_removed = !endpoint.exists();
    let _ = server.kill();
    let _ = server.wait();
    let _ = std::fs::remove_dir_all(&root);

    assert!(started, "the server did not start");
    assert!(pane_started, "the server did not create its first pane");
    assert!(rex_installed, "the rex command was not installed in the resolved home");
    assert!(stopped.is_ok_and(|s| s.success()), "nexud --stop failed");
    assert!(endpoint_removed, "the endpoint stayed after the start folder was deleted");
    #[cfg(target_os = "linux")]
    assert_ne!(working_folder.unwrap(), start);
    deleted.unwrap();
}

#[cfg(unix)]
#[test]
fn a_relative_unix_rex_endpoint_is_in_the_folder_it_was_started_in() {
    let base = std::path::PathBuf::from("/tmp");
    let base = if base.is_dir() { base } else { std::env::temp_dir() };
    let root = base.join(format!("nexu-rex-{}", std::process::id()));
    let start = root.join("project");
    std::fs::create_dir_all(&start).unwrap();

    let mut server = nexud(&start, Path::new("../home"))
        .args(["--listen", "127.0.0.1:0", "--no-session", "--rex-listen", "unix://rex.sock"])
        .spawn()
        .unwrap();
    let endpoint = root.join("home").join("server.json");
    let deadline = Instant::now() + Duration::from_secs(20);
    while !endpoint.is_file() && Instant::now() < deadline {
        std::thread::sleep(Duration::from_millis(50));
    }
    let started = endpoint.is_file();
    let socket_at_start = start.join("rex.sock").exists();
    let socket_at_home = root.join("home").join("rex.sock").exists();

    let _ = nexud(&root, Path::new("home")).arg("--stop").status();
    let _ = server.kill();
    let _ = server.wait();
    let _ = std::fs::remove_dir_all(&root);

    assert!(started, "the server did not start");
    assert!(socket_at_start, "the relative unix endpoint was not bound in the start folder");
    assert!(!socket_at_home, "the relative unix endpoint was resolved in the home folder");
}
