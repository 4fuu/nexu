//! Where a server says how to reach it, and where clients keep their files.

use serde::{Deserialize, Serialize};
use std::ffi::OsStr;
use std::io::{self, Write};
use std::path::{Component, Path, PathBuf};
use std::sync::OnceLock;
use std::time::Duration;

/// The folder this process was started in, once it left it.
static START_FOLDER: OnceLock<PathBuf> = OnceLock::new();

/// Moves this process to the user's home folder. Windows deletes no folder
/// that is some process's working directory, and the server outlives the
/// window: the folder Nexu was started in could not be deleted for as long as
/// a session ran. The consoles it starts for panes work where it does, too.
pub fn leave_start_folder() {
    if let (Ok(start), Some(home)) = (std::env::current_dir(), dirs::home_dir())
        && std::env::set_current_dir(home).is_ok()
    {
        let _ = START_FOLDER.set(start);
    }
}

/// The folder this process was started in, once it left it.
pub fn start_folder() -> Option<&'static Path> {
    START_FOLDER.get().map(PathBuf::as_path)
}

/// `path` as the command line or environment meant it: a relative one is in
/// the folder this process was started in.
pub fn from_start_folder(path: impl AsRef<Path>) -> PathBuf {
    match START_FOLDER.get() {
        Some(start) => resolve_start_path(start, path.as_ref()),
        None => path.as_ref().to_path_buf(),
    }
}

/// Joins a relative path to `start`, consuming leading `./` and `..`
/// components against `start` so the result no longer names a folder that
/// may be deleted. The rest is left for the filesystem, which resolves
/// symlinks and later `..` components as usual. Absolute paths stay as given.
fn resolve_start_path(start: &Path, path: &Path) -> PathBuf {
    if path.is_absolute() {
        return path.to_path_buf();
    }
    let mut base = start.to_path_buf();
    let mut parts = path.components().peekable();
    while let Some(part) = parts.peek().copied() {
        match part {
            Component::CurDir => {
                parts.next();
            }
            Component::ParentDir => {
                parts.next();
                if let Some(parent) = base.parent() {
                    base = parent.to_path_buf();
                }
            }
            _ => break,
        }
    }
    let rest: PathBuf = parts.collect();
    if rest.as_os_str().is_empty() { base } else { base.join(rest) }
}

/// `NEXU_REX_LISTEN` with explicit relative `unix://` endpoints resolved
/// from `start`. Other endpoints, absolute unix paths and the
/// `none`/`off`/`0` switches stay as they are.
#[cfg(unix)]
pub fn resolve_rex_listen(start: &Path, value: &str) -> String {
    value
        .split(|c: char| c == ',' || c.is_whitespace())
        .filter(|spec| !spec.is_empty())
        .map(|spec| {
            let Some(path) = unix_endpoint_path(spec) else {
                return spec.to_owned();
            };
            if path.is_absolute() {
                return spec.to_owned();
            }
            unix_endpoint(&resolve_start_path(start, &path))
        })
        .collect::<Vec<_>>()
        .join(",")
}

/// The only product whose endpoint and local files this program uses.
pub const PRODUCT: &str = "nexu";

/// What a running server writes for local clients: the address to connect
/// to, the token that admits them, and which product and protocol wrote it.
/// Only the user can read the file.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Endpoint {
    #[serde(default)]
    pub product: String,
    #[serde(default)]
    pub protocol: u32,
    pub address: String,
    pub token: String,
    pub pid: u32,
    pub version: String,
    /// Rex control endpoints the server listens on, when enabled.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub rex_listeners: Vec<String>,
    /// A non-secret per-start generation: panes inherit it so an older
    /// environment under the same home cannot claim a same-numbered pane.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub generation: String,
}

impl Endpoint {
    pub fn for_server(
        address: String,
        token: String,
        pid: u32,
        version: String,
        rex_listeners: Vec<String>,
    ) -> Self {
        Endpoint {
            product: PRODUCT.into(),
            protocol: crate::proto::PROTOCOL_VERSION,
            address,
            token,
            pid,
            version,
            rex_listeners,
            generation: crate::server::random_token(),
        }
    }

    /// Whether this endpoint belongs to Nexu and speaks a protocol this
    /// client still understands.
    pub fn compatible(&self) -> bool {
        self.product == PRODUCT
            && (self.protocol == crate::proto::PROTOCOL_VERSION
                || crate::proto::LEGACY_PROTOCOLS.contains(&self.protocol))
    }
}

#[derive(Debug)]
pub enum EndpointError {
    Unreadable(io::Error),
    Malformed(String),
    UnsafePermissions,
    Incompatible { product: String, protocol: u32 },
}

impl std::fmt::Display for EndpointError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            EndpointError::Unreadable(e) => write!(f, "could not read {}: {e}", endpoint_file().display()),
            EndpointError::Malformed(e) => write!(f, "{} is not a valid server endpoint: {e}", endpoint_file().display()),
            EndpointError::UnsafePermissions => {
                write!(f, "{} is not private to this user (mode must be 600)", endpoint_file().display())
            }
            EndpointError::Incompatible { product, protocol } => write!(
                f,
                "{} belongs to another app or an incompatible protocol (product {product:?}, protocol {protocol})",
                endpoint_file().display()
            ),
        }
    }
}

impl std::error::Error for EndpointError {}

/// `NEXU_HOME`, else the platform's local data directory, `nexu`.
pub fn home() -> PathBuf {
    if let Some(dir) = std::env::var_os("NEXU_HOME") {
        return from_start_folder(dir);
    }
    dirs::data_local_dir().unwrap_or_else(std::env::temp_dir).join(PRODUCT)
}

pub fn endpoint_file() -> PathBuf {
    home().join("server.json")
}

/// Reads an endpoint this product and protocol can use. `Ok(None)` when
/// there is none; an incompatible, foreign or unsafe file is an error rather
/// than a server to use.
pub fn read_endpoint_checked() -> Result<Option<Endpoint>, EndpointError> {
    let path = endpoint_file();
    let meta = match std::fs::symlink_metadata(&path) {
        Ok(m) => m,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(EndpointError::Unreadable(e)),
    };
    if !meta.file_type().is_file() {
        return Err(EndpointError::Malformed("not a regular file".into()));
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::MetadataExt;
        // SAFETY: geteuid has no preconditions and reads no memory.
        let me = unsafe { libc::geteuid() };
        if meta.uid() != me || meta.mode() & 0o077 != 0 {
            return Err(EndpointError::UnsafePermissions);
        }
    }
    let text = std::fs::read_to_string(&path).map_err(EndpointError::Unreadable)?;
    let ep: Endpoint = serde_json::from_str(&text).map_err(|e| EndpointError::Malformed(e.to_string()))?;
    if !ep.compatible() {
        return Err(EndpointError::Incompatible { product: ep.product, protocol: ep.protocol });
    }
    Ok(Some(ep))
}

pub fn read_endpoint() -> Option<Endpoint> {
    read_endpoint_checked().ok().flatten()
}

/// Refuses to publish over a live endpoint or over a file that is not a
/// compatible endpoint of this product.
pub fn ensure_endpoint_available() -> io::Result<()> {
    match read_endpoint_checked() {
        Ok(None) => Ok(()),
        Ok(Some(ep)) if endpoint_alive(&ep) => Err(io::Error::new(
            io::ErrorKind::AlreadyExists,
            format!("a server already runs at {} (pid {})", ep.address, ep.pid),
        )),
        Ok(Some(_)) => Ok(()),
        Err(e) => Err(io::Error::new(
            io::ErrorKind::InvalidData,
            format!("{e}; refusing to overwrite {}", endpoint_file().display()),
        )),
    }
}

pub fn endpoint_alive(ep: &Endpoint) -> bool {
    use std::net::{TcpStream, ToSocketAddrs};
    ep.address
        .to_socket_addrs()
        .ok()
        .and_then(|mut a| a.next())
        .is_some_and(|a| TcpStream::connect_timeout(&a, Duration::from_millis(300)).is_ok())
}

pub fn write_endpoint(ep: &Endpoint) -> io::Result<()> {
    if ep.product != PRODUCT || !ep.compatible() {
        return Err(io::Error::new(io::ErrorKind::InvalidInput, "cannot publish an incompatible endpoint"));
    }
    ensure_endpoint_available()?;
    let dir = home();
    std::fs::create_dir_all(&dir)?;
    let tmp = dir.join(format!("server.json.tmp.{}", std::process::id()));
    let body = serde_json::to_vec_pretty(ep).map_err(io::Error::other)?;
    let mut opts = std::fs::OpenOptions::new();
    opts.write(true).create(true).truncate(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        opts.mode(0o600);
    }
    let mut file = opts.open(&tmp)?;
    file.write_all(&body)?;
    file.sync_all()?;
    drop(file);
    std::fs::rename(tmp, endpoint_file())
}

pub fn remove_endpoint_if(pid: u32) {
    if read_endpoint().is_some_and(|e| e.pid == pid) {
        let _ = std::fs::remove_file(endpoint_file());
    }
}

/// The shell the user chose in the app, kept so the next server starts it
/// too (`None`: the platform's default).
pub fn shell_file() -> PathBuf {
    home().join("shell.json")
}

pub fn read_shell() -> Option<Vec<String>> {
    let text = std::fs::read_to_string(shell_file()).ok()?;
    serde_json::from_str::<Vec<String>>(&text).ok().filter(|c| !c.is_empty())
}

pub fn write_shell(command: Option<&[String]>) -> std::io::Result<()> {
    match command {
        Some(c) if !c.is_empty() => {
            std::fs::create_dir_all(home())?;
            std::fs::write(shell_file(), serde_json::to_vec(c).map_err(std::io::Error::other)?)
        }
        _ => match std::fs::remove_file(shell_file()) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e),
            _ => Ok(()),
        },
    }
}

/// Where the app's plugin runtime says how to reach it (`rex do`): written
/// by the app, read by `nexud rex`. Only the user can read the file.
pub fn plugins_file() -> PathBuf {
    home().join("plugins.json")
}

/// The Rex control socket a local server listens on, so Nexu's `rex`
/// command (and Rex's own) can reach it from any pane. Only the user can
/// connect to it.
pub fn rex_socket() -> PathBuf {
    home().join("rex.sock")
}

/// `unix://PATH` for a socket path, with characters a URL can't hold
/// (spaces in `Application Support`) percent-encoded, as Rex writes
/// `REX_SERVER`.
pub fn unix_endpoint(path: &std::path::Path) -> String {
    let mut out = String::from("unix://");
    for b in path.to_string_lossy().bytes() {
        if b.is_ascii_alphanumeric() || b"/-._~".contains(&b) {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{b:02X}"));
        }
    }
    out
}

/// The socket path of a `unix://` endpoint, percent-decoded.
pub fn unix_endpoint_path(endpoint: &str) -> Option<PathBuf> {
    let rest = endpoint.strip_prefix("unix://")?;
    let bytes = rest.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%'
            && i + 2 < bytes.len()
            && bytes[i + 1].is_ascii_hexdigit()
            && bytes[i + 2].is_ascii_hexdigit()
            && let Ok(b) = u8::from_str_radix(&rest[i + 1..i + 3], 16)
        {
            out.push(b);
            i += 3;
            continue;
        }
        out.push(bytes[i]);
        i += 1;
    }
    Some(PathBuf::from(String::from_utf8_lossy(&out).into_owned()))
}

/// The folder that holds Nexu's `rex` command. Panes and the programs
/// plugins run get it first on their PATH; it is never added to the
/// system's PATH, so a real Rex elsewhere is unaffected.
pub fn rex_bin_dir() -> PathBuf {
    home().join("bin")
}

/// `nexud`: this program when it is `nexud`, else the one beside it (the
/// app bundles both).
pub fn nexud_exe() -> Option<PathBuf> {
    let exe = std::env::current_exe().ok()?;
    let stem = exe.file_stem()?.to_string_lossy().to_lowercase();
    if stem == "nexud" {
        return Some(exe);
    }
    let sibling = exe.with_file_name(if cfg!(windows) { "nexud.exe" } else { "nexud" });
    sibling.is_file().then_some(sibling)
}

/// Makes `rex` in [`rex_bin_dir`] run `nexud rex` and returns the folder,
/// or `None` when there is no `nexud` to run.
pub fn install_rex_command() -> Option<PathBuf> {
    install_rex_command_in(&rex_bin_dir(), &nexud_exe()?).ok()
}

pub fn install_rex_command_in(
    dir: &std::path::Path,
    nexud: &std::path::Path,
) -> std::io::Result<PathBuf> {
    std::fs::create_dir_all(dir)?;
    #[cfg(windows)]
    {
        let script = format!("@\"{}\" rex %*\r\n", nexud.display().to_string().replace('%', "%%"));
        let path = dir.join("rex.cmd");
        if std::fs::read_to_string(&path).ok().as_deref() != Some(script.as_str()) {
            std::fs::write(&path, script)?;
        }
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        // A script, not a link: `nexud` moves when the app updates, and the
        // script names it by its path each time it is written.
        let script = format!(
            "#!/bin/sh\nexec '{}' rex \"$@\"\n",
            nexud.display().to_string().replace('\'', r"'\''")
        );
        let path = dir.join("rex");
        if std::fs::read_to_string(&path).ok().as_deref() != Some(script.as_str()) {
            let tmp = dir.join(format!(".rex.{}", std::process::id()));
            std::fs::write(&tmp, &script)?;
            std::fs::set_permissions(&tmp, std::fs::Permissions::from_mode(0o755))?;
            std::fs::rename(tmp, &path)?;
        }
    }
    Ok(dir.to_path_buf())
}

/// The non-secret server generation a pane inherits with its Rex context.
pub const REX_INSTANCE_ENV: &str = "NEXU_REX_INSTANCE";

/// The old Nex control variables: Nexu never reads them, and child
/// processes must not inherit them.
pub fn is_legacy_env(key: &OsStr) -> bool {
    let Some(key) = key.to_str() else { return false };
    key == "NEX" || key.starts_with("NEX_")
}

/// Removes the old Nex control variables from a spawned child.
pub fn strip_legacy_env(cmd: &mut std::process::Command) {
    for (key, _) in std::env::vars_os() {
        if is_legacy_env(&key) {
            cmd.env_remove(&key);
        }
    }
}

/// `PATH` with `dir` first (once).
pub fn path_with_first(dir: &std::path::Path) -> std::ffi::OsString {
    let mut parts = vec![dir.to_path_buf()];
    if let Some(path) = std::env::var_os("PATH") {
        parts.extend(std::env::split_paths(&path).filter(|p| p != dir));
    }
    std::env::join_paths(parts).unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::ffi::OsString;
    use std::net::TcpListener;
    use std::path::Path;
    use std::sync::Mutex;

    static ENV_LOCK: Mutex<()> = Mutex::new(());

    struct IsolatedHome {
        dir: PathBuf,
        saved_nexu: Option<OsString>,
        saved_nex: Option<OsString>,
    }

    impl IsolatedHome {
        fn new(name: &str) -> Self {
            let dir = std::env::temp_dir().join(format!("nexu-paths-{name}-{}", std::process::id()));
            let _ = std::fs::remove_dir_all(&dir);
            std::fs::create_dir_all(&dir).unwrap();
            let saved_nexu = std::env::var_os("NEXU_HOME");
            let saved_nex = std::env::var_os("NEX_HOME");
            let legacy = dir.join("legacy");
            // SAFETY: every test using env holds ENV_LOCK.
            unsafe {
                std::env::set_var("NEXU_HOME", &dir);
                std::env::set_var("NEX_HOME", &legacy);
            }
            IsolatedHome { dir, saved_nexu, saved_nex }
        }

        fn legacy(&self) -> PathBuf {
            self.dir.join("legacy")
        }
    }

    impl Drop for IsolatedHome {
        fn drop(&mut self) {
            // SAFETY: every test using env holds ENV_LOCK.
            unsafe {
                match &self.saved_nexu {
                    Some(v) => std::env::set_var("NEXU_HOME", v),
                    None => std::env::remove_var("NEXU_HOME"),
                }
                match &self.saved_nex {
                    Some(v) => std::env::set_var("NEX_HOME", v),
                    None => std::env::remove_var("NEX_HOME"),
                }
            }
            let _ = std::fs::remove_dir_all(&self.dir);
        }
    }

    #[cfg(unix)]
    fn set_mode(path: &Path, mode: u32) {
        use std::os::unix::fs::PermissionsExt;
        std::fs::set_permissions(path, std::fs::Permissions::from_mode(mode)).unwrap();
    }

    fn write_raw(home: &Path, value: &serde_json::Value) {
        std::fs::create_dir_all(home).unwrap();
        let path = home.join("server.json");
        std::fs::write(&path, serde_json::to_vec(value).unwrap()).unwrap();
        #[cfg(unix)]
        set_mode(&path, 0o600);
    }

    fn endpoint(address: &str, token: &str, pid: u32, version: &str) -> Endpoint {
        Endpoint::for_server(address.into(), token.into(), pid, version.into(), Vec::new())
    }

    #[test]
    fn home_and_endpoint_use_nexu_and_leave_legacy_untouched() {
        let _lock = ENV_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let iso = IsolatedHome::new("home");
        let legacy = iso.legacy();
        std::fs::create_dir_all(legacy.join("bin")).unwrap();
        let old_endpoint = br#"{"address":"127.0.0.1:9","token":"old","pid":42,"version":"0.1.0"}"#;
        std::fs::write(legacy.join("server.json"), old_endpoint).unwrap();
        std::fs::write(legacy.join("shell.json"), br#"["old-shell"]"#).unwrap();
        std::fs::write(legacy.join("plugins.json"), b"{}").unwrap();
        std::fs::write(legacy.join("bin/rex"), b"old wrapper").unwrap();

        assert_eq!(home(), iso.dir);
        assert_eq!(endpoint_file(), iso.dir.join("server.json"));
        assert_eq!(shell_file(), iso.dir.join("shell.json"));
        assert_eq!(plugins_file(), iso.dir.join("plugins.json"));
        assert_eq!(rex_bin_dir(), iso.dir.join("bin"));
        assert!(matches!(read_endpoint_checked(), Ok(None)));

        let ep = endpoint("127.0.0.1:9", "new", 7, "1.0.0");
        write_endpoint(&ep).unwrap();
        assert_eq!(read_endpoint_checked().unwrap(), Some(ep));
        assert_eq!(std::fs::read(legacy.join("server.json")).unwrap(), old_endpoint);
        assert_eq!(std::fs::read(legacy.join("shell.json")).unwrap(), br#"["old-shell"]"#);
        assert_eq!(std::fs::read(legacy.join("plugins.json")).unwrap(), b"{}");
        assert_eq!(std::fs::read(legacy.join("bin/rex")).unwrap(), b"old wrapper");
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            assert_eq!(std::fs::metadata(endpoint_file()).unwrap().permissions().mode() & 0o777, 0o600);
        }
    }

    #[test]
    fn default_home_is_nexu() {
        let _lock = ENV_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let saved = std::env::var_os("NEXU_HOME");
        // SAFETY: every test using env holds ENV_LOCK.
        unsafe { std::env::remove_var("NEXU_HOME") };
        assert_eq!(home().file_name(), Some(OsStr::new(PRODUCT)));
        // SAFETY: every test using env holds ENV_LOCK.
        unsafe {
            if let Some(v) = saved {
                std::env::set_var("NEXU_HOME", v);
            }
        }
    }

    #[test]
    fn endpoint_rejects_foreign_legacy_and_unsupported_protocols() {
        let _lock = ENV_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let home = IsolatedHome::new("reject");
        assert!(read_endpoint_checked().unwrap().is_none());

        for raw in [
            json!({ "address": "127.0.0.1:9", "token": "t", "pid": 1, "version": "0.1.0" }),
            json!({ "product": "nex", "protocol": 6, "address": "127.0.0.1:9", "token": "t", "pid": 1, "version": "0.1.0" }),
            json!({ "product": "nexu", "protocol": 999, "address": "127.0.0.1:9", "token": "t", "pid": 1, "version": "0.1.0" }),
            json!({ "product": "nexu", "protocol": 0, "address": "127.0.0.1:9", "token": "t", "pid": 1, "version": "0.1.0" }),
        ] {
            write_raw(&home.dir, &raw);
            assert!(matches!(read_endpoint_checked(), Err(EndpointError::Incompatible { .. })), "{raw}");
            assert!(read_endpoint().is_none());
        }
        std::fs::write(endpoint_file(), b"not json").unwrap();
        #[cfg(unix)]
        set_mode(&endpoint_file(), 0o600);
        assert!(matches!(read_endpoint_checked(), Err(EndpointError::Malformed(_))));

        // Every wire protocol this client speaks is accepted: v8 and the
        // legacy 7, 6, 5 and 4 a running server may still use.
        let mut compatible = endpoint("127.0.0.1:9", "t", 1, "0.1.0");
        for protocol in [crate::proto::PROTOCOL_VERSION, 7, 6, 5, 4] {
            compatible.protocol = protocol;
            write_raw(&home.dir, &serde_json::to_value(&compatible).unwrap());
            assert!(read_endpoint_checked().is_ok(), "protocol {protocol}");
        }
        // Anything newer (or older than 4) is refused rather than guessed at.
        for protocol in [crate::proto::PROTOCOL_VERSION + 1, 3] {
            compatible.protocol = protocol;
            write_raw(&home.dir, &serde_json::to_value(&compatible).unwrap());
            assert!(matches!(read_endpoint_checked(), Err(EndpointError::Incompatible { .. })), "protocol {protocol}");
        }
    }

    #[cfg(unix)]
    #[test]
    fn endpoint_must_be_private_on_unix() {
        let _lock = ENV_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let home = IsolatedHome::new("mode");
        write_raw(&home.dir, &serde_json::to_value(endpoint("127.0.0.1:9", "t", 1, "0.1.0")).unwrap());
        assert!(read_endpoint_checked().is_ok());
        set_mode(&endpoint_file(), 0o644);
        assert!(matches!(read_endpoint_checked(), Err(EndpointError::UnsafePermissions)));
        set_mode(&endpoint_file(), 0o600);
        assert!(read_endpoint_checked().is_ok());
    }

    #[test]
    fn write_endpoint_refuses_foreign_and_live_endpoints() {
        let _lock = ENV_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let home = IsolatedHome::new("guard");
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        listener.set_nonblocking(true).unwrap();
        let addr = listener.local_addr().unwrap().to_string();

        // Foreign endpoint: reject without contacting it or changing the file.
        write_raw(
            &home.dir,
            &json!({ "product": "nex", "protocol": 6, "address": addr, "token": "old", "pid": 1, "version": "0.1.0" }),
        );
        let before = std::fs::read(endpoint_file()).unwrap();
        let err = write_endpoint(&endpoint(&addr, "new", 2, "0.2.0")).unwrap_err();
        assert_eq!(err.kind(), io::ErrorKind::InvalidData);
        assert_eq!(std::fs::read(endpoint_file()).unwrap(), before);
        std::thread::sleep(Duration::from_millis(30));
        assert!(listener.accept().is_err(), "foreign endpoint must not be contacted");

        // Compatible live endpoint: refuse to replace it.
        write_raw(&home.dir, &serde_json::to_value(endpoint(&addr, "old", 1, "0.1.0")).unwrap());
        let before = std::fs::read(endpoint_file()).unwrap();
        let err = write_endpoint(&endpoint(&addr, "new", 2, "0.2.0")).unwrap_err();
        assert_eq!(err.kind(), io::ErrorKind::AlreadyExists);
        assert_eq!(std::fs::read(endpoint_file()).unwrap(), before);
    }

    #[test]
    fn stale_own_endpoint_is_replaced() {
        let _lock = ENV_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let home = IsolatedHome::new("stale");
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let addr = listener.local_addr().unwrap().to_string();
        drop(listener);
        write_raw(&home.dir, &serde_json::to_value(endpoint(&addr, "old", 1, "0.1.0")).unwrap());
        let new = endpoint(&addr, "new", 2, "0.2.0");
        write_endpoint(&new).unwrap();
        assert_eq!(read_endpoint_checked().unwrap(), Some(new));
    }

    #[test]
    fn legacy_env_names_are_recognized() {
        assert!(is_legacy_env(OsStr::new("NEX")));
        assert!(is_legacy_env(OsStr::new("NEX_HOME")));
        assert!(is_legacy_env(OsStr::new("NEX_SERVER_BIN")));
        assert!(is_legacy_env(OsStr::new("NEX_REX_LISTEN")));
        assert!(!is_legacy_env(OsStr::new("NEXU_HOME")));
        assert!(!is_legacy_env(OsStr::new("REX_BLOCK")));
    }

    #[cfg(unix)]
    #[test]
    fn rex_command_runs_nexud_rex() {
        let dir = std::env::temp_dir().join(format!("nexu-rex-bin-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        install_rex_command_in(&dir, Path::new("/bin/echo")).unwrap();
        let out = std::process::Command::new(dir.join("rex"))
            .args(["do", "a b"])
            .output()
            .unwrap();
        let _ = std::fs::remove_dir_all(&dir);
        assert_eq!(String::from_utf8_lossy(&out.stdout), "rex do a b\n");
    }

    #[test]
    fn path_puts_the_folder_first_once() {
        let dir = Path::new("/opt/nexu-test-bin");
        let path = path_with_first(dir);
        let parts: Vec<_> = std::env::split_paths(&path).collect();
        assert_eq!(parts[0], dir);
        assert_eq!(parts.iter().filter(|p| *p == dir).count(), 1);
    }

    #[cfg(unix)]
    #[test]
    fn relative_paths_consume_only_the_start_prefix() {
        let start = Path::new("/a/b/project");
        assert_eq!(resolve_start_path(start, Path::new("../home")), PathBuf::from("/a/b/home"));
        assert_eq!(resolve_start_path(start, Path::new("../../home")), PathBuf::from("/a/home"));
        assert_eq!(
            resolve_start_path(start, Path::new("./sub/../home")),
            PathBuf::from("/a/b/project/sub/../home")
        );
        assert_eq!(
            resolve_start_path(start, Path::new("link/../home")),
            PathBuf::from("/a/b/project/link/../home")
        );
        let absolute = Path::new("/a/link/../home");
        assert_eq!(resolve_start_path(start, absolute), absolute);
    }

    #[cfg(unix)]
    #[test]
    fn rex_listen_resolves_only_relative_unix_endpoints() {
        let start = Path::new("/a/b/project");
        assert_eq!(resolve_rex_listen(start, "none"), "none");
        assert_eq!(resolve_rex_listen(start, "off"), "off");
        assert_eq!(resolve_rex_listen(start, "0"), "0");
        assert_eq!(resolve_rex_listen(start, ""), "");
        assert_eq!(
            resolve_rex_listen(start, "unix://rex.sock, unix:///abs/x.sock, 127.0.0.1:0"),
            "unix:///a/b/project/rex.sock,unix:///abs/x.sock,127.0.0.1:0"
        );
        assert_eq!(
            resolve_rex_listen(start, "unix://../home/a.sock unix://../home/b.sock"),
            "unix:///a/b/home/a.sock,unix:///a/b/home/b.sock"
        );
        assert_eq!(
            resolve_rex_listen(start, "unix://link/../x.sock"),
            "unix:///a/b/project/link/../x.sock"
        );
    }

    #[cfg(unix)]
    #[test]
    fn symlink_parent_parts_are_left_to_the_filesystem() {
        use std::os::unix::fs::symlink;
        let stamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let root = std::env::temp_dir().join(format!("nexu-paths-link-{}-{stamp}", std::process::id()));
        let a = root.join("a");
        let sub = root.join("b/sub");
        let home = root.join("b/home");
        std::fs::create_dir_all(&a).unwrap();
        std::fs::create_dir_all(&sub).unwrap();
        std::fs::create_dir_all(&home).unwrap();
        symlink(&sub, a.join("link")).unwrap();
        let resolved = resolve_start_path(&a, Path::new("link/../home"));
        assert_eq!(
            std::fs::canonicalize(&resolved).unwrap(),
            std::fs::canonicalize(&home).unwrap()
        );
        let _ = std::fs::remove_dir_all(&root);
    }
}
