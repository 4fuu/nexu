//! Teaching coding agents to use Nexu's `rex` command: a skill and a session
//! hook for each agent, in the same shape Rex installs them.
//!
//! Both are stubs that run `rex __internal …`, so the content comes from
//! whichever `rex` the agent's terminal has: Nexu's in a Nexu pane (first on
//! its PATH), Rex's in a Rex pane. An install Rex made already serves Nexu,
//! and Nexu leaves it alone. Nexu records its own installs with a marker and
//! only removes those it wrote and nobody edited.
//!
//! - Claude Code: `~/.claude/skills/rex/SKILL.md`, and a `SessionStart`
//!   hook in `~/.claude/settings.json`.
//! - Codex, OpenCode and Pi: `~/.agents/skills/rex/SKILL.md`; Codex also
//!   gets a `SessionStart` hook in `~/.codex/hooks.json`.

use serde_json::{Map, Value as Json, json};
use std::path::{Path, PathBuf};

/// The user's home folder, where agents keep their configuration.
/// `NEXU_AGENT_HOME` isolates tests from the machine's real agent settings.
pub fn user_home() -> Option<PathBuf> {
    if let Some(dir) = std::env::var_os("NEXU_AGENT_HOME").filter(|v| !v.is_empty()) {
        return Some(PathBuf::from(dir));
    }
    dirs::home_dir()
}

/// The skill: what agents read to learn when to use `rex`.
pub const SKILL: &str = r#"---
name: rex
description: Use the rex CLI to manage terminal sessions, open tabs, arrange panes, run commands, read terminal output, and talk to agents in other panes.
metadata:
  rex-stub: "2"
---
<!-- Installed by Nexu ("rex skill setup"). Remove it with "rex skill remove". -->
<!-- owned-by: nexu -->

Run `rex __internal skill` and follow the guide it prints. The guide comes from
the `rex` command of the terminal you run in, so it describes the commands that
terminal supports.

If the command fails, start with `rex whoami --json`, then use `rex --help`.
"#;

/// What marks a hook as this integration's (Rex's included).
const HOOK_MARK: &str = "rex __internal session-start";
/// Marks a hook Nexu wrote, outside the `rex` arguments so Rex still parses
/// its own hook when it sees this install.
const NEXU_HOOK_MARK: &str = "nexu-installed";

fn hook_command_for(agent: &str, windows: bool) -> String {
    if windows {
        format!("cmd.exe /c \"rex __internal session-start --agent {agent} 2>nul & rem {NEXU_HOOK_MARK}\"")
    } else {
        format!("/bin/sh -c 'rex __internal session-start --agent {agent} 2>/dev/null; : {NEXU_HOOK_MARK}'")
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Agent {
    Claude,
    Agents,
}

struct Place {
    agent: Agent,
    name: &'static str,
    skill: PathBuf,
    hook: Option<(PathBuf, &'static str)>,
}

fn places(home: &Path) -> Vec<Place> {
    vec![
        Place {
            agent: Agent::Claude,
            name: "Claude Code",
            skill: home.join(".claude/skills/rex/SKILL.md"),
            hook: Some((home.join(".claude/settings.json"), "claude")),
        },
        Place {
            agent: Agent::Agents,
            name: "Codex, OpenCode and Pi",
            skill: home.join(".agents/skills/rex/SKILL.md"),
            hook: Some((home.join(".codex/hooks.json"), "codex")),
        },
    ]
}

/// Whether each agent has the skill and hook.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Status {
    pub agent: Agent,
    pub name: &'static str,
    pub skill: bool,
    /// `None`: the agent has no hooks file to add one to.
    pub hook: Option<bool>,
    /// A Nexu hook written for another operating system is present and no
    /// hook that runs here is. It is left in place and reported, not removed.
    pub incompatible: bool,
}

impl Status {
    pub fn installed(&self) -> bool {
        self.skill && self.hook != Some(false)
    }
}

fn read_json(path: &Path) -> Result<Option<Json>, String> {
    match std::fs::read_to_string(path) {
        Ok(text) if text.trim().is_empty() => Ok(Some(json!({}))),
        Ok(text) => serde_json::from_str(&text)
            .map(Some)
            .map_err(|e| format!("{} is not valid JSON ({e}); left it alone", path.display())),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(format!("could not read {}: {e}", path.display())),
    }
}

/// Writes an agent's configuration file in place of the old one at once.
/// A link (settings kept in a dotfiles repository) is followed, so the file
/// it names changes and the link stays; a link to nothing is left alone. The
/// file keeps its permissions (a settings file with keys in it may be the
/// user's alone), and the text is never readable by others on its way.
fn write_json(path: &Path, value: &Json) -> Result<(), String> {
    let text = serde_json::to_string_pretty(value).map_err(|e| e.to_string())? + "\n";
    let target = match std::fs::canonicalize(path) {
        Ok(real) => real,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
            if std::fs::symlink_metadata(path).is_ok_and(|m| m.file_type().is_symlink()) {
                let to = std::fs::read_link(path).map(|t| t.display().to_string()).unwrap_or_default();
                return Err(format!(
                    "{} links to {to}, which isn't there; left it alone",
                    path.display()
                ));
            }
            path.to_path_buf()
        }
        Err(e) => return Err(format!("could not read {}: {e}", path.display())),
    };
    let dir = target.parent().unwrap_or(Path::new("."));
    std::fs::create_dir_all(dir).map_err(|e| format!("could not create {}: {e}", dir.display()))?;
    let old = match std::fs::metadata(&target) {
        Ok(m) => Some(m.permissions()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => None,
        Err(e) => return Err(format!("could not read {}: {e}", path.display())),
    };
    let name = target.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    let tmp = dir.join(format!(".{name}.nexu-{}-{}", std::process::id(), crate::server::random_token()));
    #[cfg(windows)]
    let existed = old.is_some();
    let written = (|| {
        use std::io::Write;
        #[cfg(unix)]
        let mut file = {
            let mut options = std::fs::OpenOptions::new();
            options.write(true).create_new(true);
            std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
            options.open(&tmp)?
        };
        #[cfg(windows)]
        let mut file = create_temp_private(&tmp, existed.then_some(target.as_path()))?;
        file.write_all(text.as_bytes())?;
        file.sync_all()?;
        drop(file);
        std::fs::rename(&tmp, &target)?;
        if let Some(p) = old {
            std::fs::set_permissions(&target, p)?;
        }
        Ok::<(), std::io::Error>(())
    })();
    if let Err(e) = written {
        let _ = std::fs::remove_file(&tmp);
        return Err(format!("could not write {}: {e}", path.display()));
    }
    Ok(())
}

fn is_any_rex_hook(hook: &Json) -> bool {
    hook["command"].as_str().is_some_and(|c| c.contains(HOOK_MARK))
}

fn hook_json(agent: &str, windows: bool) -> Json {
    let mut hook = json!({ "type": "command", "command": hook_command_for(agent, windows), "timeout": 5 });
    if agent == "codex" {
        hook["statusMessage"] = json!("Loading terminal context");
    }
    hook
}

/// An exact hook Nexu writes on `windows`  Any edit by the user makes it
/// theirs, and removal leaves it alone.
fn is_nexu_hook_for(hook: &Json, agent: &str, windows: bool) -> bool {
    *hook == hook_json(agent, windows)
}

/// Only the hook Nexu wrote for this system can be removed here. A hook for
/// another system (settings may live in a dotfiles repository shared between
/// systems) is kept and reported as incompatible.
fn is_nexu_hook_here(hook: &Json, agent: &str) -> bool {
    is_nexu_hook_for(hook, agent, cfg!(windows))
}

fn is_nexu_hook_other(hook: &Json, agent: &str) -> bool {
    is_nexu_hook_for(hook, agent, !cfg!(windows))
}

fn has_any_hook_entry(entry: &Json) -> bool {
    entry["hooks"].as_array().is_some_and(|hooks| hooks.iter().any(is_any_rex_hook))
}

fn has_hook(settings: &Json) -> bool {
    settings["hooks"]["SessionStart"]
        .as_array()
        .is_some_and(|entries| entries.iter().any(has_any_hook_entry))
}

/// `(any rex hook present, only another system's Nexu hook present)`.
fn hook_compatibility(settings: &Json, agent: &str) -> (bool, bool) {
    let mut any = false;
    let mut other = false;
    let mut runs_here = false;
    if let Some(entries) = settings["hooks"]["SessionStart"].as_array() {
        for entry in entries {
            if let Some(hooks) = entry["hooks"].as_array() {
                for hook in hooks {
                    if !is_any_rex_hook(hook) {
                        continue;
                    }
                    any = true;
                    if is_nexu_hook_other(hook, agent) {
                        other = true;
                    } else {
                        runs_here = true;
                    }
                }
            }
        }
    }
    (any, other && !runs_here)
}

fn has_skill(path: &Path) -> bool {
    std::fs::read_to_string(path).is_ok_and(|t| t.contains("rex __internal skill"))
}

pub fn status(home: &Path) -> Vec<Status> {
    places(home)
        .into_iter()
        .map(|p| {
            let (hook, incompatible) = match &p.hook {
                Some((file, agent)) if file.parent().is_some_and(Path::is_dir) => match read_json(file) {
                    Ok(Some(settings)) => {
                        let (any, incompatible) = hook_compatibility(&settings, agent);
                        (Some(any), incompatible)
                    }
                    Ok(None) => (Some(false), false),
                    Err(_) => (Some(false), false),
                },
                Some(_) => (None, false),
                None => (None, false),
            };
            Status {
                agent: p.agent,
                name: p.name,
                skill: has_skill(&p.skill),
                hook,
                incompatible,
            }
        })
        .collect()
}

/// Installs what is missing; says what it changed. Agents that aren't
/// installed (no `~/.claude`, no `~/.codex`, …) still get the skill, so they
/// find it once they are. An existing Rex or user install is left as it is.
pub fn setup(home: &Path) -> Result<Vec<String>, String> {
    let mut changed = Vec::new();
    let mut errors = Vec::new();
    for p in places(home) {
        if !has_skill(&p.skill) {
            // `exists` is false for a link to nothing: left alone, as the
            // settings files are.
            if p.skill.exists() || std::fs::symlink_metadata(&p.skill).is_ok() {
                errors.push(format!("{} exists and isn't this skill; left it alone", p.skill.display()));
            } else {
                let dir = p.skill.parent().unwrap_or(home);
                match std::fs::create_dir_all(dir).and_then(|_| std::fs::write(&p.skill, SKILL)) {
                    Ok(()) => changed.push(format!("installed the skill at {}", p.skill.display())),
                    Err(e) => errors.push(format!("could not write {}: {e}", p.skill.display())),
                }
            }
        }
        if let Some((file, agent)) = &p.hook {
            // Only into an agent that is there: a hooks file is the agent's
            // own configuration.
            if !file.parent().is_some_and(Path::is_dir) {
                continue;
            }
            match read_json(file) {
                Ok(settings) => {
                    let mut settings = settings.unwrap_or_else(|| json!({}));
                    if has_hook(&settings) {
                        continue;
                    }
                    if let Err(e) = add_hook(&mut settings, agent) {
                        errors.push(format!("{}: {e}", file.display()));
                        continue;
                    }
                    match write_json(file, &settings) {
                        Ok(()) => changed.push(format!("added the session hook to {}", file.display())),
                        Err(e) => errors.push(e),
                    }
                }
                Err(e) => errors.push(e),
            }
        }
    }
    if errors.is_empty() { Ok(changed) } else { Err(errors.join("\n")) }
}

/// Creates the replacement file with the original file's DACL and protected
/// inheritance state applied at creation, and with no sharing while it is
/// being written. A later ACL copy would leave a window where the directory's
/// wider permissions apply, and a handle opened then would keep its access.
#[cfg(windows)]
fn create_temp_private(tmp: &Path, original: Option<&Path>) -> std::io::Result<std::fs::File> {
    use std::os::windows::ffi::OsStrExt;
    use std::os::windows::io::{FromRawHandle, RawHandle};
    use windows_sys::Win32::Foundation::{GENERIC_WRITE, LocalFree, INVALID_HANDLE_VALUE};
    use windows_sys::Win32::Security::Authorization::{GetNamedSecurityInfoW, SE_FILE_OBJECT};
    use windows_sys::Win32::Security::{
        DACL_SECURITY_INFORMATION, GetSecurityDescriptorControl, PSECURITY_DESCRIPTOR, SECURITY_ATTRIBUTES,
        SE_DACL_PROTECTED, SetSecurityDescriptorControl,
    };
    use windows_sys::Win32::Storage::FileSystem::{CREATE_NEW, CreateFileW, FILE_ATTRIBUTE_NORMAL};
    fn wide(path: &Path) -> Vec<u16> {
        path.as_os_str().encode_wide().chain(std::iter::once(0)).collect()
    }
    let mut sa = SECURITY_ATTRIBUTES {
        nLength: std::mem::size_of::<SECURITY_ATTRIBUTES>() as u32,
        lpSecurityDescriptor: std::ptr::null_mut(),
        bInheritHandle: 0,
    };
    let mut descriptor: PSECURITY_DESCRIPTOR = std::ptr::null_mut();
    if let Some(original) = original {
        let from = wide(original);
        // SAFETY: all out pointers are valid; `descriptor` is freed below.
        let status = unsafe {
            GetNamedSecurityInfoW(
                from.as_ptr(),
                SE_FILE_OBJECT,
                DACL_SECURITY_INFORMATION,
                std::ptr::null_mut(),
                std::ptr::null_mut(),
                std::ptr::null_mut(),
                std::ptr::null_mut(),
                &mut descriptor,
            )
        };
        if status != 0 {
            return Err(std::io::Error::from_raw_os_error(status as i32));
        }
        let mut control = 0u16;
        let mut revision = 0u32;
        // SAFETY: `descriptor` was returned by GetNamedSecurityInfoW.
        if unsafe { GetSecurityDescriptorControl(descriptor, &mut control, &mut revision) } == 0 {
            // SAFETY: `descriptor` is ours from GetNamedSecurityInfoW.
            unsafe { LocalFree(descriptor) };
            return Err(std::io::Error::last_os_error());
        }
        let protected = if control & SE_DACL_PROTECTED != 0 { SE_DACL_PROTECTED } else { 0 };
        // SAFETY: `descriptor` is a valid writable security descriptor.
        if unsafe { SetSecurityDescriptorControl(descriptor, SE_DACL_PROTECTED, protected) } == 0 {
            // SAFETY: `descriptor` is ours from GetNamedSecurityInfoW.
            unsafe { LocalFree(descriptor) };
            return Err(std::io::Error::last_os_error());
        }
        sa.lpSecurityDescriptor = descriptor;
    }
    let path = wide(tmp);
    let sa_ptr = if descriptor.is_null() { std::ptr::null() } else { &sa };
    // SAFETY: `path` is NUL-terminated, `sa_ptr` is null or points to our
    // live security descriptor, and share mode 0 excludes readers until done.
    let handle = unsafe {
        CreateFileW(
            path.as_ptr(),
            GENERIC_WRITE,
            0,
            sa_ptr,
            CREATE_NEW,
            FILE_ATTRIBUTE_NORMAL,
            std::ptr::null_mut(),
        )
    };
    let error = if handle == INVALID_HANDLE_VALUE {
        Some(std::io::Error::last_os_error())
    } else {
        None
    };
    if !descriptor.is_null() {
        // SAFETY: `descriptor` is ours from GetNamedSecurityInfoW.
        unsafe { LocalFree(descriptor) };
    }
    if let Some(e) = error {
        return Err(e);
    }
    // SAFETY: the handle was just returned by CreateFileW and its ownership
    // transfers to the File.
    Ok(unsafe { std::fs::File::from_raw_handle(handle as RawHandle) })
}

fn add_hook(settings: &mut Json, agent: &str) -> Result<(), String> {
    let root = settings.as_object_mut().ok_or("its top level isn't an object")?;
    let hooks = root.entry("hooks").or_insert_with(|| Json::Object(Map::new()));
    let hooks = hooks.as_object_mut().ok_or("its \"hooks\" isn't an object")?;
    let start = hooks.entry("SessionStart").or_insert_with(|| json!([]));
    let start = start.as_array_mut().ok_or("its \"hooks.SessionStart\" isn't a list")?;
    start.push(json!({ "hooks": [hook_json(agent, cfg!(windows))] }));
    Ok(())
}

/// Takes out the skills and hooks Nexu wrote and nobody edited. Rex's
/// installs, the user's own hooks and modified entries stay.
pub fn remove(home: &Path) -> Result<Vec<String>, String> {
    let mut changed = Vec::new();
    let mut errors = Vec::new();
    for p in places(home) {
        let regular = std::fs::symlink_metadata(&p.skill).is_ok_and(|m| m.file_type().is_file());
        if regular && std::fs::read_to_string(&p.skill).is_ok_and(|t| t == SKILL) {
            match std::fs::remove_file(&p.skill) {
                Ok(()) => {
                    if let Some(dir) = p.skill.parent() {
                        let _ = std::fs::remove_dir(dir);
                    }
                    changed.push(format!("removed {}", p.skill.display()));
                }
                Err(e) => errors.push(format!("could not remove {}: {e}", p.skill.display())),
            }
        }
        if let Some((file, agent)) = &p.hook {
            match read_json(file) {
                Ok(Some(mut settings)) => {
                    let mut removed_any = false;
                    if let Some(start) = settings
                        .get_mut("hooks")
                        .and_then(|h| h.get_mut("SessionStart"))
                        .and_then(Json::as_array_mut)
                    {
                        let entries = std::mem::take(start);
                        let mut kept = Vec::with_capacity(entries.len());
                        let mut removed = false;
                        for mut entry in entries {
                            let mut drop_entry = false;
                            if let Some(obj) = entry.as_object_mut()
                                && let Some(hooks) = obj.get_mut("hooks").and_then(Json::as_array_mut)
                            {
                                let before = hooks.len();
                                hooks.retain(|h| !is_nexu_hook_here(h, agent));
                                if hooks.len() != before {
                                    removed = true;
                                    // Remove a group only if it was ours alone:
                                    // matcher and unknown fields are kept.
                                    drop_entry = hooks.is_empty() && obj.len() == 1;
                                }
                            }
                            if !drop_entry {
                                kept.push(entry);
                            }
                        }
                        if removed {
                            *start = kept;
                            removed_any = true;
                        }
                    }
                    if removed_any {
                        match write_json(file, &settings) {
                            Ok(()) => changed.push(format!("removed the session hook from {}", file.display())),
                            Err(e) => errors.push(e),
                        }
                    }
                }
                Ok(None) => {}
                Err(e) => errors.push(e),
            }
        }
    }
    if errors.is_empty() { Ok(changed) } else { Err(errors.join("\n")) }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicU64, Ordering};

    static NEXT_HOME: AtomicU64 = AtomicU64::new(1);

    struct TempHome(PathBuf);

    impl TempHome {
        fn new(name: &str) -> Self {
            let dir = std::env::temp_dir().join(format!(
                "nexu-agents-{name}-{}-{}",
                std::process::id(),
                NEXT_HOME.fetch_add(1, Ordering::Relaxed)
            ));
            let _ = std::fs::remove_dir_all(&dir);
            std::fs::create_dir_all(&dir).unwrap();
            TempHome(dir)
        }
    }

    impl Drop for TempHome {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn setup_is_idempotent_and_keeps_other_settings() {
        let home = TempHome::new("setup");
        std::fs::create_dir_all(home.0.join(".claude")).unwrap();
        std::fs::write(
            home.0.join(".claude/settings.json"),
            r#"{"model":"opus","hooks":{"Stop":[{"hooks":[{"type":"command","command":"x"}]}]},"alpha":1}"#,
        )
        .unwrap();
        let first = setup(&home.0).unwrap();
        assert_eq!(first.len(), 3, "{first:?}"); // two skills, Claude's hook; no ~/.codex
        assert!(setup(&home.0).unwrap().is_empty());
        let text = std::fs::read_to_string(home.0.join(".claude/settings.json")).unwrap();
        let settings: Json = serde_json::from_str(&text).unwrap();
        assert_eq!(settings["model"], "opus");
        assert_eq!(settings["hooks"]["Stop"][0]["hooks"][0]["command"], "x");
        assert!(has_hook(&settings));
        // Key order is kept.
        assert!(text.find("\"model\"").unwrap() < text.find("\"alpha\"").unwrap());
        assert!(!home.0.join(".codex/hooks.json").exists());
        let st = status(&home.0);
        assert!(st.iter().all(|s| s.skill));
        assert_eq!(st[0].hook, Some(true));

        let removed = remove(&home.0).unwrap();
        assert_eq!(removed.len(), 3, "{removed:?}");
        let settings: Json =
            serde_json::from_str(&std::fs::read_to_string(home.0.join(".claude/settings.json")).unwrap()).unwrap();
        assert!(!has_hook(&settings));
        assert_eq!(settings["hooks"]["Stop"][0]["hooks"][0]["command"], "x");
        assert!(!home.0.join(".claude/skills/rex").exists());
    }

    #[test]
    fn remove_keeps_the_users_hooks_beside_ours() {
        let home = TempHome::new("mixed");
        std::fs::create_dir_all(home.0.join(".claude")).unwrap();
        let ours = hook_json("claude", cfg!(windows));
        let mut both = ours.clone();
        both["description"] = json!("user edited this one");
        settings_with(&home.0, &[json!({ "hooks": [json!({ "type": "command", "command": "mine.sh" }), ours] }), json!({ "hooks": [both] })]);
        remove(&home.0).unwrap();
        let settings: Json =
            serde_json::from_str(&std::fs::read_to_string(home.0.join(".claude/settings.json")).unwrap()).unwrap();
        let start = settings["hooks"]["SessionStart"].as_array().unwrap();
        assert_eq!(start.len(), 2);
        assert_eq!(start[0]["hooks"].as_array().unwrap().len(), 1);
        assert_eq!(start[0]["hooks"][0]["command"], "mine.sh");
        assert_eq!(start[1]["hooks"][0]["description"], "user edited this one");
    }

    #[test]
    fn status_never_writes_to_the_home() {
        let home = TempHome::new("readonly");
        let st = status(&home.0);
        assert!(st.iter().all(|s| !s.skill && s.hook != Some(true)));
        assert_eq!(std::fs::read_dir(&home.0).unwrap().count(), 0);
    }

    #[test]
    fn remove_keeps_a_rex_hook_installed_beside_ours() {
        let home = TempHome::new("rexbeside");
        std::fs::create_dir_all(home.0.join(".claude")).unwrap();
        let rex = json!({ "type": "command", "command": "/bin/sh -c 'rex __internal session-start --agent claude 2>/dev/null || true'", "timeout": 5 });
        let ours = hook_json("claude", cfg!(windows));
        settings_with(&home.0, &[json!({ "hooks": [rex, ours] })]);
        remove(&home.0).unwrap();
        let settings: Json =
            serde_json::from_str(&std::fs::read_to_string(home.0.join(".claude/settings.json")).unwrap()).unwrap();
        let hooks = settings["hooks"]["SessionStart"][0]["hooks"].as_array().unwrap();
        assert_eq!(hooks.len(), 1);
        assert!(hooks[0]["command"].as_str().unwrap().contains("rex __internal session-start"));
        assert!(!hooks[0]["command"].as_str().unwrap().contains(NEXU_HOOK_MARK));
    }

    #[test]
    fn preexisting_rex_install_is_recognized_and_left_alone() {
        let home = TempHome::new("rex");
        std::fs::create_dir_all(home.0.join(".claude/skills/rex")).unwrap();
        let rex_skill = "Run `rex __internal skill --feature-session-naming=false`";
        std::fs::write(home.0.join(".claude/skills/rex/SKILL.md"), rex_skill).unwrap();
        let rex_settings = r#"{"hooks":{"SessionStart":[{"hooks":[{"type":"command","command":"/bin/sh -c 'rex __internal session-start --agent claude --feature-session-naming=false 2>/dev/null || true'"}]}]}}"#;
        std::fs::write(home.0.join(".claude/settings.json"), rex_settings).unwrap();
        let st = status(&home.0);
        assert!(st[0].installed());
        // Only the missing agents skill is installed; Rex's Claude install
        // is neither duplicated nor rewritten.
        let changed = setup(&home.0).unwrap();
        assert_eq!(changed.len(), 1, "{changed:?}");
        assert!(changed[0].contains(".agents/skills/rex/SKILL.md"), "{changed:?}");
        assert_eq!(std::fs::read_to_string(home.0.join(".claude/skills/rex/SKILL.md")).unwrap(), rex_skill);
        assert_eq!(std::fs::read_to_string(home.0.join(".claude/settings.json")).unwrap(), rex_settings);
        let removed = remove(&home.0).unwrap();
        assert_eq!(removed.len(), 1, "{removed:?}");
        assert_eq!(std::fs::read_to_string(home.0.join(".claude/skills/rex/SKILL.md")).unwrap(), rex_skill);
        assert_eq!(std::fs::read_to_string(home.0.join(".claude/settings.json")).unwrap(), rex_settings);
        assert!(!home.0.join(".agents/skills/rex/SKILL.md").exists());
    }

    #[test]
    fn modified_nexu_items_are_left_on_remove() {
        let home = TempHome::new("modified");
        std::fs::create_dir_all(home.0.join(".claude")).unwrap();
        let skill = SKILL.to_owned() + "\nA line the user added.\n";
        std::fs::create_dir_all(home.0.join(".claude/skills/rex")).unwrap();
        std::fs::write(home.0.join(".claude/skills/rex/SKILL.md"), &skill).unwrap();
        let mut edited = hook_json("claude", cfg!(windows));
        edited["timeout"] = json!(30);
        settings_with(&home.0, &[json!({ "hooks": [edited] })]);
        let before = std::fs::read_to_string(home.0.join(".claude/settings.json")).unwrap();
        assert!(remove(&home.0).unwrap().is_empty());
        assert_eq!(std::fs::read_to_string(home.0.join(".claude/skills/rex/SKILL.md")).unwrap(), skill);
        assert_eq!(std::fs::read_to_string(home.0.join(".claude/settings.json")).unwrap(), before);
    }

    #[test]
    fn hooks_use_the_platform_command_and_native_fields() {
        let claude = hook_json("claude", cfg!(windows));
        if cfg!(windows) {
            assert!(claude["command"].as_str().unwrap().starts_with("cmd.exe /c \""));
            assert!(claude["command"].as_str().unwrap().contains(NEXU_HOOK_MARK));
            assert!(claude.get("statusMessage").is_none());
        } else {
            assert!(claude["command"].as_str().unwrap().starts_with("/bin/sh -c '"));
            assert!(claude["command"].as_str().unwrap().contains(NEXU_HOOK_MARK));
        }
        let codex = hook_json("codex", cfg!(windows));
        assert_eq!(codex["statusMessage"], "Loading terminal context");
        assert!(is_nexu_hook_for(&hook_json("claude", !cfg!(windows)), "claude", !cfg!(windows)));
        assert!(is_any_rex_hook(&json!({ "command": "rex __internal session-start --agent x" })));
    }

    #[test]
    fn rex_install_counts_and_bad_json_is_left_alone() {
        let home = TempHome::new("badjson");
        std::fs::create_dir_all(home.0.join(".claude/skills/rex")).unwrap();
        std::fs::write(home.0.join(".claude/skills/rex/SKILL.md"), "Run `rex __internal skill --feature-session-naming=false`").unwrap();
        std::fs::write(
            home.0.join(".claude/settings.json"),
            r#"{"hooks":{"SessionStart":[{"hooks":[{"type":"command","command":"/bin/sh -c 'rex __internal session-start --agent claude --feature-session-naming=false 2>/dev/null || true'"}]}]}}"#,
        )
        .unwrap();
        std::fs::create_dir_all(home.0.join(".codex")).unwrap();
        std::fs::write(home.0.join(".codex/hooks.json"), "{ not json").unwrap();
        let err = setup(&home.0).unwrap_err();
        assert!(err.contains("hooks.json is not valid JSON"), "{err}");
        assert_eq!(std::fs::read_to_string(home.0.join(".codex/hooks.json")).unwrap(), "{ not json");
        let st = status(&home.0);
        assert!(st[0].installed());
        let settings: Json =
            serde_json::from_str(&std::fs::read_to_string(home.0.join(".claude/settings.json")).unwrap()).unwrap();
        assert_eq!(settings["hooks"]["SessionStart"].as_array().unwrap().len(), 1);
        let err = remove(&home.0).unwrap_err();
        assert!(err.contains("hooks.json is not valid JSON"), "{err}");
        assert_eq!(std::fs::read_to_string(home.0.join(".codex/hooks.json")).unwrap(), "{ not json");
        // The part of a failed setup that Nexu did write can still be removed.
        assert!(!home.0.join(".agents/skills/rex/SKILL.md").exists());
    }

    #[cfg(unix)]
    #[test]
    fn a_linked_private_settings_file_stays_linked_and_private() {
        use std::os::unix::fs::PermissionsExt;
        let home = TempHome::new("link");
        std::fs::create_dir_all(home.0.join("dotfiles")).unwrap();
        std::fs::create_dir_all(home.0.join(".claude")).unwrap();
        let real = home.0.join("dotfiles/claude-settings.json");
        std::fs::write(&real, r#"{"env":{"KEY":"secret"}}"#).unwrap();
        std::fs::set_permissions(&real, std::fs::Permissions::from_mode(0o600)).unwrap();
        let link = home.0.join(".claude/settings.json");
        std::os::unix::fs::symlink(&real, &link).unwrap();
        for step in [setup, remove] {
            step(&home.0).unwrap();
            assert!(std::fs::symlink_metadata(&link).unwrap().file_type().is_symlink());
            assert_eq!(std::fs::metadata(&real).unwrap().permissions().mode() & 0o777, 0o600);
            let settings: Json = serde_json::from_str(&std::fs::read_to_string(&real).unwrap()).unwrap();
            assert_eq!(settings["env"]["KEY"], "secret");
        }
        let settings: Json = serde_json::from_str(&std::fs::read_to_string(&real).unwrap()).unwrap();
        assert!(!has_hook(&settings));
    }

    #[cfg(unix)]
    #[test]
    fn a_link_to_nothing_is_left_alone() {
        let home = TempHome::new("dangling");
        std::fs::create_dir_all(home.0.join(".claude")).unwrap();
        let link = home.0.join(".claude/settings.json");
        std::os::unix::fs::symlink(home.0.join("unmounted/settings.json"), &link).unwrap();
        std::fs::create_dir_all(home.0.join(".agents/skills/rex")).unwrap();
        let skill = home.0.join(".agents/skills/rex/SKILL.md");
        std::os::unix::fs::symlink(home.0.join("unmounted/SKILL.md"), &skill).unwrap();
        let err = setup(&home.0).unwrap_err();
        assert!(err.contains("isn't there"), "{err}");
        assert!(err.contains("SKILL.md exists"), "{err}");
        assert!(std::fs::symlink_metadata(&skill).unwrap().file_type().is_symlink());
        assert!(std::fs::symlink_metadata(&link).unwrap().file_type().is_symlink());
        assert!(!home.0.join("unmounted").exists());
        let leftovers: Vec<_> = std::fs::read_dir(home.0.join(".claude")).unwrap().flatten().map(|e| e.file_name()).collect();
        assert!(leftovers.iter().all(|n| !n.to_string_lossy().contains(".nexu-")), "{leftovers:?}");
    }

    #[cfg(unix)]
    #[test]
    fn remove_keeps_the_default_mode_and_dotfile_target() {
        use std::os::unix::fs::PermissionsExt;
        let home = TempHome::new("mode");
        std::fs::create_dir_all(home.0.join(".claude")).unwrap();
        std::fs::write(home.0.join(".claude/settings.json"), r#"{"model":"opus"}"#).unwrap();
        std::fs::set_permissions(
            home.0.join(".claude/settings.json"),
            std::fs::Permissions::from_mode(0o640),
        )
        .unwrap();
        setup(&home.0).unwrap();
        assert_eq!(
            std::fs::metadata(home.0.join(".claude/settings.json")).unwrap().permissions().mode() & 0o777,
            0o640
        );
        remove(&home.0).unwrap();
        assert_eq!(
            std::fs::metadata(home.0.join(".claude/settings.json")).unwrap().permissions().mode() & 0o777,
            0o640
        );
    }

    fn settings_with(home: &Path, entries: &[Json]) {
        let path = home.join(".claude/settings.json");
        let settings = json!({ "hooks": { "SessionStart": entries } });
        std::fs::write(&path, serde_json::to_string(&settings).unwrap()).unwrap();
    }

    #[test]
    fn status_without_codex_is_installed_and_has_no_missing_hook() {
        let home = TempHome::new("nocodex");
        std::fs::create_dir_all(home.0.join(".claude")).unwrap();
        setup(&home.0).unwrap();
        let st = status(&home.0);
        assert_eq!(st[1].hook, None, "an absent ~/.codex has no hook file to miss");
        assert!(st.iter().all(Status::installed), "{st:?}");
        assert!(!home.0.join(".codex").exists());

        // Installing Codex later leaves its hook missing until the next setup.
        std::fs::create_dir_all(home.0.join(".codex")).unwrap();
        let st = status(&home.0);
        assert_eq!(st[1].hook, Some(false));
        assert!(!st[1].installed());
        assert_eq!(setup(&home.0).unwrap().len(), 1);
        assert!(status(&home.0).iter().all(Status::installed));
    }

    #[test]
    fn remove_leaves_unrelated_empty_entries_matchers_and_unknown_fields() {
        let home = TempHome::new("structures");
        std::fs::create_dir_all(home.0.join(".claude")).unwrap();
        let ours = hook_json("claude", cfg!(windows));
        let user = json!({ "type": "command", "command": "mine.sh" });
        let entries = vec![
            json!({ "hooks": [] }),
            json!("not an object"),
            json!(42),
            json!({ "matcher": "empty", "hooks": [] }),
            json!({ "matcher": "keep", "hooks": [], "extra": { "keep": true } }),
            json!({ "matcher": "mixed", "hooks": [user.clone(), ours.clone()], "extra": 1 }),
            json!({ "matcher": "only-ours", "hooks": [ours.clone()], "extra": { "x": 1 } }),
            json!({ "hooks": [ours.clone()] }),
        ];
        settings_with(&home.0, &entries);
        remove(&home.0).unwrap();
        let settings: Json =
            serde_json::from_str(&std::fs::read_to_string(home.0.join(".claude/settings.json")).unwrap()).unwrap();
        let start = settings["hooks"]["SessionStart"].as_array().unwrap();
        assert_eq!(start.len(), 7, "{start:?}");
        assert_eq!(start[0], json!({ "hooks": [] }));
        assert_eq!(start[1], json!("not an object"));
        assert_eq!(start[2], json!(42));
        assert_eq!(start[3], json!({ "matcher": "empty", "hooks": [] }));
        assert_eq!(start[4], json!({ "matcher": "keep", "hooks": [], "extra": { "keep": true } }));
        assert_eq!(start[5]["matcher"], "mixed");
        assert_eq!(start[5]["extra"], 1);
        assert_eq!(start[5]["hooks"], json!([user]));
        assert_eq!(start[6]["matcher"], "only-ours");
        assert_eq!(start[6]["hooks"], json!([]));
        assert_eq!(start[6]["extra"], json!({ "x": 1 }));
    }

    #[test]
    fn remove_keeps_a_hook_written_for_another_system_and_reports_it() {
        let home = TempHome::new("otherplatform");
        std::fs::create_dir_all(home.0.join(".claude")).unwrap();
        let other = hook_json("claude", !cfg!(windows));
        settings_with(&home.0, &[json!({ "hooks": [other] })]);
        let before = std::fs::read_to_string(home.0.join(".claude/settings.json")).unwrap();
        let st = status(&home.0);
        assert!(st[0].incompatible, "{st:?}");
        assert_eq!(st[0].hook, Some(true), "{st:?}");
        assert!(remove(&home.0).unwrap().is_empty());
        assert_eq!(std::fs::read_to_string(home.0.join(".claude/settings.json")).unwrap(), before);
        // Setup also leaves the shared template alone.
        let _ = setup(&home.0);
        assert_eq!(std::fs::read_to_string(home.0.join(".claude/settings.json")).unwrap(), before);
        assert!(status(&home.0)[0].incompatible);
    }

    #[cfg(unix)]
    #[test]
    fn remove_keeps_a_skill_link_pointing_outside() {
        let home = TempHome::new("skilllink");
        std::fs::create_dir_all(home.0.join(".claude/skills/rex")).unwrap();
        std::fs::create_dir_all(home.0.join("dotfiles")).unwrap();
        let real = home.0.join("dotfiles/SKILL.md");
        std::fs::write(&real, SKILL).unwrap();
        let link = home.0.join(".claude/skills/rex/SKILL.md");
        std::os::unix::fs::symlink(&real, &link).unwrap();
        remove(&home.0).unwrap();
        assert!(std::fs::symlink_metadata(&link).unwrap().file_type().is_symlink());
        assert_eq!(std::fs::read_to_string(&real).unwrap(), SKILL);
    }

    #[cfg(windows)]
    fn run_icacls(build: impl FnOnce(&mut std::process::Command)) -> String {
        use std::process::{Command, Stdio};
        use std::time::{Duration, Instant};
        let mut cmd = Command::new("icacls");
        build(&mut cmd);
        cmd.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
        let mut child = cmd.spawn().unwrap();
        let deadline = Instant::now() + Duration::from_secs(15);
        loop {
            if matches!(child.try_wait(), Ok(Some(_))) {
                break;
            }
            assert!(Instant::now() < deadline, "icacls timed out");
            std::thread::sleep(Duration::from_millis(20));
        }
        let out = child.wait_with_output().unwrap();
        assert!(out.status.success(), "icacls failed: {}", String::from_utf8_lossy(&out.stderr));
        String::from_utf8_lossy(&out.stdout).replace('\r', "")
    }

    #[cfg(windows)]
    fn dacl_facts(path: &Path) -> (bool, Vec<u8>) {
        use std::os::windows::ffi::OsStrExt;
        use windows_sys::Win32::Foundation::LocalFree;
        use windows_sys::Win32::Security::Authorization::{GetNamedSecurityInfoW, SE_FILE_OBJECT};
        use windows_sys::Win32::Security::{
            ACL, DACL_SECURITY_INFORMATION, GetSecurityDescriptorControl, GetSecurityDescriptorDacl,
            PSECURITY_DESCRIPTOR, SE_DACL_PROTECTED,
        };
        let wide: Vec<u16> = path.as_os_str().encode_wide().chain(std::iter::once(0)).collect();
        let mut descriptor: PSECURITY_DESCRIPTOR = std::ptr::null_mut();
        // SAFETY: `wide` is NUL-terminated and `descriptor` is freed below.
        let status = unsafe {
            GetNamedSecurityInfoW(
                wide.as_ptr(),
                SE_FILE_OBJECT,
                DACL_SECURITY_INFORMATION,
                std::ptr::null_mut(),
                std::ptr::null_mut(),
                std::ptr::null_mut(),
                std::ptr::null_mut(),
                &mut descriptor,
            )
        };
        assert_eq!(status, 0, "GetNamedSecurityInfoW failed for {}", path.display());
        let mut control = 0u16;
        let mut revision = 0u32;
        // SAFETY: `descriptor` is valid and freed below.
        assert_ne!(unsafe { GetSecurityDescriptorControl(descriptor, &mut control, &mut revision) }, 0);
        let mut present = 0i32;
        let mut dacl: *mut ACL = std::ptr::null_mut();
        let mut defaulted = 0i32;
        // SAFETY: `descriptor` is valid and out pointers are locals.
        assert_ne!(unsafe { GetSecurityDescriptorDacl(descriptor, &mut present, &mut dacl, &mut defaulted) }, 0);
        let bytes = if present != 0 && !dacl.is_null() {
            // SAFETY: `dacl` points into `descriptor` and has `AclSize` bytes.
            unsafe { std::slice::from_raw_parts(dacl as *const u8, (*dacl).AclSize as usize).to_vec() }
        } else {
            Vec::new()
        };
        // SAFETY: `descriptor` came from GetNamedSecurityInfoW.
        unsafe { LocalFree(descriptor) };
        (control & SE_DACL_PROTECTED != 0, bytes)
    }

    #[cfg(windows)]
    fn dacl_protected(path: &Path) -> bool {
        dacl_facts(path).0
    }

    #[cfg(windows)]
    #[test]
    fn replacing_a_settings_file_keeps_its_windows_acl() {
        let home = TempHome::new("acl");
        std::fs::create_dir_all(home.0.join(".claude")).unwrap();
        std::fs::create_dir_all(home.0.join(".codex")).unwrap();
        let settings = home.0.join(".claude/settings.json");
        std::fs::write(&settings, r#"{"model":"opus"}"#).unwrap();
        let hooks = home.0.join(".codex/hooks.json");
        std::fs::write(&hooks, "{}\n").unwrap();
        let user = std::env::var("USERNAME").unwrap();
        let grant = format!("{user}:F");
        let _ = run_icacls(|c| {
            c.arg(&settings).args(["/inheritance:r", "/grant:r", &grant]);
        });
        let acl = |path: &Path| run_icacls(|c| {
            c.arg(path);
        });
        let before = acl(&settings);
        assert!(dacl_protected(&settings), "icacls should have protected the DACL");
        let hooks_protected = dacl_protected(&hooks);

        // The temporary file gets the original DACL and protected state at
        // creation, with no copy after writing.
        let temp = home.0.join(".claude/settings.json.tmp-check");
        let file = create_temp_private(&temp, Some(&settings)).unwrap();
        drop(file);
        assert_eq!(dacl_facts(&temp), dacl_facts(&settings));
        assert!(dacl_protected(&temp), "creation should keep the protected DACL");
        std::fs::remove_file(&temp).unwrap();

        setup(&home.0).unwrap();
        assert_eq!(acl(&settings), before);
        assert!(dacl_protected(&settings));
        assert_eq!(dacl_protected(&hooks), hooks_protected);
        remove(&home.0).unwrap();
        assert_eq!(acl(&settings), before);
        assert!(dacl_protected(&settings));
        assert_eq!(dacl_protected(&hooks), hooks_protected);
    }
}
